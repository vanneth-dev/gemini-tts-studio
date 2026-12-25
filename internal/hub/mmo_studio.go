package hub

import (
	"encoding/json"
	"fmt"
	"gemini-tts-studio/go/internal/db"
	"gemini-tts-studio/go/internal/httpjson"
	"io"
	"net/http"
	"os"
	"sort"
	"strings"
	"time"

	"gemini-tts-studio/go/internal/projects"
)

// sortProjectsOldestFirst orders studio projects chronologically (oldest/first created first, latest/newest last).
func sortProjectsOldestFirst(items []projects.Summary) {
	sort.SliceStable(items, func(i, j int) bool {
		if items[i].CreatedAt != items[j].CreatedAt {
			return items[i].CreatedAt < items[j].CreatedAt
		}
		if items[i].UpdatedAt != items[j].UpdatedAt {
			return items[i].UpdatedAt < items[j].UpdatedAt
		}
		return items[i].Slug < items[j].Slug
	})
}

// parsePostTxtBackend extracts title, caption, and optional firstComment from a project's post.txt.
func parsePostTxtBackend(raw, fallbackTitle string) (title, caption, firstComment string) {
	clean := strings.TrimSpace(strings.ReplaceAll(raw, "\r\n", "\n"))
	if clean == "" {
		return strings.TrimSpace(fallbackTitle), strings.TrimSpace(fallbackTitle), ""
	}

	lines := strings.Split(clean, "\n")
	var captionLines []string
	for _, line := range lines {
		trimmed := strings.TrimSpace(line)
		lower := strings.ToLower(trimmed)
		if strings.HasPrefix(lower, "title:") && title == "" {
			title = strings.TrimSpace(trimmed[len("title:"):])
			continue
		}
		if strings.HasPrefix(lower, "tags:") {
			continue
		}
		if strings.HasPrefix(lower, "first_comment:") && firstComment == "" {
			firstComment = strings.TrimSpace(trimmed[len("first_comment:"):])
			continue
		}
		if strings.HasPrefix(lower, "first comment:") && firstComment == "" {
			firstComment = strings.TrimSpace(trimmed[len("first comment:"):])
			continue
		}
		if strings.HasPrefix(lower, "caption:") {
			rest := strings.TrimSpace(trimmed[len("caption:"):])
			if rest != "" {
				captionLines = append(captionLines, rest)
			}
			continue
		}
		captionLines = append(captionLines, line)
	}

	caption = strings.TrimSpace(strings.Join(captionLines, "\n"))
	if title == "" {
		for _, l := range captionLines {
			if t := strings.TrimSpace(l); t != "" {
				title = t
				break
			}
		}
	}
	if title == "" {
		title = strings.TrimSpace(fallbackTitle)
	}
	if len([]rune(title)) > 98 {
		title = strings.TrimSpace(string([]rune(title)[:95])) + "..."
	}
	if caption == "" {
		caption = title
	}
	return title, caption, firstComment
}

// computeNextICTSlots returns the next `count` open Asia/Phnom_Penh ICT slots (e.g. 12:00, 19:30),
// skipping slots within 30 minutes of any existing scheduled timestamp or less than 15 minutes from now.
func computeNextICTSlots(count int, times []string, occupied []time.Time, now time.Time) []time.Time {
	if count <= 0 {
		return nil
	}
	ictLoc, err := time.LoadLocation("Asia/Phnom_Penh")
	if err != nil {
		ictLoc = time.FixedZone("ICT", 7*3600)
	}
	if len(times) == 0 {
		times = []string{"12:00", "19:30"}
	}

	nowICT := now.In(ictLoc)
	minTime := nowICT.Add(15 * time.Minute)
	out := make([]time.Time, 0, count)

	isOccupied := func(cand time.Time) bool {
		for _, occ := range occupied {
			diff := cand.Sub(occ)
			if diff < 0 {
				diff = -diff
			}
			if diff <= 30*time.Minute {
				return true
			}
		}
		return false
	}

	for dayOffset := 0; dayOffset < 60 && len(out) < count; dayOffset++ {
		day := nowICT.AddDate(0, 0, dayOffset)
		for _, slot := range times {
			if len(out) >= count {
				break
			}
			var hh, mm int
			if _, err := fmt.Sscanf(strings.TrimSpace(slot), "%d:%d", &hh, &mm); err != nil {
				continue
			}
			cand := time.Date(day.Year(), day.Month(), day.Day(), hh, mm, 0, 0, ictLoc)
			if !cand.After(minTime) {
				continue
			}
			if isOccupied(cand) {
				continue
			}
			out = append(out, cand.UTC())
			occupied = append(occupied, cand.UTC())
		}
	}
	return out
}

type postedProjectInfo struct {
	Platforms map[string]bool // e.g. "youtube": true, "facebook": true
	Status    string          // "published" | "scheduled"
}

func normalizeTitleForMatch(s string) string {
	s = strings.ToLower(strings.TrimSpace(s))
	for _, tag := range []string{"#shorts", "#reels", "#short", "#reel"} {
		s = strings.ReplaceAll(s, tag, "")
	}
	var b strings.Builder
	for _, r := range s {
		if r == ' ' || r == '\t' || r == '\n' || r == '\r' ||
			r == '.' || r == ',' || r == '!' || r == '?' || r == ':' || r == ';' ||
			r == '-' || r == '_' || r == '"' || r == '\'' || r == '«' || r == '»' ||
			r == '(' || r == ')' || r == '[' || r == ']' || r == '…' || r == '|' {
			continue
		}
		b.WriteRune(r)
	}
	return b.String()
}

// buildPostedProjectsMap detects videos that are already published or scheduled
// from BOTH local publish_campaigns/campaign_jobs AND synced YouTube/Facebook social_posts_cache.
func (h *Handler) buildPostedProjectsMap(allProjects []projects.Summary) map[string]*postedProjectInfo {
	out := map[string]*postedProjectInfo{}
	mark := func(slug, platform, status string) {
		info := out[slug]
		if info == nil {
			info = &postedProjectInfo{Platforms: map[string]bool{}, Status: status}
			out[slug] = info
		}
		if platform != "" {
			info.Platforms[platform] = true
		}
		if status == "published" {
			info.Status = "published"
		} else if info.Status == "" {
			info.Status = status
		}
	}

	// 1. Check active local campaigns & jobs
	campaigns, _ := h.socialDB.ListCampaigns(200)
	for _, c := range campaigns {
		if c.Status == "canceled" {
			continue
		}
		for _, j := range c.Jobs {
			if j.Status == "published" {
				mark(c.ProjectSlug, j.Platform, "published")
			} else if j.Status == "scheduled_remote" || j.Status == "queued" || j.Status == "publishing" {
				mark(c.ProjectSlug, j.Platform, "scheduled")
			}
		}
	}

	// 2. Check synced YouTube & Facebook remote posts cache (catches externally published or deleted-campaign videos)
	type remoteNorm struct {
		platform string
		norm     string
		status   string
	}
	var cached []remoteNorm
	now := time.Now().UTC()
	for _, plat := range []string{"youtube", "facebook"} {
		items, _, err := h.socialDB.ListCachedItems(plat)
		if err != nil {
			continue
		}
		for _, it := range items {
			rawTitle := strings.TrimSpace(it.Title)
			if rawTitle == "" {
				rawTitle = strings.TrimSpace(it.Message)
			}
			norm := normalizeTitleForMatch(rawTitle)
			if len([]rune(norm)) < 8 {
				continue
			}
			st := "published"
			if it.ScheduledUnix > now.Unix() {
				st = "scheduled"
			} else if it.PublishAt != "" {
				if t, err := time.Parse(time.RFC3339, it.PublishAt); err == nil && t.After(now) {
					st = "scheduled"
				}
			}
			cached = append(cached, remoteNorm{platform: plat, norm: norm, status: st})
		}
	}

	if len(cached) > 0 {
		for _, p := range allProjects {
			if !p.HasVideo {
				continue
			}
			var candidates []string
			if postPath, ok := h.projects.ResolvePostPath(p.Slug); ok {
				if b, err := os.ReadFile(postPath); err == nil {
					t, _, _ := parsePostTxtBackend(string(b), p.Name)
					if n := normalizeTitleForMatch(t); len([]rune(n)) >= 8 {
						candidates = append(candidates, n)
					}
				}
			}
			if n := normalizeTitleForMatch(p.Name); len([]rune(n)) >= 8 {
				candidates = append(candidates, n)
			}
			for _, cand := range candidates {
				candRunes := []rune(cand)
				prefix := cand
				if len(candRunes) > 22 {
					prefix = string(candRunes[:22])
				}
				for _, rem := range cached {
					if rem.norm == cand || strings.Contains(rem.norm, prefix) || strings.Contains(cand, rem.norm) {
						mark(p.Slug, rem.platform, rem.status)
					}
				}
			}
		}
	}

	return out
}

// handleMMOUnscheduled returns rendered MP4 projects ordered oldest-first, along with per-platform
// posted/scheduled status from both local campaigns and synced YouTube/Facebook caches.
// A video is only considered fully posted when it is already posted/scheduled on ALL connected
// (or requested) platforms, so a video posted on YouTube remains selectable for Facebook.
func (h *Handler) handleMMOUnscheduled(w http.ResponseWriter, r *http.Request) {
	allProjects, err := h.projects.ListSummaries()
	if err != nil {
		httpjson.Error(w, http.StatusInternalServerError, err.Error())
		return
	}
	sortProjectsOldestFirst(allProjects)
	postedMap := h.buildPostedProjectsMap(allProjects)

	// Determine target platforms from optional ?platforms=facebook,youtube or connected enabled destinations
	targetPlatforms := map[string]bool{}
	if qPlats := strings.TrimSpace(r.URL.Query().Get("platforms")); qPlats != "" {
		for _, p := range strings.Split(qPlats, ",") {
			if clean := strings.ToLower(strings.TrimSpace(p)); clean != "" {
				targetPlatforms[clean] = true
			}
		}
	} else {
		if dests, err := h.socialDB.ListDestinations(); err == nil {
			for _, d := range dests {
				if d.Enabled && d.Status != "needs_reconnect" && d.Status != "error" && d.Platform != "" {
					targetPlatforms[strings.ToLower(d.Platform)] = true
				}
			}
		}
	}

	isFullyPosted := func(info *postedProjectInfo) bool {
		if info == nil || len(info.Platforms) == 0 {
			return false
		}
		if len(targetPlatforms) == 0 {
			return true
		}
		for tp := range targetPlatforms {
			if !info.Platforms[tp] {
				return false
			}
		}
		return true
	}

	type unscheduledItem struct {
		Slug            string   `json:"slug"`
		Name            string   `json:"name"`
		Series          string   `json:"series"`
		SizeBytes       int64    `json:"sizeBytes"`
		HasThumbnail    bool     `json:"hasThumbnail"`
		ThumbnailURL    string   `json:"thumbnailUrl,omitempty"`
		HasPost         bool     `json:"hasPost"`
		CreatedAt       string   `json:"createdAt,omitempty"`
		PostedPlatforms []string `json:"postedPlatforms,omitempty"`
		PostedStatus    string   `json:"postedStatus,omitempty"`
	}

	type alreadyPostedItem struct {
		Slug         string   `json:"slug"`
		Name         string   `json:"name"`
		Status       string   `json:"status"`
		Platforms    []string `json:"platforms"`
		HasThumbnail bool     `json:"hasThumbnail"`
		ThumbnailURL string   `json:"thumbnailUrl,omitempty"`
	}

	allVideos := make([]unscheduledItem, 0)
	ready := make([]unscheduledItem, 0)
	alreadyPosted := make([]alreadyPostedItem, 0)
	totalVideos := 0
	for _, p := range allProjects {
		if !p.HasVideo {
			continue
		}
		totalVideos++

		var plats []string
		postedStatus := ""
		info := postedMap[p.Slug]
		if info != nil {
			plats = make([]string, 0, len(info.Platforms))
			for pl := range info.Platforms {
				plats = append(plats, pl)
			}
			sort.Strings(plats)
			postedStatus = info.Status
		}

		item := unscheduledItem{
			Slug:            p.Slug,
			Name:            p.Name,
			Series:          p.Series,
			SizeBytes:       p.SizeBytes,
			HasThumbnail:    p.HasThumbnail,
			ThumbnailURL:    p.ThumbnailURL,
			HasPost:         p.HasPost,
			CreatedAt:       p.CreatedAt,
			PostedPlatforms: plats,
			PostedStatus:    postedStatus,
		}
		allVideos = append(allVideos, item)

		if isFullyPosted(info) {
			alreadyPosted = append(alreadyPosted, alreadyPostedItem{
				Slug:         p.Slug,
				Name:         p.Name,
				Status:       info.Status,
				Platforms:    plats,
				HasThumbnail: p.HasThumbnail,
				ThumbnailURL: p.ThumbnailURL,
			})
			continue
		}
		ready = append(ready, item)
	}

	httpjson.Write(w, http.StatusOK, map[string]any{
		"ok":                 true,
		"totalVideos":        totalVideos,
		"unscheduledCount":   len(ready),
		"alreadyPostedCount": len(alreadyPosted),
		"projects":           ready,
		"allVideos":          allVideos,
		"alreadyPosted":      alreadyPosted,
	})
}

// handleMMOBulkSchedule schedules multiple ready MP4s in 1 click (1/day or 2/day ICT),
// immediately uploading native-scheduling platforms (YouTube publishAt & Facebook scheduled_publish_time)
// so the user's local Mac can go offline right after upload.
func (h *Handler) handleMMOBulkSchedule(w http.ResponseWriter, r *http.Request) {
	var req struct {
		DestinationIDs    []string `json:"destinationIds"`
		VideosPerDay      int      `json:"videosPerDay"`      // 1 or 2
		Times             []string `json:"times"`             // e.g. ["12:00", "19:30"]
		MaxVideos         int      `json:"maxVideos"`         // default 10, max 20
		ProjectSlugs      []string `json:"projectSlugs"`      // optional explicit subset
		YouTubePlaylistID string   `json:"youtubePlaylistId"` // optional YouTube playlist ID
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 2<<20)).Decode(&req); err != nil {
		httpjson.Error(w, http.StatusBadRequest, "Invalid JSON payload")
		return
	}

	allDests, err := h.socialDB.ListDestinations()
	if err != nil {
		httpjson.Error(w, http.StatusInternalServerError, err.Error())
		return
	}
	destMap := map[string]db.SocialDestination{}
	for _, d := range allDests {
		destMap[d.ID] = d
	}

	var targetDests []db.SocialDestination
	if len(req.DestinationIDs) > 0 {
		seen := map[string]bool{}
		for _, id := range req.DestinationIDs {
			if seen[id] {
				continue
			}
			seen[id] = true
			if d, ok := destMap[id]; ok && d.Enabled && d.Status != "needs_reconnect" && d.Status != "error" {
				targetDests = append(targetDests, d)
			}
		}
	} else {
		for _, d := range allDests {
			if d.Enabled && d.Status == "connected" {
				targetDests = append(targetDests, d)
			}
		}
	}
	if len(targetDests) == 0 {
		httpjson.Error(w, http.StatusBadRequest, "No connected & enabled destinations available. Connect an account first.")
		return
	}

	times := req.Times
	if len(times) == 0 {
		if req.VideosPerDay == 1 {
			times = []string{"19:30"}
		} else {
			times = []string{"12:00", "19:30"}
		}
	}
	maxVideos := req.MaxVideos
	if maxVideos <= 0 {
		maxVideos = 10
	}
	if maxVideos > 20 {
		maxVideos = 20
	}

	// Collect existing scheduled times and already-used project slugs per destination
	existingCampaigns, _ := h.socialDB.ListCampaigns(200)
	var occupied []time.Time
	usedSlugDest := map[string]bool{}
	for _, c := range existingCampaigns {
		if c.Status == "canceled" {
			continue
		}
		if c.ScheduledAt != "" {
			if t, err := time.Parse(time.RFC3339, c.ScheduledAt); err == nil {
				occupied = append(occupied, t)
			}
		}
		for _, j := range c.Jobs {
			if j.Status == "published" || j.Status == "scheduled_remote" || j.Status == "queued" || j.Status == "publishing" {
				usedSlugDest[c.ProjectSlug+"::"+j.DestinationID] = true
			}
		}
	}

	// Gather candidate slugs (oldest/first created posts first, latest posts last)
	var candidateSlugs []string
	if len(req.ProjectSlugs) > 0 {
		candidateSlugs = req.ProjectSlugs
	} else {
		allProjects, err := h.projects.ListSummaries()
		if err != nil {
			httpjson.Error(w, http.StatusInternalServerError, err.Error())
			return
		}
		sortProjectsOldestFirst(allProjects)
		for _, p := range allProjects {
			if p.HasVideo {
				candidateSlugs = append(candidateSlugs, p.Slug)
			}
		}
	}

	// Build duplicate-post protection map from both local campaigns and YouTube/Facebook cache
	allSummariesForCheck, _ := h.projects.ListSummaries()
	postedMap := h.buildPostedProjectsMap(allSummariesForCheck)

	// Filter to slugs that have a video and aren't already scheduled/published on target destinations
	type candidate struct {
		slug  string
		dests []db.SocialDestination
	}
	var queue []candidate
	for _, slug := range candidateSlugs {
		if len(queue) >= maxVideos {
			break
		}
		if _, ok := h.projects.ResolveVideoPath(slug); !ok {
			continue
		}
		postedInfo := postedMap[slug]
		var eligibleDests []db.SocialDestination
		for _, d := range targetDests {
			if usedSlugDest[slug+"::"+d.ID] {
				continue
			}
			if postedInfo != nil && postedInfo.Platforms[d.Platform] {
				continue
			}
			eligibleDests = append(eligibleDests, d)
		}
		if len(eligibleDests) > 0 {
			queue = append(queue, candidate{slug: slug, dests: eligibleDests})
		}
	}

	if len(queue) == 0 {
		httpjson.Write(w, http.StatusOK, map[string]any{
			"ok":        true,
			"scheduled": 0,
			"campaigns": []db.PublishCampaign{},
			"message":   "All ready videos are already scheduled or published to the selected channels.",
		})
		return
	}

	now := time.Now().UTC()
	slots := computeNextICTSlots(len(queue), times, occupied, now)
	created := make([]db.PublishCampaign, 0, len(queue))

	for i, item := range queue {
		if i >= len(slots) {
			break
		}
		schedAt := slots[i].Format(time.RFC3339)

		rawPost := ""
		if postPath, ok := h.projects.ResolvePostPath(item.slug); ok {
			if b, err := os.ReadFile(postPath); err == nil {
				rawPost = string(b)
			}
		}
		title, caption, firstComment := parsePostTxtBackend(rawPost, item.slug)
		_, hasThumb := h.projects.ResolveThumbnailPath(item.slug)

		campaignID := db.NewShortID("cmp")
		jobs := make([]db.CampaignJob, 0, len(item.dests))
		hasNativeSched := false
		for _, d := range item.dests {
			jobs = append(jobs, db.CampaignJob{
				ID:              db.NewShortID("job"),
				CampaignID:      campaignID,
				DestinationID:   d.ID,
				Platform:        d.Platform,
				DestinationName: d.Name,
				IdempotencyKey:  fmt.Sprintf("%s:%s", campaignID, d.ID),
				Status:          "queued",
				MaxAttempts:     3,
			})
			if canScheduleNativelyNow(d.Platform, slots[i], now) {
				hasNativeSched = true
			}
		}

		overrides := map[string]db.PlatformOverride{}
		if plID := strings.TrimSpace(req.YouTubePlaylistID); plID != "" {
			overrides["youtube"] = db.PlatformOverride{PlaylistID: plID}
		}

		camp := db.PublishCampaign{
			ID:                campaignID,
			ProjectSlug:       item.slug,
			Title:             title,
			BaseCaption:       caption,
			FirstComment:      firstComment,
			UseThumbnail:      hasThumb,
			PlatformOverrides: overrides,
			ScheduledAt:       schedAt,
			Timezone:          "Asia/Phnom_Penh",
			ApprovalStatus:    "approved",
			Status:            "pending",
			Jobs:              jobs,
		}
		if err := h.socialDB.CreateCampaignWithJobs(camp, jobs); err != nil {
			continue
		}
		created = append(created, camp)

		if hasNativeSched {
			// Stagger background uploads slightly to keep bandwidth and API rate limits smooth
			cid := campaignID
			delay := time.Duration(i*3) * time.Second
			go func() {
				if delay > 0 {
					time.Sleep(delay)
				}
				h.dispatchCampaign(cid, "")
			}()
		}
	}

	_ = h.socialDB.InsertLog(db.PublishLogEntry{
		Platform: "multi",
		Action:   "mmo_bulk_schedule",
		Status:   "ok",
		Detail:   fmt.Sprintf("MMO 1-click bulk scheduled %d video(s) across %d channel(s) (%s ICT)", len(created), len(targetDests), strings.Join(times, "/")),
	})

	httpjson.Write(w, http.StatusOK, map[string]any{
		"ok":        true,
		"scheduled": len(created),
		"campaigns": created,
		"message":   fmt.Sprintf("Queued %d video(s) (%s ICT). YouTube & Facebook videos are uploading natively now.", len(created), strings.Join(times, " & ")),
	})
}

package server

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"strings"
	"time"
)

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

// handleMMOUnscheduled returns rendered MP4 projects not yet scheduled/published in any active campaign.
func (s *Server) handleMMOUnscheduled(w http.ResponseWriter, r *http.Request) {
	allProjects, err := s.projects.ListSummaries()
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	campaigns, _ := s.socialDB.ListCampaigns(200)
	usedSlugs := map[string]bool{}
	for _, c := range campaigns {
		if c.Status == "canceled" {
			continue
		}
		for _, j := range c.Jobs {
			if j.Status == "published" || j.Status == "scheduled_remote" || j.Status == "queued" || j.Status == "publishing" {
				usedSlugs[c.ProjectSlug] = true
				break
			}
		}
	}

	type unscheduledItem struct {
		Slug         string `json:"slug"`
		Name         string `json:"name"`
		Series       string `json:"series"`
		SizeBytes    int64  `json:"sizeBytes"`
		HasThumbnail bool   `json:"hasThumbnail"`
		ThumbnailURL string `json:"thumbnailUrl,omitempty"`
		HasPost      bool   `json:"hasPost"`
	}

	ready := make([]unscheduledItem, 0)
	totalVideos := 0
	for _, p := range allProjects {
		if !p.HasVideo {
			continue
		}
		totalVideos++
		if usedSlugs[p.Slug] {
			continue
		}
		ready = append(ready, unscheduledItem{
			Slug:         p.Slug,
			Name:         p.Name,
			Series:       p.Series,
			SizeBytes:    p.SizeBytes,
			HasThumbnail: p.HasThumbnail,
			ThumbnailURL: p.ThumbnailURL,
			HasPost:      p.HasPost,
		})
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"ok":               true,
		"totalVideos":      totalVideos,
		"unscheduledCount": len(ready),
		"projects":         ready,
	})
}

// handleMMOBulkSchedule schedules multiple ready MP4s in 1 click (1/day or 2/day ICT),
// immediately uploading native-scheduling platforms (YouTube publishAt & Facebook scheduled_publish_time)
// so the user's local Mac can go offline right after upload.
func (s *Server) handleMMOBulkSchedule(w http.ResponseWriter, r *http.Request) {
	var req struct {
		DestinationIDs []string `json:"destinationIds"`
		VideosPerDay   int      `json:"videosPerDay"` // 1 or 2
		Times          []string `json:"times"`        // e.g. ["12:00", "19:30"]
		MaxVideos      int      `json:"maxVideos"`    // default 10, max 20
		ProjectSlugs   []string `json:"projectSlugs"` // optional explicit subset
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 2<<20)).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "Invalid JSON payload")
		return
	}

	allDests, err := s.socialDB.ListDestinations()
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	destMap := map[string]SocialDestination{}
	for _, d := range allDests {
		destMap[d.ID] = d
	}

	var targetDests []SocialDestination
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
		writeError(w, http.StatusBadRequest, "No connected & enabled destinations available. Connect an account first.")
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
	existingCampaigns, _ := s.socialDB.ListCampaigns(200)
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

	// Gather candidate slugs
	var candidateSlugs []string
	if len(req.ProjectSlugs) > 0 {
		candidateSlugs = req.ProjectSlugs
	} else {
		allProjects, err := s.projects.ListSummaries()
		if err != nil {
			writeError(w, http.StatusInternalServerError, err.Error())
			return
		}
		for _, p := range allProjects {
			if p.HasVideo {
				candidateSlugs = append(candidateSlugs, p.Slug)
			}
		}
	}

	// Filter to slugs that have a video and aren't already scheduled on all target destinations
	type candidate struct {
		slug  string
		dests []SocialDestination
	}
	var queue []candidate
	for _, slug := range candidateSlugs {
		if len(queue) >= maxVideos {
			break
		}
		if _, ok := s.projects.ResolveVideoPath(slug); !ok {
			continue
		}
		var eligibleDests []SocialDestination
		for _, d := range targetDests {
			if !usedSlugDest[slug+"::"+d.ID] {
				eligibleDests = append(eligibleDests, d)
			}
		}
		if len(eligibleDests) > 0 {
			queue = append(queue, candidate{slug: slug, dests: eligibleDests})
		}
	}

	if len(queue) == 0 {
		writeJSON(w, http.StatusOK, map[string]any{
			"ok":        true,
			"scheduled": 0,
			"campaigns": []PublishCampaign{},
			"message":   "All ready videos are already scheduled or published to the selected channels.",
		})
		return
	}

	now := time.Now().UTC()
	slots := computeNextICTSlots(len(queue), times, occupied, now)
	created := make([]PublishCampaign, 0, len(queue))

	for i, item := range queue {
		if i >= len(slots) {
			break
		}
		schedAt := slots[i].Format(time.RFC3339)

		rawPost := ""
		if postPath, ok := s.projects.ResolvePostPath(item.slug); ok {
			if b, err := os.ReadFile(postPath); err == nil {
				rawPost = string(b)
			}
		}
		title, caption, firstComment := parsePostTxtBackend(rawPost, item.slug)
		_, hasThumb := s.projects.ResolveThumbnailPath(item.slug)

		campaignID := newShortID("cmp")
		jobs := make([]CampaignJob, 0, len(item.dests))
		hasNativeSched := false
		for _, d := range item.dests {
			jobs = append(jobs, CampaignJob{
				ID:              newShortID("job"),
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

		camp := PublishCampaign{
			ID:                campaignID,
			ProjectSlug:       item.slug,
			Title:             title,
			BaseCaption:       caption,
			FirstComment:      firstComment,
			UseThumbnail:      hasThumb,
			PlatformOverrides: map[string]PlatformOverride{},
			ScheduledAt:       schedAt,
			Timezone:          "Asia/Phnom_Penh",
			ApprovalStatus:    "approved",
			Status:            "pending",
			Jobs:              jobs,
		}
		if err := s.socialDB.CreateCampaignWithJobs(camp, jobs); err != nil {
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
				s.dispatchCampaign(cid, "")
			}()
		}
	}

	_ = s.socialDB.InsertLog(PublishLogEntry{
		Platform: "multi",
		Action:   "mmo_bulk_schedule",
		Status:   "ok",
		Detail:   fmt.Sprintf("MMO 1-click bulk scheduled %d video(s) across %d channel(s) (%s ICT)", len(created), len(targetDests), strings.Join(times, "/")),
	})

	writeJSON(w, http.StatusOK, map[string]any{
		"ok":        true,
		"scheduled": len(created),
		"campaigns": created,
		"message":   fmt.Sprintf("Queued %d video(s) (%s ICT). YouTube & Facebook videos are uploading natively now.", len(created), strings.Join(times, " & ")),
	})
}

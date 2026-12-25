package hub

import (
	"context"
	"fmt"
	"gemini-tts-studio/go/internal/captionfmt"
	"gemini-tts-studio/go/internal/db"
	"log"
	"strings"
	"sync"
	"time"
)

var (
	remoteSyncMu        sync.Mutex
	remoteSyncLastCheck = map[string]time.Time{}
)

// startCampaignWorker recovers interrupted jobs after server restart and polls scheduled campaigns every 15s.
func (h *Handler) startCampaignWorker() {
	if h.socialDB == nil || !h.socialDB.Ready() {
		return
	}

	// Recover any job stuck in "publishing" from a previous crash (only if no remotePostId was confirmed)
	campaigns, err := h.socialDB.ListCampaigns(100)
	if err == nil {
		for _, c := range campaigns {
			for _, j := range c.Jobs {
				if j.Status == "publishing" && j.RemotePostID == "" {
					j.Status = "queued"
					j.ErrorMessage = "Recovered after server restart"
					_ = h.socialDB.UpdateJob(j)
				}
			}
		}
	}

	go h.reconcileRemoteScheduledJobs()

	go func() {
		ticker := time.NewTicker(15 * time.Second)
		defer ticker.Stop()
		for range ticker.C {
			h.tickScheduledCampaigns()
			h.reconcileRemoteScheduledJobs()
			h.tickAutoVideoGeneration()
		}
	}()
	log.Printf("Multi-platform campaign & auto-video worker started (15s poll, Asia/Phnom_Penh aware)")
}

// reconcileRemoteScheduledJobs checks YouTube/Facebook/etc. APIs for any scheduled_remote jobs
// whose scheduled publish time has passed, and transitions them to published when confirmed live.
func (h *Handler) reconcileRemoteScheduledJobs() {
	if h.socialDB == nil || !h.socialDB.Ready() {
		return
	}
	campaigns, err := h.socialDB.ListCampaigns(100)
	if err != nil {
		return
	}
	now := time.Now().UTC()

	for _, c := range campaigns {
		if c.Status == "canceled" || strings.TrimSpace(c.ScheduledAt) == "" {
			continue
		}
		schedTime, err := time.Parse(time.RFC3339, c.ScheduledAt)
		if err != nil || schedTime.After(now) {
			continue
		}

		campaignChanged := false
		for _, j := range c.Jobs {
			if j.Status != "scheduled_remote" || strings.TrimSpace(j.RemotePostID) == "" {
				continue
			}

			remoteSyncMu.Lock()
			lastCheck := remoteSyncLastCheck[j.ID]
			if !lastCheck.IsZero() && now.Sub(lastCheck) < 2*time.Minute {
				remoteSyncMu.Unlock()
				continue
			}
			remoteSyncLastCheck[j.ID] = now
			remoteSyncMu.Unlock()

			dest, dErr := h.socialDB.GetDestination(j.DestinationID)
			if dErr != nil || dest == nil {
				continue
			}

			ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
			nextStatus, nextURL, detail, rErr := h.RefreshDestinationPostStatus(ctx, *dest, j.RemotePostID)
			cancel()
			if rErr != nil {
				log.Printf("auto-sync status for %s (%s) failed: %v", j.DestinationName, j.Platform, rErr)
				continue
			}
			if nextStatus == "" || nextStatus == "scheduled_remote" {
				continue
			}

			if nextStatus == "deleted" {
				j.Status = "canceled"
				j.ErrorMessage = detail
			} else {
				j.Status = nextStatus
				if nextStatus == "failed" {
					j.ErrorMessage = detail
				} else {
					j.ErrorMessage = ""
					j.PublishedAt = now.Format(time.RFC3339)
				}
			}
			if nextURL != "" {
				j.RemoteURL = nextURL
			}

			if err := h.socialDB.UpdateJob(j); err == nil {
				campaignChanged = true
				_ = h.socialDB.InsertLog(db.PublishLogEntry{
					Platform:        dest.Platform,
					DestinationID:   dest.ID,
					DestinationName: dest.Name,
					Action:          "auto_status_sync",
					ProjectSlug:     c.ProjectSlug,
					RemoteID:        j.RemotePostID,
					Title:           c.Title,
					Status:          "ok",
					Detail:          fmt.Sprintf("Confirmed %s via API (%s)", j.Status, detail),
				})
			}
		}
		if campaignChanged {
			_ = h.socialDB.RecomputeCampaignStatus(c.ID)
		}
	}
}

// canScheduleNativelyNow reports whether a platform's API supports uploading the video
// immediately right now with a native future scheduled publish time (so it sits on the
// platform as "Scheduled" even if the local machine goes offline).
func canScheduleNativelyNow(platform string, schedTime, now time.Time) bool {
	switch strings.ToLower(strings.TrimSpace(platform)) {
	case "youtube":
		return schedTime.After(now.Add(5 * time.Minute))
	case "facebook":
		return schedTime.After(now.Add(10 * time.Minute))
	default:
		return false
	}
}

func (h *Handler) tickScheduledCampaigns() {
	if h.socialDB == nil || !h.socialDB.Ready() {
		return
	}
	campaigns, err := h.socialDB.ListCampaigns(100)
	if err != nil {
		return
	}
	now := time.Now().UTC()

	for _, c := range campaigns {
		// Enforce approval policy: never publish unapproved or canceled campaigns
		if c.ApprovalStatus != "approved" || c.Status == "canceled" || c.Status == "completed" {
			continue
		}

		var schedTime time.Time
		hasFutureSched := false
		if c.ScheduledAt != "" {
			if parsed, err := time.Parse(time.RFC3339, c.ScheduledAt); err == nil && parsed.After(now) {
				schedTime = parsed
				hasFutureSched = true
			}
		}

		hasRunnable := false
		for _, j := range c.Jobs {
			if hasFutureSched && !canScheduleNativelyNow(j.Platform, schedTime, now) {
				continue
			}
			if j.Status == "queued" {
				hasRunnable = true
				break
			}
			if j.Status == "failed" && j.Attempts < j.MaxAttempts && j.NextRetryAt != "" {
				if rt, err := time.Parse(time.RFC3339, j.NextRetryAt); err == nil && !rt.After(now) {
					hasRunnable = true
					break
				}
			}
		}
		if hasRunnable {
			go h.dispatchCampaign(c.ID, "")
		}
	}
}

// dispatchCampaign runs all eligible jobs in a campaign independently (or a single jobID if provided).
func (h *Handler) dispatchCampaign(campaignID string, onlyJobID string) {
	campaigns, err := h.socialDB.ListCampaigns(100)
	if err != nil {
		return
	}
	var target *db.PublishCampaign
	for i := range campaigns {
		if campaigns[i].ID == campaignID {
			target = &campaigns[i]
			break
		}
	}
	if target == nil || target.ApprovalStatus != "approved" || target.Status == "canceled" {
		return
	}

	videoPath, ok := h.projects.ResolveVideoPath(target.ProjectSlug)
	if !ok {
		for _, j := range target.Jobs {
			if onlyJobID != "" && j.ID != onlyJobID {
				continue
			}
			if j.Status == "published" || j.Status == "scheduled_remote" {
				continue
			}
			j.Status = "failed"
			j.ErrorMessage = "Rendered MP4 not found for project: " + target.ProjectSlug
			_ = h.socialDB.UpdateJob(j)
		}
		_ = h.socialDB.RecomputeCampaignStatus(campaignID)
		return
	}
	thumbPath, _ := h.projects.ResolveThumbnailPath(target.ProjectSlug)
	captionsPath, _ := h.projects.ResolveCaptionsPath(target.ProjectSlug)

	now := time.Now().UTC()
	var schedPtr *time.Time
	hasFutureSched := false
	if target.ScheduledAt != "" {
		if t, err := time.Parse(time.RFC3339, target.ScheduledAt); err == nil {
			if t.After(now) {
				hasFutureSched = true
			}
			if t.After(now.Add(2 * time.Minute)) {
				schedPtr = &t
			}
		}
	}

	var toRun []db.CampaignJob
	for _, job := range target.Jobs {
		if onlyJobID != "" && job.ID != onlyJobID {
			continue
		}
		// Idempotency guard: NEVER duplicate an already published or scheduled destination!
		if job.Status == "published" || job.Status == "scheduled_remote" || job.Status == "canceled" || job.Status == "publishing" {
			continue
		}
		if hasFutureSched && schedPtr != nil && !canScheduleNativelyNow(job.Platform, *schedPtr, now) {
			continue
		}
		toRun = append(toRun, job)
	}
	if len(toRun) == 0 {
		return
	}

	_ = h.socialDB.UpdateCampaignStatus(campaignID, "", "running")

	var wg sync.WaitGroup
	for _, job := range toRun {
		wg.Add(1)
		go func(j db.CampaignJob) {
			defer wg.Done()
			h.executeSingleJob(*target, j, videoPath, thumbPath, captionsPath, schedPtr)
		}(job)
	}
	wg.Wait()

	_ = h.socialDB.RecomputeCampaignStatus(campaignID)
}

func (h *Handler) executeSingleJob(c db.PublishCampaign, j db.CampaignJob, videoPath, thumbPath, captionsPath string, schedPtr *time.Time) {
	dest, err := h.socialDB.GetDestination(j.DestinationID)
	if err != nil {
		j.Status = "failed"
		j.ErrorMessage = "Destination not found or removed"
		_ = h.socialDB.UpdateJob(j)
		return
	}
	if !dest.Enabled {
		j.Status = "canceled"
		j.ErrorMessage = "Destination is disabled"
		_ = h.socialDB.UpdateJob(j)
		return
	}

	j.Status = "publishing"
	j.Attempts++
	j.ErrorMessage = ""
	j.NextRetryAt = ""
	_ = h.socialDB.UpdateJob(j)

	// Build platform-customized title & caption
	title := c.Title
	caption := c.BaseCaption
	firstComment := c.FirstComment
	privacy := ""
	playlistID := ""
	if ov, ok := c.PlatformOverrides[dest.Platform]; ok {
		if strings.TrimSpace(ov.Title) != "" {
			title = strings.TrimSpace(ov.Title)
		}
		if strings.TrimSpace(ov.Caption) != "" {
			caption = strings.TrimSpace(ov.Caption)
		}
		if strings.TrimSpace(ov.Hashtags) != "" {
			caption = strings.TrimSpace(caption + "\n" + strings.TrimSpace(ov.Hashtags))
		}
		if strings.TrimSpace(ov.FirstComment) != "" {
			firstComment = strings.TrimSpace(ov.FirstComment)
		}
		if strings.TrimSpace(ov.PrivacyLevel) != "" {
			privacy = strings.TrimSpace(ov.PrivacyLevel)
		}
		if strings.TrimSpace(ov.PlaylistID) != "" {
			playlistID = strings.TrimSpace(ov.PlaylistID)
		}
	}
	caption = captionfmt.FormatForPlatform(caption, dest.Platform)

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Minute)
	defer cancel()

	res, pubErr := h.PublishToDestination(ctx, *dest, AdapterPublishRequest{
		ProjectSlug:   c.ProjectSlug,
		VideoPath:     videoPath,
		ThumbnailPath: thumbPath,
		CaptionsPath:  captionsPath,
		Title:         title,
		Caption:       caption,
		FirstComment:  firstComment,
		PrivacyLevel:  privacy,
		PlaylistID:    playlistID,
		UseThumbnail:  c.UseThumbnail,
		ScheduledAt:   schedPtr,
	})

	if pubErr != nil {
		j.Status = "failed"
		j.ErrorMessage = pubErr.Error()
		// Exponential backoff: 1m, 5m, 15m
		if j.Attempts < j.MaxAttempts {
			backoff := time.Minute
			if j.Attempts == 2 {
				backoff = 5 * time.Minute
			} else if j.Attempts >= 3 {
				backoff = 15 * time.Minute
			}
			j.NextRetryAt = time.Now().UTC().Add(backoff).Format(time.RFC3339)
		}
		_ = h.socialDB.UpdateJob(j)
		_ = h.socialDB.InsertLog(db.PublishLogEntry{
			Platform:        dest.Platform,
			DestinationID:   dest.ID,
			DestinationName: dest.Name,
			Action:          "campaign_publish",
			ProjectSlug:     c.ProjectSlug,
			Title:           title,
			Caption:         caption,
			Status:          "error",
			ErrorMessage:    pubErr.Error(),
			Detail:          fmt.Sprintf("[%s] %s", dest.Name, pubErr.Error()),
		})
		return
	}

	j.Status = res.Status
	j.RemotePostID = res.RemoteID
	j.RemoteURL = res.RemoteURL
	j.ErrorMessage = res.Warning
	j.PublishedAt = time.Now().UTC().Format(time.RFC3339)
	j.NextRetryAt = ""
	_ = h.socialDB.UpdateJob(j)

	_ = h.socialDB.InsertLog(db.PublishLogEntry{
		Platform:          dest.Platform,
		DestinationID:     dest.ID,
		DestinationName:   dest.Name,
		Action:            "campaign_" + res.Status,
		ProjectSlug:       c.ProjectSlug,
		RemoteID:          res.RemoteID,
		Title:             title,
		Caption:           caption,
		ScheduledAt:       c.ScheduledAt,
		Status:            "ok",
		ThumbnailUploaded: res.ThumbnailUploaded,
		FirstCommentID:    res.FirstCommentID,
		ErrorMessage:      res.Warning,
		Detail:            fmt.Sprintf("[%s] %s", dest.Name, strings.TrimSpace(res.RemoteURL+" "+res.Warning)),
	})
}

package server

import (
	"context"
	"fmt"
	"log"
	"strings"
	"sync"
	"time"
)

// startCampaignWorker recovers interrupted jobs after server restart and polls scheduled campaigns every 15s.
func (s *Server) startCampaignWorker() {
	if s.socialDB == nil || !s.socialDB.ready {
		return
	}

	// Recover any job stuck in "publishing" from a previous crash (only if no remotePostId was confirmed)
	campaigns, err := s.socialDB.ListCampaigns(100)
	if err == nil {
		for _, c := range campaigns {
			for _, j := range c.Jobs {
				if j.Status == "publishing" && j.RemotePostID == "" {
					j.Status = "queued"
					j.ErrorMessage = "Recovered after server restart"
					_ = s.socialDB.UpdateJob(j)
				}
			}
		}
	}

	go func() {
		ticker := time.NewTicker(15 * time.Second)
		defer ticker.Stop()
		for range ticker.C {
			s.tickScheduledCampaigns()
			s.tickAutoVideoGeneration()
		}
	}()
	log.Printf("Multi-platform campaign & auto-video worker started (15s poll, Asia/Phnom_Penh aware)")
}

func (s *Server) tickScheduledCampaigns() {
	if s.socialDB == nil || !s.socialDB.ready {
		return
	}
	campaigns, err := s.socialDB.ListCampaigns(100)
	if err != nil {
		return
	}
	now := time.Now().UTC()

	for _, c := range campaigns {
		// Enforce approval policy: never publish unapproved or canceled campaigns
		if c.ApprovalStatus != "approved" || c.Status == "canceled" || c.Status == "completed" {
			continue
		}

		// If campaign has a future scheduledAt, wait until due (unless it's immediate)
		if c.ScheduledAt != "" {
			if schedTime, err := time.Parse(time.RFC3339, c.ScheduledAt); err == nil {
				if schedTime.After(now) {
					continue
				}
			}
		}

		hasRunnable := false
		for _, j := range c.Jobs {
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
			go s.dispatchCampaign(c.ID, "")
		}
	}
}

// dispatchCampaign runs all eligible jobs in a campaign independently (or a single jobID if provided).
func (s *Server) dispatchCampaign(campaignID string, onlyJobID string) {
	campaigns, err := s.socialDB.ListCampaigns(100)
	if err != nil {
		return
	}
	var target *PublishCampaign
	for i := range campaigns {
		if campaigns[i].ID == campaignID {
			target = &campaigns[i]
			break
		}
	}
	if target == nil || target.ApprovalStatus != "approved" || target.Status == "canceled" {
		return
	}

	videoPath, ok := s.projects.ResolveVideoPath(target.ProjectSlug)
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
			_ = s.socialDB.UpdateJob(j)
		}
		_ = s.socialDB.RecomputeCampaignStatus(campaignID)
		return
	}
	thumbPath, _ := s.projects.ResolveThumbnailPath(target.ProjectSlug)

	var schedPtr *time.Time
	if target.ScheduledAt != "" {
		if t, err := time.Parse(time.RFC3339, target.ScheduledAt); err == nil && t.After(time.Now().UTC().Add(2*time.Minute)) {
			schedPtr = &t
		}
	}

	_ = s.socialDB.UpdateCampaignStatus(campaignID, "", "running")

	var wg sync.WaitGroup
	for _, job := range target.Jobs {
		if onlyJobID != "" && job.ID != onlyJobID {
			continue
		}
		// Idempotency guard: NEVER duplicate an already published or scheduled destination!
		if job.Status == "published" || job.Status == "scheduled_remote" || job.Status == "canceled" || job.Status == "publishing" {
			continue
		}

		wg.Add(1)
		go func(j CampaignJob) {
			defer wg.Done()
			s.executeSingleJob(*target, j, videoPath, thumbPath, schedPtr)
		}(job)
	}
	wg.Wait()

	_ = s.socialDB.RecomputeCampaignStatus(campaignID)
}

func (s *Server) executeSingleJob(c PublishCampaign, j CampaignJob, videoPath, thumbPath string, schedPtr *time.Time) {
	dest, err := s.socialDB.GetDestination(j.DestinationID)
	if err != nil {
		j.Status = "failed"
		j.ErrorMessage = "Destination not found or removed"
		_ = s.socialDB.UpdateJob(j)
		return
	}
	if !dest.Enabled {
		j.Status = "canceled"
		j.ErrorMessage = "Destination is disabled"
		_ = s.socialDB.UpdateJob(j)
		return
	}

	j.Status = "publishing"
	j.Attempts++
	j.ErrorMessage = ""
	j.NextRetryAt = ""
	_ = s.socialDB.UpdateJob(j)

	// Build platform-customized title & caption
	title := c.Title
	caption := c.BaseCaption
	firstComment := c.FirstComment
	privacy := ""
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
	}

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Minute)
	defer cancel()

	res, pubErr := s.PublishToDestination(ctx, *dest, AdapterPublishRequest{
		ProjectSlug:   c.ProjectSlug,
		VideoPath:     videoPath,
		ThumbnailPath: thumbPath,
		Title:         title,
		Caption:       caption,
		FirstComment:  firstComment,
		PrivacyLevel:  privacy,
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
		_ = s.socialDB.UpdateJob(j)
		_ = s.socialDB.InsertLog(PublishLogEntry{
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
	_ = s.socialDB.UpdateJob(j)

	_ = s.socialDB.InsertLog(PublishLogEntry{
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

package hub

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"gemini-tts-studio/go/internal/db"
	"gemini-tts-studio/go/internal/httpjson"
	"gemini-tts-studio/go/internal/video"
	"io"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"
)

type AutoGenLiveState struct {
	Running     bool   `json:"running"`
	Step        string `json:"step,omitempty"` // researching | rendering | scheduling | done | error
	Topic       string `json:"topic,omitempty"`
	JobID       string `json:"jobId,omitempty"`
	ProjectSlug string `json:"projectSlug,omitempty"`
	CampaignID  string `json:"campaignId,omitempty"`
	StartedAt   string `json:"startedAt,omitempty"`
	LastError   string `json:"lastError,omitempty"`
	Trigger     string `json:"trigger,omitempty"` // scheduled | manual
}

func (h *Handler) getAutoGenLiveState() AutoGenLiveState {
	h.autoGenMu.Lock()
	defer h.autoGenMu.Unlock()
	return h.autoGenLive
}

func (h *Handler) setAutoGenLiveState(fn func(*AutoGenLiveState)) {
	h.autoGenMu.Lock()
	defer h.autoGenMu.Unlock()
	fn(&h.autoGenLive)
}

// tickAutoVideoGeneration checks whether the background worker should auto-generate a video today (ICT).
func (h *Handler) tickAutoVideoGeneration() {
	if h.socialDB == nil || !h.socialDB.Ready() {
		return
	}
	cfg, err := h.socialDB.GetAutomationConfig()
	if err != nil || !cfg.Enabled || !cfg.AutoGenEnabled {
		return
	}

	// Only run one auto-generation pipeline at a time
	h.autoGenMu.Lock()
	alreadyRunning := h.autoGenLive.Running
	h.autoGenMu.Unlock()
	if alreadyRunning {
		return
	}

	// Respect Phnom Penh weekday / weekend preset boundaries
	ictLoc, err := time.LoadLocation("Asia/Phnom_Penh")
	if err != nil {
		ictLoc = time.FixedZone("ICT", 7*3600)
	}
	nowICT := time.Now().In(ictLoc)
	wd := nowICT.Weekday()
	if cfg.Preset == "weekdays_only" && (wd == time.Saturday || wd == time.Sunday) {
		return
	}
	if cfg.Preset == "weekends_only" && (wd != time.Saturday && wd != time.Sunday) {
		return
	}

	dailyTarget := cfg.AutoGenDailyTarget
	if dailyTarget <= 0 {
		if cfg.Preset == "two_per_day" {
			dailyTarget = 2
		} else {
			dailyTarget = 1
		}
	}

	// Count how many auto_video_gen runs already started today in ICT (Asia/Phnom_Penh)
	todayKey := nowICT.Format("2006-01-02")
	runs, err := h.socialDB.ListAutomationRuns(40)
	if err != nil {
		return
	}
	todayCount := 0
	for _, r := range runs {
		if r.RunType != "auto_video_gen" {
			continue
		}
		if t, err := time.Parse(time.RFC3339, r.StartedAt); err == nil {
			if t.In(ictLoc).Format("2006-01-02") == todayKey {
				todayCount++
			}
		}
	}
	if todayCount >= dailyTarget {
		return
	}

	go h.runAutoVideoPipeline(cfg, "scheduled")
}

func (h *Handler) handleAutoGenStatus(w http.ResponseWriter, r *http.Request) {
	live := h.getAutoGenLiveState()
	var jobLog string
	if live.JobID != "" {
		if j, ok := h.video.Jobs().Get(live.JobID); ok {
			jobLog = j.Log
		}
	}
	httpjson.Write(w, http.StatusOK, map[string]any{
		"ok":     true,
		"live":   live,
		"jobLog": jobLog,
	})
}

func (h *Handler) handleRunAutoGenNow(w http.ResponseWriter, r *http.Request) {
	h.autoGenMu.Lock()
	if h.autoGenLive.Running {
		live := h.autoGenLive
		h.autoGenMu.Unlock()
		httpjson.Write(w, http.StatusConflict, map[string]any{
			"ok":    false,
			"error": "Auto video generation is already running.",
			"live":  live,
		})
		return
	}
	h.autoGenMu.Unlock()

	cfg, err := h.socialDB.GetAutomationConfig()
	if err != nil {
		httpjson.Error(w, http.StatusInternalServerError, err.Error())
		return
	}

	// Allow optional niche/style override in request body
	var req struct {
		Niche string `json:"niche"`
		Style string `json:"style"`
	}
	_ = json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&req)
	if strings.TrimSpace(req.Niche) != "" {
		cfg.AutoGenNiche = strings.TrimSpace(req.Niche)
	}
	if strings.TrimSpace(req.Style) != "" {
		cfg.AutoGenStyle = strings.TrimSpace(req.Style)
	}

	go h.runAutoVideoPipeline(cfg, "manual")
	// Give goroutine a tiny moment to mark Running=true
	time.Sleep(50 * time.Millisecond)

	httpjson.Write(w, http.StatusOK, map[string]any{
		"ok":   true,
		"live": h.getAutoGenLiveState(),
	})
}

func (h *Handler) runAutoVideoPipeline(cfg db.AutomationConfig, trigger string) {
	h.autoGenMu.Lock()
	if h.autoGenLive.Running {
		h.autoGenMu.Unlock()
		return
	}
	started := time.Now().UTC().Format(time.RFC3339)
	h.autoGenLive = AutoGenLiveState{
		Running:   true,
		Step:      "researching",
		StartedAt: started,
		Trigger:   trigger,
	}
	h.autoGenMu.Unlock()

	defer func() {
		h.setAutoGenLiveState(func(st *AutoGenLiveState) {
			st.Running = false
		})
	}()

	niche := strings.TrimSpace(cfg.AutoGenNiche)
	if niche == "" {
		niche = "Khmer tech, AI tools, coding comedy & digital safety for Cambodia"
	}

	log.Printf("[Auto-Video Worker] Starting (%s) topic research for niche: %s", trigger, niche)

	// Step 1: Pick a fresh Cambodia topic via Gemini (or curated fallback)
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
	ideas, _ := h.generateCambodiaTopics(ctx, niche)
	cancel()

	recentRuns, _ := h.socialDB.ListAutomationRuns(30)
	usedTopics := map[string]bool{}
	for _, r := range recentRuns {
		if r.RunType == "auto_video_gen" && r.Topic != "" {
			usedTopics[strings.ToLower(strings.TrimSpace(r.Topic))] = true
		}
	}

	var chosen ResearchTopicIdea
	for _, idea := range ideas {
		if !usedTopics[strings.ToLower(strings.TrimSpace(idea.TitleKhmer))] {
			chosen = idea
			break
		}
	}
	if chosen.TitleKhmer == "" && len(ideas) > 0 {
		chosen = ideas[0]
	}
	if chosen.TitleKhmer == "" {
		chosen = ResearchTopicIdea{
			TitleKhmer:     "គន្លឹះប្រើ AI ជួយសរសេរកូដឱ្យលឿនជាងមុន ៣ ដង",
			HookKhmer:      "ឈប់សរសេរកូដដដែលៗទៀត! សាកវិធី AI នេះមើល!",
			SuggestedStyle: "coding-tutorial",
		}
	}

	style := strings.TrimSpace(cfg.AutoGenStyle)
	if style == "" || style == "AI recommendation" {
		if strings.TrimSpace(chosen.SuggestedStyle) != "" {
			style = chosen.SuggestedStyle
		} else {
			style = "AI recommendation"
		}
	}
	format := strings.TrimSpace(cfg.AutoGenFormat)
	if format == "" {
		format = "9:16"
	}
	duration := strings.TrimSpace(cfg.AutoGenDuration)
	if duration == "" {
		duration = "45-60s"
	}

	topicPrompt := chosen.TitleKhmer
	if strings.TrimSpace(chosen.HookKhmer) != "" {
		topicPrompt = fmt.Sprintf("%s\nOpening Hook: %s", chosen.TitleKhmer, chosen.HookKhmer)
	}

	projectName := fmt.Sprintf("auto_%s", time.Now().Format("20060102_150405"))
	h.setAutoGenLiveState(func(st *AutoGenLiveState) {
		st.Step = "rendering"
		st.Topic = chosen.TitleKhmer
		st.ProjectSlug = projectName
	})

	// Step 2: Launch local video generation job
	job, err := h.video.StartJob(video.VideoGenRequest{
		Topic:       topicPrompt,
		VisualStyle: style,
		Format:      format,
		Duration:    duration,
		ProjectName: projectName,
	})
	if err != nil {
		errMsg := "Failed to start auto video job: " + err.Error()
		log.Printf("[Auto-Video Worker] %s", errMsg)
		h.setAutoGenLiveState(func(st *AutoGenLiveState) {
			st.Step = "error"
			st.LastError = errMsg
		})
		_ = h.socialDB.InsertAutomationRun(db.AutomationRun{
			RunType:      "auto_video_gen",
			Topic:        chosen.TitleKhmer,
			Status:       "error",
			ProjectSlug:  projectName,
			ErrorMessage: errMsg,
			StartedAt:    started,
			FinishedAt:   time.Now().UTC().Format(time.RFC3339),
		})
		return
	}

	h.setAutoGenLiveState(func(st *AutoGenLiveState) {
		st.JobID = job.ID
	})
	log.Printf("[Auto-Video Worker] Started video job %s (%s) for topic: %s", job.ID, job.Agent, chosen.TitleKhmer)

	// Wait for local video job to finish (up to 26 min)
	deadline := time.Now().Add(26 * time.Minute)
	var finalJob *video.VideoJob
	for time.Now().Before(deadline) {
		time.Sleep(3 * time.Second)
		j, ok := h.video.Jobs().Get(job.ID)
		if !ok {
			break
		}
		if j.Status != "running" {
			finalJob = j
			break
		}
	}

	if finalJob == nil || finalJob.Status != "done" || finalJob.VideoFile == "" {
		errMsg := "Video generation did not produce an MP4"
		if finalJob != nil && finalJob.Error != "" {
			errMsg = finalJob.Error
		}
		log.Printf("[Auto-Video Worker] Job %s failed: %s", job.ID, errMsg)
		h.setAutoGenLiveState(func(st *AutoGenLiveState) {
			st.Step = "error"
			st.LastError = errMsg
		})
		_ = h.socialDB.InsertAutomationRun(db.AutomationRun{
			RunType:      "auto_video_gen",
			Topic:        chosen.TitleKhmer,
			Status:       "error",
			ProjectSlug:  projectName,
			ErrorMessage: errMsg,
			StartedAt:    started,
			FinishedAt:   time.Now().UTC().Format(time.RFC3339),
		})
		return
	}

	slug := filepath.Base(finalJob.ProjectDir)
	campaignID := ""

	// Step 3: Optionally auto-schedule rendered video to configured destinations
	if cfg.AutoGenScheduleAfter {
		h.setAutoGenLiveState(func(st *AutoGenLiveState) {
			st.Step = "scheduling"
			st.ProjectSlug = slug
		})
		cid, schedErr := h.autoScheduleGeneratedVideo(cfg, slug, chosen, finalJob.ProjectDir)
		if schedErr != nil {
			log.Printf("[Auto-Video Worker] Video rendered (%s) but auto-schedule skipped: %v", slug, schedErr)
		} else {
			campaignID = cid
		}
	}

	h.setAutoGenLiveState(func(st *AutoGenLiveState) {
		st.Step = "done"
		st.ProjectSlug = slug
		st.CampaignID = campaignID
		st.LastError = ""
	})

	_ = h.socialDB.InsertAutomationRun(db.AutomationRun{
		RunType:     "auto_video_gen",
		Topic:       chosen.TitleKhmer,
		Status:      "completed",
		ProjectSlug: slug,
		CampaignID:  campaignID,
		StartedAt:   started,
		FinishedAt:  time.Now().UTC().Format(time.RFC3339),
	})
	log.Printf("[Auto-Video Worker] Completed video %s (campaign=%s)", slug, campaignID)
}

func (h *Handler) autoScheduleGeneratedVideo(cfg db.AutomationConfig, slug string, idea ResearchTopicIdea, projectDir string) (string, error) {
	allDests, err := h.socialDB.ListDestinations()
	if err != nil {
		return "", err
	}
	destMap := map[string]db.SocialDestination{}
	var targetIDs []string
	for _, d := range allDests {
		destMap[d.ID] = d
	}

	if cfg.DefaultGroupID != "" {
		groups, _ := h.socialDB.ListDestinationGroups()
		for _, g := range groups {
			if g.ID == cfg.DefaultGroupID {
				targetIDs = append(targetIDs, g.DestinationIDs...)
				break
			}
		}
	}
	if len(targetIDs) == 0 {
		for _, d := range allDests {
			if d.Enabled {
				targetIDs = append(targetIDs, d.ID)
			}
		}
	}
	if len(targetIDs) == 0 {
		return "", fmt.Errorf("no enabled social destinations to schedule")
	}

	// Read generated output/post.txt if available
	title := idea.TitleKhmer
	caption := idea.HookKhmer
	if rawPost, err := os.ReadFile(filepath.Join(projectDir, "output", "post.txt")); err == nil {
		txt := strings.TrimSpace(string(rawPost))
		if txt != "" {
			caption = txt
		}
	}

	schedAt := nextCambodiaSlotRFC3339(cfg.Times)
	approvalStatus := "approved"
	if cfg.RequireApproval {
		approvalStatus = "pending_approval"
	}

	campaignID := db.NewShortID("cmp")
	var jobs []db.CampaignJob
	seen := map[string]bool{}
	for _, did := range targetIDs {
		if seen[did] {
			continue
		}
		seen[did] = true
		d, ok := destMap[did]
		if !ok || !d.Enabled {
			continue
		}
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
	}
	if len(jobs) == 0 {
		return "", fmt.Errorf("no enabled destinations matched")
	}

	campaign := db.PublishCampaign{
		ID:                campaignID,
		ProjectSlug:       slug,
		Title:             title,
		BaseCaption:       caption,
		UseThumbnail:      true,
		PlatformOverrides: map[string]db.PlatformOverride{},
		ScheduledAt:       schedAt,
		Timezone:          "Asia/Phnom_Penh",
		ApprovalStatus:    approvalStatus,
		Status:            "pending",
		Jobs:              jobs,
	}
	if err := h.socialDB.CreateCampaignWithJobs(campaign, jobs); err != nil {
		return "", err
	}
	_ = h.socialDB.InsertLog(db.PublishLogEntry{
		Platform:    "multi",
		Action:      "auto_gen_schedule",
		ProjectSlug: slug,
		RemoteID:    campaignID,
		Title:       title,
		Caption:     caption,
		ScheduledAt: schedAt,
		Status:      "ok",
		Detail:      fmt.Sprintf("Auto-generated & scheduled across %d destination(s) (approval=%s)", len(jobs), approvalStatus),
	})
	return campaignID, nil
}

func nextCambodiaSlotRFC3339(times []string) string {
	ictLoc, err := time.LoadLocation("Asia/Phnom_Penh")
	if err != nil {
		ictLoc = time.FixedZone("ICT", 7*3600)
	}
	if len(times) == 0 {
		times = []string{"19:30"}
	}
	now := time.Now().In(ictLoc)
	minTime := now.Add(20 * time.Minute)

	for dayOffset := 0; dayOffset < 7; dayOffset++ {
		day := now.AddDate(0, 0, dayOffset)
		for _, slot := range times {
			var hh, mm int
			if _, err := fmt.Sscanf(slot, "%d:%d", &hh, &mm); err != nil {
				continue
			}
			cand := time.Date(day.Year(), day.Month(), day.Day(), hh, mm, 0, 0, ictLoc)
			if cand.After(minTime) {
				return cand.UTC().Format(time.RFC3339)
			}
		}
	}
	return now.Add(2 * time.Hour).UTC().Format(time.RFC3339)
}

func (h *Handler) generateCambodiaTopics(ctx context.Context, niche string) ([]ResearchTopicIdea, string) {
	if len(h.cfg.APIKeys) > 0 {
		prompt := fmt.Sprintf(`You are an autonomous Cambodian content strategist for Phnom Penh Khmer Reels/Shorts/TikTok.
Research 5 high-CTR, practical, relatable short-video topic ideas for Cambodia right now in this niche: %s.
Return ONLY a valid JSON array of 5 objects with these exact keys:
titleKhmer, category, hookKhmer, recommendedSlot (Phnom Penh ICT time like "19:30 ICT" or "12:00 ICT"), suggestedStyle (one of: coding-tutorial, stickman, 2d-story, pixar-3d, camera), whyCambodia (1 concise sentence).
Use 100%% natural modern Phnom Penh spoken Khmer (ភាសានិយាយ), never stiff textbook Khmer.`, niche)

		body, _ := json.Marshal(map[string]any{
			"contents": []map[string]any{
				{"parts": []map[string]any{{"text": prompt}}},
			},
			"generationConfig": map[string]any{
				"responseMimeType": "application/json",
			},
		})
		endpoint := fmt.Sprintf("%s/gemini-2.5-flash:generateContent?key=%s", h.cfg.GeminiBaseURL, h.cfg.APIKeys[0])
		httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(body))
		if err == nil {
			httpReq.Header.Set("Content-Type", "application/json")
			if resp, err := h.httpClient.Do(httpReq); err == nil {
				raw, _ := io.ReadAll(io.LimitReader(resp.Body, 2<<20))
				_ = resp.Body.Close()
				if resp.StatusCode >= 200 && resp.StatusCode < 300 {
					var gResp struct {
						Candidates []struct {
							Content struct {
								Parts []struct {
									Text string `json:"text"`
								} `json:"parts"`
							} `json:"content"`
						} `json:"candidates"`
					}
					if json.Unmarshal(raw, &gResp) == nil && len(gResp.Candidates) > 0 && len(gResp.Candidates[0].Content.Parts) > 0 {
						var ideas []ResearchTopicIdea
						txt := strings.TrimSpace(gResp.Candidates[0].Content.Parts[0].Text)
						if json.Unmarshal([]byte(txt), &ideas) == nil && len(ideas) > 0 {
							return ideas, "gemini-2.5-flash"
						}
					}
				}
			}
		}
	}

	return []ResearchTopicIdea{
		{
			TitleKhmer:      "ឧបករណ៍ AI ឥតគិតថ្លៃ ៣ សម្រាប់សិស្ស និងអ្នកធ្វើការនៅភ្នំពេញ",
			Category:        "AI & Productivity",
			HookKhmer:       "កុំចំណាយលុយទិញ AI ប្រចាំខែ បើបងប្អូនមិនទាន់សាក ៣ នេះ!",
			RecommendedSlot: "19:30 ICT",
			SuggestedStyle:  "coding-tutorial",
			WhyCambodia:     "High save & share rate among Phnom Penh university students and office workers.",
		},
		{
			TitleKhmer:      "កំហុស Git ១ ជួរ ដែលធ្វើឱ្យកូដក្រុមទាំងមូលដាច់ថ្ងៃសុក្រ",
			Category:        "Dev Comedy",
			HookKhmer:       "អ្នកណាខ្លះធ្លាប់ git push --force ហើយអង្គុយញ័រដៃ?",
			RecommendedSlot: "20:30 ICT",
			SuggestedStyle:  "stickman",
			WhyCambodia:     "Relatable Cambodian developer humor drives strong comments and shares on Facebook Reels.",
		},
		{
			TitleKhmer:      "របៀបការពារគណនី Facebook & Telegram កុំឱ្យគេ Hack តាម Link ក្លែងក្លាយ",
			Category:        "Cybersecurity",
			HookKhmer:       "Link ១ នេះកំពុងដើរបោកអ្នកប្រើ Telegram នៅខ្មែរច្រើនណាស់!",
			RecommendedSlot: "12:00 ICT",
			SuggestedStyle:  "2d-story",
			WhyCambodia:     "Digital safety is one of the highest-shared practical topics in Cambodia.",
		},
	}, "curated_cambodia_fallback"
}

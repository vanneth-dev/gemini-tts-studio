package server

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

// --- 1. Multi-Platform Destinations (Accounts / Pages / Channels) ---

func (s *Server) handleListDestinations(w http.ResponseWriter, r *http.Request) {
	items, err := s.socialDB.ListDestinations()
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":           true,
		"destinations": items,
	})
}

func (s *Server) handleCreateDestination(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Platform          string            `json:"platform"`
		Name              string            `json:"name"`
		Handle            string            `json:"handle"`
		AccountIdentifier string            `json:"accountIdentifier"`
		Credentials       map[string]string `json:"credentials"`
		Enabled           *bool             `json:"enabled"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 2<<20)).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "Invalid JSON payload")
		return
	}

	req.Platform = strings.ToLower(strings.TrimSpace(req.Platform))
	switch req.Platform {
	case "facebook", "youtube", "telegram", "tiktok", "instagram":
	default:
		writeError(w, http.StatusBadRequest, "platform must be one of: facebook, youtube, telegram, tiktok, instagram")
		return
	}

	req.Name = strings.TrimSpace(req.Name)
	if req.Name == "" {
		writeError(w, http.StatusBadRequest, "name is required")
		return
	}

	cleanCreds := map[string]string{}
	hint := ""
	for k, v := range req.Credentials {
		if trimmed := strings.TrimSpace(v); trimmed != "" {
			cleanCreds[k] = trimmed
			if hint == "" && (strings.Contains(strings.ToLower(k), "token") || strings.Contains(strings.ToLower(k), "secret")) {
				hint = maskSecret(trimmed)
			}
		}
	}

	enc, err := s.cipher.EncryptMap(cleanCreds)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Failed to encrypt credentials: "+err.Error())
		return
	}

	enabled := true
	if req.Enabled != nil {
		enabled = *req.Enabled
	}

	dest := SocialDestination{
		ID:                 newShortID("dest"),
		Platform:           req.Platform,
		Name:               req.Name,
		Handle:             strings.TrimSpace(req.Handle),
		AccountIdentifier:  strings.TrimSpace(req.AccountIdentifier),
		EncryptedCreds:     enc,
		HasCredentials:     len(cleanCreds) > 0,
		CredentialHint:     hint,
		Enabled:            enabled,
		Status:             "unverified",
		PermissionsSummary: "Saved (encrypted) — click Verify to test permissions",
	}
	if err := s.socialDB.UpsertDestination(dest); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	_ = s.socialDB.InsertLog(PublishLogEntry{
		Platform:        dest.Platform,
		DestinationID:   dest.ID,
		DestinationName: dest.Name,
		Action:          "account_create",
		Status:          "ok",
		Detail:          fmt.Sprintf("Connected %s destination (%s)", dest.Platform, dest.Name),
	})

	writeJSON(w, http.StatusOK, map[string]any{
		"ok":          true,
		"destination": dest,
	})
}

func (s *Server) handleUpdateDestination(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(r.PathValue("id"))
	existing, err := s.socialDB.GetDestination(id)
	if err != nil {
		writeError(w, http.StatusNotFound, err.Error())
		return
	}

	var req struct {
		Name              *string           `json:"name"`
		Handle            *string           `json:"handle"`
		AccountIdentifier *string           `json:"accountIdentifier"`
		Credentials       map[string]string `json:"credentials"`
		Enabled           *bool             `json:"enabled"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 2<<20)).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "Invalid JSON payload")
		return
	}

	if req.Name != nil && strings.TrimSpace(*req.Name) != "" {
		existing.Name = strings.TrimSpace(*req.Name)
	}
	if req.Handle != nil {
		existing.Handle = strings.TrimSpace(*req.Handle)
	}
	if req.AccountIdentifier != nil {
		existing.AccountIdentifier = strings.TrimSpace(*req.AccountIdentifier)
	}
	if req.Enabled != nil {
		existing.Enabled = *req.Enabled
	}

	if len(req.Credentials) > 0 {
		merged, _ := s.cipher.DecryptMap(existing.EncryptedCreds)
		if merged == nil {
			merged = map[string]string{}
		}
		for k, v := range req.Credentials {
			if trimmed := strings.TrimSpace(v); trimmed != "" {
				merged[k] = trimmed
				if strings.Contains(strings.ToLower(k), "token") || strings.Contains(strings.ToLower(k), "secret") {
					existing.CredentialHint = maskSecret(trimmed)
				}
			}
		}
		enc, err := s.cipher.EncryptMap(merged)
		if err != nil {
			writeError(w, http.StatusInternalServerError, err.Error())
			return
		}
		existing.EncryptedCreds = enc
		existing.HasCredentials = true
		existing.Status = "unverified"
	}

	if err := s.socialDB.UpsertDestination(*existing); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	_ = s.socialDB.InsertLog(PublishLogEntry{
		Platform:        existing.Platform,
		DestinationID:   existing.ID,
		DestinationName: existing.Name,
		Action:          "account_update",
		Status:          "ok",
		Detail:          fmt.Sprintf("Updated destination %s (enabled=%v)", existing.Name, existing.Enabled),
	})
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":          true,
		"destination": existing,
	})
}

func (s *Server) handleDeleteDestination(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(r.PathValue("id"))
	existing, _ := s.socialDB.GetDestination(id)
	if err := s.socialDB.DeleteDestination(id); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	plat, name := "system", id
	if existing != nil {
		plat, name = existing.Platform, existing.Name
	}
	_ = s.socialDB.InsertLog(PublishLogEntry{
		Platform:        plat,
		DestinationID:   id,
		DestinationName: name,
		Action:          "account_delete",
		Status:          "ok",
		Detail:          fmt.Sprintf("Removed destination %s from studio", name),
	})
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "id": id})
}

func (s *Server) handleCheckDestination(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(r.PathValue("id"))
	dest, err := s.socialDB.GetDestination(id)
	if err != nil {
		writeError(w, http.StatusNotFound, err.Error())
		return
	}

	res := s.CheckDestinationConnection(r.Context(), *dest)
	dest.Status = res.Status
	if res.Handle != "" {
		dest.Handle = res.Handle
	}
	if res.PermissionsSummary != "" {
		dest.PermissionsSummary = res.PermissionsSummary
	}
	dest.LastError = res.ErrorMessage
	dest.LastCheckedAt = time.Now().UTC().Format(time.RFC3339)
	_ = s.socialDB.UpsertDestination(*dest)

	logStatus := "ok"
	if res.Status != "connected" {
		logStatus = "error"
	}
	_ = s.socialDB.InsertLog(PublishLogEntry{
		Platform:        dest.Platform,
		DestinationID:   dest.ID,
		DestinationName: dest.Name,
		Action:          "account_verify",
		Status:          logStatus,
		ErrorMessage:    res.ErrorMessage,
		Detail:          res.PermissionsSummary,
	})

	writeJSON(w, http.StatusOK, map[string]any{
		"ok":          res.Status == "connected",
		"destination": dest,
	})
}

// --- 2. Reusable Destination Groups ---

func (s *Server) handleListDestinationGroups(w http.ResponseWriter, r *http.Request) {
	groups, err := s.socialDB.ListDestinationGroups()
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":     true,
		"groups": groups,
	})
}

func (s *Server) handleSaveDestinationGroup(w http.ResponseWriter, r *http.Request) {
	var req DestinationGroup
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "Invalid JSON payload")
		return
	}
	req.Name = strings.TrimSpace(req.Name)
	if req.Name == "" {
		writeError(w, http.StatusBadRequest, "Group name is required")
		return
	}
	if req.ID == "" {
		req.ID = strings.TrimSpace(r.PathValue("id"))
	}
	if req.ID == "" {
		req.ID = newShortID("grp")
	}
	if err := s.socialDB.UpsertDestinationGroup(req); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	_ = s.socialDB.InsertLog(PublishLogEntry{
		Platform:        "system",
		DestinationID:   req.ID,
		DestinationName: req.Name,
		Action:          "group_save",
		Status:          "ok",
		Detail:          fmt.Sprintf("Saved destination group %q (%d destinations)", req.Name, len(req.DestinationIDs)),
	})
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "group": req})
}

func (s *Server) handleDeleteDestinationGroup(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(r.PathValue("id"))
	_ = s.socialDB.DeleteDestinationGroup(id)
	_ = s.socialDB.InsertLog(PublishLogEntry{
		Platform:      "system",
		DestinationID: id,
		Action:        "group_delete",
		Status:        "ok",
		Detail:        "Deleted destination group " + id,
	})
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "id": id})
}

// --- 3. Multi-Destination Publishing Campaigns ---

func (s *Server) handleListCampaigns(w http.ResponseWriter, r *http.Request) {
	campaigns, err := s.socialDB.ListCampaigns(80)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":        true,
		"campaigns": campaigns,
	})
}

func (s *Server) handleCreateCampaign(w http.ResponseWriter, r *http.Request) {
	var req struct {
		ProjectSlug       string                      `json:"projectSlug"`
		Title             string                      `json:"title"`
		BaseCaption       string                      `json:"baseCaption"`
		FirstComment      string                      `json:"firstComment"`
		UseThumbnail      *bool                       `json:"useThumbnail"`
		DestinationIDs    []string                    `json:"destinationIds"`
		PlatformOverrides map[string]PlatformOverride `json:"platformOverrides"`
		PublishNow        bool                        `json:"publishNow"`
		ScheduledAt       string                      `json:"scheduledAt"` // RFC3339
		RequireApproval   *bool                       `json:"requireApproval"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 2<<20)).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "Invalid JSON payload")
		return
	}
	req.ProjectSlug = strings.TrimSpace(req.ProjectSlug)
	if req.ProjectSlug == "" {
		writeError(w, http.StatusBadRequest, "projectSlug is required")
		return
	}
	if _, ok := s.projects.ResolveVideoPath(req.ProjectSlug); !ok {
		writeError(w, http.StatusNotFound, "Rendered MP4 not found for project: "+req.ProjectSlug)
		return
	}
	if len(req.DestinationIDs) == 0 {
		writeError(w, http.StatusBadRequest, "Select at least one publishing destination")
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

	autoCfg, _ := s.socialDB.GetAutomationConfig()
	approvalStatus := "approved"
	if req.RequireApproval != nil && *req.RequireApproval {
		approvalStatus = "pending_approval"
	} else if req.RequireApproval == nil && !req.PublishNow && autoCfg.RequireApproval {
		approvalStatus = "pending_approval"
	}

	schedAt := strings.TrimSpace(req.ScheduledAt)
	if req.PublishNow {
		schedAt = ""
	} else if schedAt != "" {
		if parsed, err := time.Parse(time.RFC3339, schedAt); err != nil {
			writeError(w, http.StatusBadRequest, "scheduledAt must be a valid RFC3339 timestamp")
			return
		} else {
			schedAt = parsed.UTC().Format(time.RFC3339)
		}
	}

	useThumb := true
	if req.UseThumbnail != nil {
		useThumb = *req.UseThumbnail
	}
	if req.PlatformOverrides == nil {
		req.PlatformOverrides = map[string]PlatformOverride{}
	}

	campaignID := newShortID("cmp")
	seen := map[string]bool{}
	jobs := make([]CampaignJob, 0, len(req.DestinationIDs))
	for _, did := range req.DestinationIDs {
		if seen[did] {
			continue
		}
		seen[did] = true
		d, ok := destMap[did]
		if !ok || !d.Enabled {
			continue
		}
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
	}
	if len(jobs) == 0 {
		writeError(w, http.StatusBadRequest, "No enabled destinations matched the selection")
		return
	}

	campaign := PublishCampaign{
		ID:                campaignID,
		ProjectSlug:       req.ProjectSlug,
		Title:             strings.TrimSpace(req.Title),
		BaseCaption:       strings.TrimSpace(req.BaseCaption),
		FirstComment:      strings.TrimSpace(req.FirstComment),
		UseThumbnail:      useThumb,
		PlatformOverrides: req.PlatformOverrides,
		ScheduledAt:       schedAt,
		Timezone:          "Asia/Phnom_Penh",
		ApprovalStatus:    approvalStatus,
		Status:            "pending",
		Jobs:              jobs,
	}

	if err := s.socialDB.CreateCampaignWithJobs(campaign, jobs); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	_ = s.socialDB.InsertLog(PublishLogEntry{
		Platform:    "multi",
		Action:      "campaign_create",
		ProjectSlug: campaign.ProjectSlug,
		RemoteID:    campaign.ID,
		Title:       campaign.Title,
		Caption:     campaign.BaseCaption,
		ScheduledAt: campaign.ScheduledAt,
		Status:      "ok",
		Detail:      fmt.Sprintf("Queued campaign across %d destination(s) (approval=%s)", len(jobs), approvalStatus),
	})

	// Dispatch immediately in background if approved & PublishNow (or scheduled for Facebook/YouTube native remote scheduling!)
	if approvalStatus == "approved" && (req.PublishNow || schedAt == "") {
		go s.dispatchCampaign(campaignID, "")
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"ok":       true,
		"campaign": campaign,
	})
}

func (s *Server) handleApproveCampaign(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(r.PathValue("id"))
	if err := s.socialDB.UpdateCampaignStatus(id, "approved", "pending"); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	// If due immediately, trigger dispatch
	go s.tickScheduledCampaigns()
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "id": id, "approvalStatus": "approved"})
}

func (s *Server) handleCancelCampaign(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(r.PathValue("id"))
	_ = s.socialDB.UpdateCampaignStatus(id, "canceled", "canceled")
	campaigns, _ := s.socialDB.ListCampaigns(100)
	for _, c := range campaigns {
		if c.ID == id {
			for _, j := range c.Jobs {
				if j.Status == "queued" || j.Status == "failed" {
					j.Status = "canceled"
					_ = s.socialDB.UpdateJob(j)
				}
			}
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "id": id, "status": "canceled"})
}

func (s *Server) handleRetryCampaignFailed(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(r.PathValue("id"))
	jobID := strings.TrimSpace(r.PathValue("jobId"))

	campaigns, err := s.socialDB.ListCampaigns(100)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	retried := 0
	for _, c := range campaigns {
		if c.ID != id {
			continue
		}
		for _, j := range c.Jobs {
			if jobID != "" && j.ID != jobID {
				continue
			}
			// Strictly retry ONLY failed jobs; never touch published/scheduled_remote jobs!
			if j.Status == "failed" {
				j.Status = "queued"
				j.NextRetryAt = ""
				j.ErrorMessage = ""
				_ = s.socialDB.UpdateJob(j)
				retried++
			}
		}
	}
	if retried > 0 {
		go s.dispatchCampaign(id, jobID)
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "retried": retried})
}

// --- 4. Cambodia Automation & AI Topic Research ---

func (s *Server) handleGetAutomationConfig(w http.ResponseWriter, r *http.Request) {
	cfg, err := s.socialDB.GetAutomationConfig()
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	runs, _ := s.socialDB.ListAutomationRuns(30)
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":          true,
		"config":      cfg,
		"runs":        runs,
		"autoGenLive": s.getAutoGenLiveState(),
	})
}

func (s *Server) handleSaveAutomationConfig(w http.ResponseWriter, r *http.Request) {
	var req AutomationConfig
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "Invalid JSON payload")
		return
	}
	if req.Timezone == "" {
		req.Timezone = "Asia/Phnom_Penh"
	}
	// Apply Cambodia peak defaults for presets if times not provided
	switch req.Preset {
	case "one_per_day":
		if len(req.Times) == 0 {
			req.Times = []string{"19:30"}
		}
	case "two_per_day":
		if len(req.Times) < 2 {
			req.Times = []string{"12:00", "19:30"}
		}
	case "weekdays_only":
		if len(req.Times) == 0 {
			req.Times = []string{"19:30"}
		}
	case "weekends_only":
		if len(req.Times) == 0 {
			req.Times = []string{"11:00", "20:00"}
		}
	case "manual_approval":
		req.RequireApproval = true
	case "full_auto":
		req.RequireApproval = false
		req.Enabled = true
	}

	if err := s.socialDB.SaveAutomationConfig(req); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	_ = s.socialDB.InsertAutomationRun(AutomationRun{
		RunType: "config_update",
		Topic:   fmt.Sprintf("Preset: %s (enabled=%v, approval=%v)", req.Preset, req.Enabled, req.RequireApproval),
		Status:  "ok",
	})
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "config": req})
}

func (s *Server) handleToggleAutomation(enable bool) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		cfg, _ := s.socialDB.GetAutomationConfig()
		cfg.Enabled = enable
		_ = s.socialDB.SaveAutomationConfig(cfg)
		action := "Paused automation"
		if enable {
			action = "Resumed automation"
		}
		_ = s.socialDB.InsertAutomationRun(AutomationRun{
			RunType: "automation_toggle",
			Topic:   action,
			Status:  "ok",
		})
		writeJSON(w, http.StatusOK, map[string]any{"ok": true, "config": cfg})
	}
}

type ResearchTopicIdea struct {
	TitleKhmer      string `json:"titleKhmer"`
	Category        string `json:"category"`
	HookKhmer       string `json:"hookKhmer"`
	RecommendedSlot string `json:"recommendedSlot"`
	SuggestedStyle  string `json:"suggestedStyle"`
	WhyCambodia     string `json:"whyCambodia"`
}

func (s *Server) handleCambodiaTopicResearch(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Niche string `json:"niche"`
	}
	_ = json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&req)
	niche := strings.TrimSpace(req.Niche)
	if niche == "" {
		niche = "Tech, AI, Programming, Business & Digital Skills in Phnom Penh, Cambodia"
	}

	started := time.Now().UTC().Format(time.RFC3339)

	// If Gemini API key is configured, run real AI topic research via Gemini 2.5 Flash
	if len(s.cfg.APIKeys) > 0 {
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
		endpoint := fmt.Sprintf("%s/gemini-2.5-flash:generateContent?key=%s", s.cfg.GeminiBaseURL, s.cfg.APIKeys[0])
		httpReq, err := http.NewRequestWithContext(r.Context(), http.MethodPost, endpoint, bytes.NewReader(body))
		if err == nil {
			httpReq.Header.Set("Content-Type", "application/json")
			if resp, err := s.httpClient.Do(httpReq); err == nil {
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
							_ = s.socialDB.InsertAutomationRun(AutomationRun{
								RunType:    "research",
								Topic:      niche,
								Status:     "ok",
								StartedAt:  started,
								FinishedAt: time.Now().UTC().Format(time.RFC3339),
							})
							writeJSON(w, http.StatusOK, map[string]any{
								"ok":     true,
								"source": "gemini-2.5-flash",
								"ideas":  ideas,
							})
							return
						}
					}
				}
			}
		}
	}

	// Fallback if GEMINI_API_KEY is not set
	fallback := []ResearchTopicIdea{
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
	}
	_ = s.socialDB.InsertAutomationRun(AutomationRun{
		RunType:    "research",
		Topic:      niche + " (local fallback — add GEMINI_API_KEY for live AI)",
		Status:     "ok",
		StartedAt:  started,
		FinishedAt: time.Now().UTC().Format(time.RFC3339),
	})
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":     true,
		"source": "curated_cambodia_fallback",
		"ideas":  fallback,
	})
}

// --- 5. Dashboard Summary & Cached SQLite Analytics ---

func (s *Server) handleDashboardSummary(w http.ResponseWriter, r *http.Request) {
	dests, _ := s.socialDB.ListDestinations()
	groups, _ := s.socialDB.ListDestinationGroups()
	campaigns, _ := s.socialDB.ListCampaigns(100)
	autoCfg, _ := s.socialDB.GetAutomationConfig()

	platformSet := map[string]bool{}
	enabledDests := 0
	for _, d := range dests {
		if d.Enabled {
			enabledDests++
			platformSet[d.Platform] = true
		}
	}

	var upcomingCount, publishedCount, failedCount, pendingApprovalCount int
	for _, c := range campaigns {
		if c.ApprovalStatus == "pending_approval" {
			pendingApprovalCount++
		}
		for _, j := range c.Jobs {
			switch j.Status {
			case "queued", "scheduled_remote":
				upcomingCount++
			case "published":
				publishedCount++
			case "failed":
				failedCount++
			}
		}
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"ok":                   true,
		"connectedPlatforms":   len(platformSet),
		"totalDestinations":    len(dests),
		"enabledDestinations":  enabledDests,
		"destinationGroups":    len(groups),
		"upcomingScheduled":    upcomingCount,
		"publishedJobs":        publishedCount,
		"failedJobs":           failedCount,
		"pendingApproval":      pendingApprovalCount,
		"automationEnabled":    autoCfg.Enabled,
		"automationPreset":     autoCfg.Preset,
		"automationTimezone":   autoCfg.Timezone,
		"autoGenEnabled":       autoCfg.AutoGenEnabled,
		"autoGenLive":          s.getAutoGenLiveState(),
	})
}

func (s *Server) handleGetAnalytics(w http.ResponseWriter, r *http.Request) {
	platform := strings.TrimSpace(r.URL.Query().Get("platform"))
	snaps, err := s.socialDB.ListAnalyticsSnapshots(platform)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	var totalViews, totalLikes, totalComments, totalShares, totalReach int64
	for _, sn := range snaps {
		totalViews += sn.Views
		totalLikes += sn.Likes
		totalComments += sn.Comments
		totalShares += sn.Shares
		totalReach += sn.Reach
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":       true,
		"source":   "sqlite",
		"totals": map[string]int64{
			"views":    totalViews,
			"likes":    totalLikes,
			"comments": totalComments,
			"shares":   totalShares,
			"reach":    totalReach,
		},
		"snapshots": snaps,
	})
}

func (s *Server) handleSyncAnalytics(w http.ResponseWriter, r *http.Request) {
	dests, err := s.socialDB.ListDestinations()
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	syncedTotal := 0
	var warnings []string
	for _, d := range dests {
		if !d.Enabled || !d.HasCredentials {
			continue
		}
		snaps, err := s.FetchDestinationAnalytics(r.Context(), d)
		if err != nil {
			warnings = append(warnings, fmt.Sprintf("%s: %v", d.Name, err))
			continue
		}
		if len(snaps) > 0 {
			_ = s.socialDB.UpsertAnalyticsSnapshots(snaps)
			syncedTotal += len(snaps)
		}
	}
	_ = s.socialDB.InsertAutomationRun(AutomationRun{
		RunType: "analytics_sync",
		Topic:   fmt.Sprintf("Synced %d posts across connected accounts", syncedTotal),
		Status:  "ok",
	})
	_ = s.socialDB.InsertLog(PublishLogEntry{
		Platform:     "multi",
		Action:       "analytics_sync",
		Status:       "ok",
		ErrorMessage: strings.Join(warnings, "; "),
		Detail:       fmt.Sprintf("Synced %d post analytics snapshot(s) into studio/studio.db", syncedTotal),
	})
	snaps, _ := s.socialDB.ListAnalyticsSnapshots("")
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":          true,
		"syncedCount": syncedTotal,
		"warnings":    warnings,
		"snapshots":   snaps,
	})
}

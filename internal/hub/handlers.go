package hub

import (
	"encoding/json"
	"fmt"
	"gemini-tts-studio/go/internal/crypto"
	"gemini-tts-studio/go/internal/db"
	"gemini-tts-studio/go/internal/httpjson"
	"io"
	"net/http"
	"strings"
	"time"
)

// --- 1. Multi-Platform Destinations (Accounts / Pages / Channels) ---

func (h *Handler) handleListDestinations(w http.ResponseWriter, r *http.Request) {
	items, err := h.socialDB.ListDestinations()
	if err != nil {
		httpjson.Error(w, http.StatusInternalServerError, err.Error())
		return
	}
	includeCreds := strings.EqualFold(r.URL.Query().Get("includeCredentials"), "true") ||
		r.URL.Query().Get("decrypt") == "1"
	src := h.cipher.Source()
	for i := range items {
		items[i].EncryptionSource = src
		if includeCreds && strings.TrimSpace(items[i].EncryptedCreds) != "" {
			if creds, err := h.cipher.DecryptMap(items[i].EncryptedCreds); err == nil {
				items[i].Credentials = creds
			}
		}
	}
	httpjson.Write(w, http.StatusOK, map[string]any{
		"ok":               true,
		"encryptionSource": src,
		"destinations":     items,
	})
}

func (h *Handler) handleGetDestinationCredentials(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(r.PathValue("id"))
	dest, err := h.socialDB.GetDestination(id)
	if err != nil {
		httpjson.Error(w, http.StatusNotFound, err.Error())
		return
	}
	creds, err := h.cipher.DecryptMap(dest.EncryptedCreds)
	if err != nil {
		httpjson.Error(w, http.StatusInternalServerError, "Failed to decrypt credentials: "+err.Error())
		return
	}
	httpjson.Write(w, http.StatusOK, map[string]any{
		"ok":               true,
		"id":               dest.ID,
		"platform":         dest.Platform,
		"encryptionSource": h.cipher.Source(),
		"credentials":      creds,
	})
}

func (h *Handler) handleCreateDestination(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Platform          string            `json:"platform"`
		Name              string            `json:"name"`
		Handle            string            `json:"handle"`
		AccountIdentifier string            `json:"accountIdentifier"`
		Credentials       map[string]string `json:"credentials"`
		Enabled           *bool             `json:"enabled"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 2<<20)).Decode(&req); err != nil {
		httpjson.Error(w, http.StatusBadRequest, "Invalid JSON payload")
		return
	}

	req.Platform = strings.ToLower(strings.TrimSpace(req.Platform))
	switch req.Platform {
	case "facebook", "youtube", "telegram", "tiktok", "instagram":
	default:
		httpjson.Error(w, http.StatusBadRequest, "platform must be one of: facebook, youtube, telegram, tiktok, instagram")
		return
	}

	req.Name = strings.TrimSpace(req.Name)
	if req.Name == "" {
		httpjson.Error(w, http.StatusBadRequest, "name is required")
		return
	}

	cleanCreds := map[string]string{}
	hint := ""
	for k, v := range req.Credentials {
		if trimmed := strings.TrimSpace(v); trimmed != "" {
			cleanCreds[k] = trimmed
			if hint == "" && (strings.Contains(strings.ToLower(k), "token") || strings.Contains(strings.ToLower(k), "secret")) {
				hint = crypto.MaskSecret(trimmed)
			}
		}
	}

	enc, err := h.cipher.EncryptMap(cleanCreds)
	if err != nil {
		httpjson.Error(w, http.StatusInternalServerError, "Failed to encrypt credentials: "+err.Error())
		return
	}

	enabled := true
	if req.Enabled != nil {
		enabled = *req.Enabled
	}

	dest := db.SocialDestination{
		ID:                 db.NewShortID("dest"),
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
	if err := h.socialDB.UpsertDestination(dest); err != nil {
		httpjson.Error(w, http.StatusInternalServerError, err.Error())
		return
	}
	_ = h.socialDB.InsertLog(db.PublishLogEntry{
		Platform:        dest.Platform,
		DestinationID:   dest.ID,
		DestinationName: dest.Name,
		Action:          "account_create",
		Status:          "ok",
		Detail:          fmt.Sprintf("Connected %s destination (%s)", dest.Platform, dest.Name),
	})

	dest.Credentials = cleanCreds
	dest.EncryptionSource = h.cipher.Source()
	httpjson.Write(w, http.StatusOK, map[string]any{
		"ok":          true,
		"destination": dest,
	})
}

func (h *Handler) handleUpdateDestination(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(r.PathValue("id"))
	existing, err := h.socialDB.GetDestination(id)
	if err != nil {
		httpjson.Error(w, http.StatusNotFound, err.Error())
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
		httpjson.Error(w, http.StatusBadRequest, "Invalid JSON payload")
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
		merged, _ := h.cipher.DecryptMap(existing.EncryptedCreds)
		if merged == nil {
			merged = map[string]string{}
		}
		for k, v := range req.Credentials {
			if trimmed := strings.TrimSpace(v); trimmed != "" {
				merged[k] = trimmed
				if strings.Contains(strings.ToLower(k), "token") || strings.Contains(strings.ToLower(k), "secret") {
					existing.CredentialHint = crypto.MaskSecret(trimmed)
				}
			}
		}
		enc, err := h.cipher.EncryptMap(merged)
		if err != nil {
			httpjson.Error(w, http.StatusInternalServerError, err.Error())
			return
		}
		existing.EncryptedCreds = enc
		existing.HasCredentials = true
		existing.Status = "unverified"
	}

	if err := h.socialDB.UpsertDestination(*existing); err != nil {
		httpjson.Error(w, http.StatusInternalServerError, err.Error())
		return
	}
	_ = h.socialDB.InsertLog(db.PublishLogEntry{
		Platform:        existing.Platform,
		DestinationID:   existing.ID,
		DestinationName: existing.Name,
		Action:          "account_update",
		Status:          "ok",
		Detail:          fmt.Sprintf("Updated destination %s (enabled=%v)", existing.Name, existing.Enabled),
	})
	if creds, err := h.cipher.DecryptMap(existing.EncryptedCreds); err == nil {
		existing.Credentials = creds
	}
	existing.EncryptionSource = h.cipher.Source()
	httpjson.Write(w, http.StatusOK, map[string]any{
		"ok":          true,
		"destination": existing,
	})
}

func (h *Handler) handleDeleteDestination(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(r.PathValue("id"))
	existing, _ := h.socialDB.GetDestination(id)
	if err := h.socialDB.DeleteDestination(id); err != nil {
		httpjson.Error(w, http.StatusInternalServerError, err.Error())
		return
	}
	plat, name := "system", id
	if existing != nil {
		plat, name = existing.Platform, existing.Name
	}
	_ = h.socialDB.InsertLog(db.PublishLogEntry{
		Platform:        plat,
		DestinationID:   id,
		DestinationName: name,
		Action:          "account_delete",
		Status:          "ok",
		Detail:          fmt.Sprintf("Removed destination %s from studio", name),
	})
	httpjson.Write(w, http.StatusOK, map[string]any{"ok": true, "id": id})
}

func (h *Handler) handleCheckDestination(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(r.PathValue("id"))
	dest, err := h.socialDB.GetDestination(id)
	if err != nil {
		httpjson.Error(w, http.StatusNotFound, err.Error())
		return
	}

	res := h.CheckDestinationConnection(r.Context(), *dest)
	dest.Status = res.Status
	if res.Handle != "" {
		dest.Handle = res.Handle
	}
	if res.PermissionsSummary != "" {
		dest.PermissionsSummary = res.PermissionsSummary
	}
	dest.LastError = res.ErrorMessage
	dest.LastCheckedAt = time.Now().UTC().Format(time.RFC3339)
	_ = h.socialDB.UpsertDestination(*dest)

	logStatus := "ok"
	if res.Status != "connected" {
		logStatus = "error"
	}
	_ = h.socialDB.InsertLog(db.PublishLogEntry{
		Platform:        dest.Platform,
		DestinationID:   dest.ID,
		DestinationName: dest.Name,
		Action:          "account_verify",
		Status:          logStatus,
		ErrorMessage:    res.ErrorMessage,
		Detail:          res.PermissionsSummary,
	})

	httpjson.Write(w, http.StatusOK, map[string]any{
		"ok":          res.Status == "connected",
		"destination": dest,
	})
}

// --- 2. Reusable Destination Groups ---

func (h *Handler) handleListDestinationGroups(w http.ResponseWriter, r *http.Request) {
	groups, err := h.socialDB.ListDestinationGroups()
	if err != nil {
		httpjson.Error(w, http.StatusInternalServerError, err.Error())
		return
	}
	httpjson.Write(w, http.StatusOK, map[string]any{
		"ok":     true,
		"groups": groups,
	})
}

func (h *Handler) handleSaveDestinationGroup(w http.ResponseWriter, r *http.Request) {
	var req db.DestinationGroup
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&req); err != nil {
		httpjson.Error(w, http.StatusBadRequest, "Invalid JSON payload")
		return
	}
	req.Name = strings.TrimSpace(req.Name)
	if req.Name == "" {
		httpjson.Error(w, http.StatusBadRequest, "Group name is required")
		return
	}
	if req.ID == "" {
		req.ID = strings.TrimSpace(r.PathValue("id"))
	}
	if req.ID == "" {
		req.ID = db.NewShortID("grp")
	}
	if err := h.socialDB.UpsertDestinationGroup(req); err != nil {
		httpjson.Error(w, http.StatusInternalServerError, err.Error())
		return
	}
	_ = h.socialDB.InsertLog(db.PublishLogEntry{
		Platform:        "system",
		DestinationID:   req.ID,
		DestinationName: req.Name,
		Action:          "group_save",
		Status:          "ok",
		Detail:          fmt.Sprintf("Saved destination group %q (%d destinations)", req.Name, len(req.DestinationIDs)),
	})
	httpjson.Write(w, http.StatusOK, map[string]any{"ok": true, "group": req})
}

func (h *Handler) handleDeleteDestinationGroup(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(r.PathValue("id"))
	_ = h.socialDB.DeleteDestinationGroup(id)
	_ = h.socialDB.InsertLog(db.PublishLogEntry{
		Platform:      "system",
		DestinationID: id,
		Action:        "group_delete",
		Status:        "ok",
		Detail:        "Deleted destination group " + id,
	})
	httpjson.Write(w, http.StatusOK, map[string]any{"ok": true, "id": id})
}

// --- 3. Multi-Destination Publishing Campaigns ---

func (h *Handler) handleListCampaigns(w http.ResponseWriter, r *http.Request) {
	campaigns, err := h.socialDB.ListCampaigns(80)
	if err != nil {
		httpjson.Error(w, http.StatusInternalServerError, err.Error())
		return
	}
	now := time.Now().UTC()
	for _, c := range campaigns {
		if c.Status == "canceled" || strings.TrimSpace(c.ScheduledAt) == "" {
			continue
		}
		if schedTime, err := time.Parse(time.RFC3339, c.ScheduledAt); err == nil && !schedTime.After(now) {
			for _, j := range c.Jobs {
				if j.Status == "scheduled_remote" && strings.TrimSpace(j.RemotePostID) != "" {
					go h.reconcileRemoteScheduledJobs()
					goto respond
				}
			}
		}
	}
respond:
	httpjson.Write(w, http.StatusOK, map[string]any{
		"ok":        true,
		"campaigns": campaigns,
	})
}

func (h *Handler) handleCreateCampaign(w http.ResponseWriter, r *http.Request) {
	var req struct {
		ProjectSlug       string                         `json:"projectSlug"`
		Title             string                         `json:"title"`
		BaseCaption       string                         `json:"baseCaption"`
		FirstComment      string                         `json:"firstComment"`
		UseThumbnail      *bool                          `json:"useThumbnail"`
		DestinationIDs    []string                       `json:"destinationIds"`
		PlatformOverrides map[string]db.PlatformOverride `json:"platformOverrides"`
		PublishNow        bool                           `json:"publishNow"`
		ScheduledAt       string                         `json:"scheduledAt"` // RFC3339
		RequireApproval   *bool                          `json:"requireApproval"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 2<<20)).Decode(&req); err != nil {
		httpjson.Error(w, http.StatusBadRequest, "Invalid JSON payload")
		return
	}
	req.ProjectSlug = strings.TrimSpace(req.ProjectSlug)
	if req.ProjectSlug == "" {
		httpjson.Error(w, http.StatusBadRequest, "projectSlug is required")
		return
	}
	if _, ok := h.projects.ResolveVideoPath(req.ProjectSlug); !ok {
		httpjson.Error(w, http.StatusNotFound, "Rendered MP4 not found for project: "+req.ProjectSlug)
		return
	}
	if len(req.DestinationIDs) == 0 {
		httpjson.Error(w, http.StatusBadRequest, "Select at least one publishing destination")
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

	autoCfg, _ := h.socialDB.GetAutomationConfig()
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
			httpjson.Error(w, http.StatusBadRequest, "scheduledAt must be a valid RFC3339 timestamp")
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
		req.PlatformOverrides = map[string]db.PlatformOverride{}
	}

	campaignID := db.NewShortID("cmp")
	seen := map[string]bool{}
	jobs := make([]db.CampaignJob, 0, len(req.DestinationIDs))
	for _, did := range req.DestinationIDs {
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
		httpjson.Error(w, http.StatusBadRequest, "No enabled destinations matched the selection")
		return
	}

	campaign := db.PublishCampaign{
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

	if err := h.socialDB.CreateCampaignWithJobs(campaign, jobs); err != nil {
		httpjson.Error(w, http.StatusInternalServerError, err.Error())
		return
	}
	_ = h.socialDB.InsertLog(db.PublishLogEntry{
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
		go h.dispatchCampaign(campaignID, "")
	}

	httpjson.Write(w, http.StatusOK, map[string]any{
		"ok":       true,
		"campaign": campaign,
	})
}

func (h *Handler) handleApproveCampaign(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(r.PathValue("id"))
	if err := h.socialDB.UpdateCampaignStatus(id, "approved", "pending"); err != nil {
		httpjson.Error(w, http.StatusInternalServerError, err.Error())
		return
	}
	// If due immediately, trigger dispatch
	go h.tickScheduledCampaigns()
	httpjson.Write(w, http.StatusOK, map[string]any{"ok": true, "id": id, "approvalStatus": "approved"})
}

func (h *Handler) handleCancelCampaign(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(r.PathValue("id"))
	_ = h.socialDB.UpdateCampaignStatus(id, "canceled", "canceled")
	campaigns, _ := h.socialDB.ListCampaigns(100)
	for _, c := range campaigns {
		if c.ID == id {
			for _, j := range c.Jobs {
				if j.Status == "queued" || j.Status == "failed" {
					j.Status = "canceled"
					_ = h.socialDB.UpdateJob(j)
				}
			}
		}
	}
	httpjson.Write(w, http.StatusOK, map[string]any{"ok": true, "id": id, "status": "canceled"})
}

func (h *Handler) handleRetryCampaignFailed(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(r.PathValue("id"))
	jobID := strings.TrimSpace(r.PathValue("jobId"))

	campaigns, err := h.socialDB.ListCampaigns(100)
	if err != nil {
		httpjson.Error(w, http.StatusInternalServerError, err.Error())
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
				_ = h.socialDB.UpdateJob(j)
				retried++
			}
		}
	}
	if retried > 0 {
		go h.dispatchCampaign(id, jobID)
	}
	httpjson.Write(w, http.StatusOK, map[string]any{"ok": true, "retried": retried})
}

// --- 4. Cambodia Automation & AI Topic Research ---

func (h *Handler) handleGetAutomationConfig(w http.ResponseWriter, r *http.Request) {
	cfg, err := h.socialDB.GetAutomationConfig()
	if err != nil {
		httpjson.Error(w, http.StatusInternalServerError, err.Error())
		return
	}
	runs, _ := h.socialDB.ListAutomationRuns(30)
	httpjson.Write(w, http.StatusOK, map[string]any{
		"ok":          true,
		"config":      cfg,
		"runs":        runs,
		"autoGenLive": h.getAutoGenLiveState(),
	})
}

func (h *Handler) handleSaveAutomationConfig(w http.ResponseWriter, r *http.Request) {
	var req db.AutomationConfig
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&req); err != nil {
		httpjson.Error(w, http.StatusBadRequest, "Invalid JSON payload")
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

	if err := h.socialDB.SaveAutomationConfig(req); err != nil {
		httpjson.Error(w, http.StatusInternalServerError, err.Error())
		return
	}
	_ = h.socialDB.InsertAutomationRun(db.AutomationRun{
		RunType: "config_update",
		Topic:   fmt.Sprintf("Preset: %s (enabled=%v, approval=%v)", req.Preset, req.Enabled, req.RequireApproval),
		Status:  "ok",
	})
	httpjson.Write(w, http.StatusOK, map[string]any{"ok": true, "config": req})
}

func (h *Handler) handleToggleAutomation(enable bool) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		cfg, _ := h.socialDB.GetAutomationConfig()
		cfg.Enabled = enable
		_ = h.socialDB.SaveAutomationConfig(cfg)
		action := "Paused automation"
		if enable {
			action = "Resumed automation"
		}
		_ = h.socialDB.InsertAutomationRun(db.AutomationRun{
			RunType: "automation_toggle",
			Topic:   action,
			Status:  "ok",
		})
		httpjson.Write(w, http.StatusOK, map[string]any{"ok": true, "config": cfg})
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

func (h *Handler) handleCambodiaTopicResearch(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Niche string `json:"niche"`
	}
	_ = json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&req)
	niche := strings.TrimSpace(req.Niche)
	if niche == "" {
		niche = "Tech, AI, Programming, Business & Digital Skills in Phnom Penh, Cambodia"
	}

	started := time.Now().UTC().Format(time.RFC3339)
	topics, sourceModel := h.researchCambodiaTopicsPersistent(r.Context(), niche)

	_ = h.socialDB.InsertAutomationRun(db.AutomationRun{
		RunType:    "research",
		Topic:      niche,
		Status:     "ok",
		StartedAt:  started,
		FinishedAt: time.Now().UTC().Format(time.RFC3339),
	})
	_ = h.socialDB.InsertLog(db.PublishLogEntry{
		Platform: "research",
		Action:   "ai_research",
		Status:   "ok",
		Title:    niche,
		Detail:   fmt.Sprintf("Discovered %d Cambodia topics via %s (saved to studio/studio.db)", len(topics), sourceModel),
	})

	httpjson.Write(w, http.StatusOK, map[string]any{
		"ok":     true,
		"source": sourceModel,
		"ideas":  topics,
	})
}

// --- 5. Dashboard Summary & Cached SQLite Analytics ---

func (h *Handler) handleDashboardSummary(w http.ResponseWriter, r *http.Request) {
	dests, _ := h.socialDB.ListDestinations()
	groups, _ := h.socialDB.ListDestinationGroups()
	campaigns, _ := h.socialDB.ListCampaigns(100)
	autoCfg, _ := h.socialDB.GetAutomationConfig()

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

	httpjson.Write(w, http.StatusOK, map[string]any{
		"ok":                  true,
		"connectedPlatforms":  len(platformSet),
		"totalDestinations":   len(dests),
		"enabledDestinations": enabledDests,
		"destinationGroups":   len(groups),
		"upcomingScheduled":   upcomingCount,
		"publishedJobs":       publishedCount,
		"failedJobs":          failedCount,
		"pendingApproval":     pendingApprovalCount,
		"automationEnabled":   autoCfg.Enabled,
		"automationPreset":    autoCfg.Preset,
		"automationTimezone":  autoCfg.Timezone,
		"autoGenEnabled":      autoCfg.AutoGenEnabled,
		"autoGenLive":         h.getAutoGenLiveState(),
	})
}

func (h *Handler) handleGetAnalytics(w http.ResponseWriter, r *http.Request) {
	platform := strings.TrimSpace(r.URL.Query().Get("platform"))
	snaps, err := h.socialDB.ListAnalyticsSnapshots(platform)
	if err != nil {
		httpjson.Error(w, http.StatusInternalServerError, err.Error())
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
	httpjson.Write(w, http.StatusOK, map[string]any{
		"ok":     true,
		"source": "sqlite",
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

func (h *Handler) handleSyncAnalytics(w http.ResponseWriter, r *http.Request) {
	dests, err := h.socialDB.ListDestinations()
	if err != nil {
		httpjson.Error(w, http.StatusInternalServerError, err.Error())
		return
	}
	syncedTotal := 0
	var warnings []string
	for _, d := range dests {
		if !d.Enabled || !d.HasCredentials {
			continue
		}
		snaps, err := h.FetchDestinationAnalytics(r.Context(), d)
		if err != nil {
			warnings = append(warnings, fmt.Sprintf("%s: %v", d.Name, err))
			continue
		}
		if len(snaps) > 0 {
			_ = h.socialDB.UpsertAnalyticsSnapshots(snaps)
			syncedTotal += len(snaps)
		}
	}
	_ = h.socialDB.InsertAutomationRun(db.AutomationRun{
		RunType: "analytics_sync",
		Topic:   fmt.Sprintf("Synced %d posts across connected accounts", syncedTotal),
		Status:  "ok",
	})
	_ = h.socialDB.InsertLog(db.PublishLogEntry{
		Platform:     "multi",
		Action:       "analytics_sync",
		Status:       "ok",
		ErrorMessage: strings.Join(warnings, "; "),
		Detail:       fmt.Sprintf("Synced %d post analytics snapshot(s) into studio/studio.db", syncedTotal),
	})
	snaps, _ := h.socialDB.ListAnalyticsSnapshots("")
	httpjson.Write(w, http.StatusOK, map[string]any{
		"ok":          true,
		"syncedCount": syncedTotal,
		"warnings":    warnings,
		"snapshots":   snaps,
	})
}

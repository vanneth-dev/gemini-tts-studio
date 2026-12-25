package hub

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"gemini-tts-studio/go/internal/db"
	"gemini-tts-studio/go/internal/httpjson"
	"io"
	"net/http"
	"strings"
	"time"
)

func (h *Handler) handleListResearchTopics(w http.ResponseWriter, r *http.Request) {
	topics, err := h.socialDB.ListResearchTopics(80)
	if err != nil {
		httpjson.Error(w, http.StatusInternalServerError, err.Error())
		return
	}
	httpjson.Write(w, http.StatusOK, map[string]any{
		"ok":     true,
		"topics": topics,
	})
}

func (h *Handler) handleUpdateResearchTopicStatus(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(r.PathValue("id"))
	var req struct {
		Status string `json:"status"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&req); err != nil {
		httpjson.Error(w, http.StatusBadRequest, "Invalid JSON payload")
		return
	}
	switch req.Status {
	case "new", "saved", "used", "dismissed":
	default:
		httpjson.Error(w, http.StatusBadRequest, "status must be one of: new, saved, used, dismissed")
		return
	}
	if err := h.socialDB.UpdateResearchTopicStatus(id, req.Status); err != nil {
		httpjson.Error(w, http.StatusInternalServerError, err.Error())
		return
	}
	httpjson.Write(w, http.StatusOK, map[string]any{"ok": true, "id": id, "status": req.Status})
}

// handleEmergencyStopAutomation immediately halts background workers, disables auto-gen,
// cancels any running local auto-gen video job, and records an audit entry without
// corrupting in-flight remote API calls.
func (h *Handler) handleEmergencyStopAutomation(w http.ResponseWriter, r *http.Request) {
	cfg, _ := h.socialDB.GetAutomationConfig()
	cfg.Enabled = false
	cfg.AutoGenEnabled = false
	cfg.RequireApproval = true
	if err := h.socialDB.SaveAutomationConfig(cfg); err != nil {
		httpjson.Error(w, http.StatusInternalServerError, err.Error())
		return
	}

	canceledJobID := ""
	live := h.getAutoGenLiveState()
	if live.Running && live.JobID != "" {
		if h.video.Jobs().CancelJob(live.JobID) {
			canceledJobID = live.JobID
		}
		h.setAutoGenLiveState(func(st *AutoGenLiveState) {
			st.Running = false
			st.Step = "error"
			st.LastError = "Stopped via Emergency Stop"
		})
	}

	detail := "Emergency stop activated: background worker paused, auto-video disabled, manual approval enforced."
	if canceledJobID != "" {
		detail += fmt.Sprintf(" Canceled active video job %s.", canceledJobID)
	}

	_ = h.socialDB.InsertAutomationRun(db.AutomationRun{
		RunType: "emergency_stop",
		Topic:   detail,
		Status:  "ok",
	})
	_ = h.socialDB.InsertLog(db.PublishLogEntry{
		Platform: "system",
		Action:   "emergency_stop",
		Status:   "ok",
		Detail:   detail,
	})

	httpjson.Write(w, http.StatusOK, map[string]any{
		"ok":            true,
		"config":        cfg,
		"canceledJobId": canceledJobID,
		"detail":        detail,
	})
}

// researchCambodiaTopicsPersistent runs Gemini research (trying gemini-3.5-flash-lite with Google Search
// grounding first, then JSON fallback, then gemini-2.5-flash, then curated Cambodia fallback),
// flags duplicates against existing SQLite topics, and persists every discovered topic.
func (h *Handler) researchCambodiaTopicsPersistent(ctx context.Context, niche string) ([]db.SavedResearchTopic, string) {
	existing, _ := h.socialDB.ListResearchTopics(100)
	seenTitles := map[string]bool{}
	for _, t := range existing {
		seenTitles[strings.ToLower(strings.TrimSpace(t.TitleKhmer))] = true
	}

	var rawTopics []db.SavedResearchTopic
	sourceModel := "curated_cambodia_fallback"

	if len(h.cfg.APIKeys) > 0 {
		// Try Gemini 3.5 Flash-Lite (current replacement for deprecated gemini-2.5-flash) with Google Search grounding,
		// then plain JSON mode, then gemini-2.5-flash as a compatibility fallback.
		attempts := []struct {
			model     string
			useSearch bool
		}{
			{"gemini-3.5-flash-lite", true},
			{"gemini-3.5-flash-lite", false},
			{"gemini-2.5-flash", false},
		}
		for _, att := range attempts {
			topics, ok := h.callGeminiCambodiaResearch(ctx, att.model, att.useSearch, niche)
			if ok && len(topics) > 0 {
				rawTopics = topics
				if att.useSearch {
					sourceModel = att.model + "+google_search"
				} else {
					sourceModel = att.model
				}
				break
			}
		}
	}

	if len(rawTopics) == 0 {
		rawTopics = []db.SavedResearchTopic{
			{
				TitleKhmer:      "ឧបករណ៍ AI ឥតគិតថ្លៃ ៣ សម្រាប់សិស្ស និងអ្នកធ្វើការនៅភ្នំពេញ",
				Category:        "AI & Productivity",
				HookKhmer:       "កុំចំណាយលុយទិញ AI ប្រចាំខែ បើបងប្អូនមិនទាន់សាក ៣ នេះ!",
				Summary:         "Practical comparison of free-tier AI study and workflow tools accessible in Cambodia.",
				RecommendedSlot: "19:30 ICT",
				SuggestedStyle:  "coding-tutorial",
				WhyCambodia:     "High save & share rate among Phnom Penh university students and office workers.",
				RelevanceScore:  92,
				SourceURLs:      []string{},
			},
			{
				TitleKhmer:      "កំហុស Git ១ ជួរ ដែលធ្វើឱ្យកូដក្រុមទាំងមូលដាច់ថ្ងៃសុក្រ",
				Category:        "Dev Comedy",
				HookKhmer:       "អ្នកណាខ្លះធ្លាប់ git push --force ហើយអង្គុយញ័រដៃ?",
				Summary:         "Short comedy story about force-pushing on Friday and how to recover safely with git reflog.",
				RecommendedSlot: "20:30 ICT",
				SuggestedStyle:  "stickman",
				WhyCambodia:     "Relatable Cambodian developer humor drives strong comments and shares on Facebook Reels.",
				RelevanceScore:  89,
				SourceURLs:      []string{},
			},
			{
				TitleKhmer:      "របៀបការពារគណនី Facebook & Telegram កុំឱ្យគេ Hack តាម Link ក្លែងក្លាយ",
				Category:        "Cybersecurity",
				HookKhmer:       "Link ១ នេះកំពុងដើរបោកអ្នកប្រើ Telegram នៅខ្មែរច្រើនណាស់!",
				Summary:         "Actionable 3-step checklist to spot phishing links and enable 2FA on Telegram & Facebook.",
				RecommendedSlot: "12:00 ICT",
				SuggestedStyle:  "2d-story",
				WhyCambodia:     "Digital safety is one of the highest-shared practical topics in Cambodia.",
				RelevanceScore:  94,
				SourceURLs:      []string{},
			},
		}
	}

	now := time.Now().UTC().Format(time.RFC3339)
	for i := range rawTopics {
		rawTopics[i].ID = db.NewShortID("top")
		rawTopics[i].Niche = niche
		rawTopics[i].SourceModel = sourceModel
		rawTopics[i].ResearchedAt = now
		rawTopics[i].Status = "new"
		if rawTopics[i].RelevanceScore <= 0 || rawTopics[i].RelevanceScore > 100 {
			rawTopics[i].RelevanceScore = 85
		}
		if rawTopics[i].SourceURLs == nil {
			rawTopics[i].SourceURLs = []string{}
		}
		norm := strings.ToLower(strings.TrimSpace(rawTopics[i].TitleKhmer))
		rawTopics[i].IsDuplicate = seenTitles[norm]
		seenTitles[norm] = true
	}

	_ = h.socialDB.InsertResearchTopics(rawTopics)
	return rawTopics, sourceModel
}

func (h *Handler) callGeminiCambodiaResearch(ctx context.Context, model string, useSearch bool, niche string) ([]db.SavedResearchTopic, bool) {
	prompt := fmt.Sprintf(`You are an autonomous Cambodian content strategist for Phnom Penh Khmer Reels/Shorts/TikTok.
Research 5 high-CTR, current, practical short-video topic ideas for Cambodia right now in this niche: %s.
Return ONLY a valid JSON array (no markdown fences) of 5 objects with these exact keys:
titleKhmer, category, hookKhmer, summary (1 concise English or Khmer summary sentence), recommendedSlot (Phnom Penh ICT time like "19:30 ICT" or "12:00 ICT"), suggestedStyle (one of: coding-tutorial, stickman, 2d-story, pixar-3d, camera), whyCambodia (1 concise sentence), relevanceScore (integer 1-100).
Use 100%% natural modern Phnom Penh spoken Khmer (ភាសានិយាយ) for titleKhmer and hookKhmer.`, niche)

	payload := map[string]any{
		"contents": []map[string]any{
			{"parts": []map[string]any{{"text": prompt}}},
		},
	}
	if useSearch {
		payload["tools"] = []map[string]any{{"google_search": map[string]any{}}}
	} else {
		payload["generationConfig"] = map[string]any{
			"responseMimeType": "application/json",
		}
	}

	body, _ := json.Marshal(payload)
	endpoint := fmt.Sprintf("%s/%s:generateContent?key=%s", h.cfg.GeminiBaseURL, model, h.cfg.APIKeys[0])
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(body))
	if err != nil {
		return nil, false
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := h.httpClient.Do(req)
	if err != nil {
		return nil, false
	}
	raw, _ := io.ReadAll(io.LimitReader(resp.Body, 2<<20))
	_ = resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, false
	}

	var gResp struct {
		Candidates []struct {
			Content struct {
				Parts []struct {
					Text string `json:"text"`
				} `json:"parts"`
			} `json:"content"`
			GroundingMetadata struct {
				GroundingChunks []struct {
					Web struct {
						URI string `json:"uri"`
					} `json:"web"`
				} `json:"groundingChunks"`
			} `json:"groundingMetadata"`
		} `json:"candidates"`
	}
	if json.Unmarshal(raw, &gResp) != nil || len(gResp.Candidates) == 0 || len(gResp.Candidates[0].Content.Parts) == 0 {
		return nil, false
	}

	txt := strings.TrimSpace(gResp.Candidates[0].Content.Parts[0].Text)
	// Strip markdown fences if search grounding returned ```json ... ```
	txt = strings.TrimPrefix(txt, "```json")
	txt = strings.TrimPrefix(txt, "```")
	txt = strings.TrimSuffix(txt, "```")
	txt = strings.TrimSpace(txt)
	if start := strings.Index(txt, "["); start >= 0 {
		if end := strings.LastIndex(txt, "]"); end > start {
			txt = txt[start : end+1]
		}
	}

	var parsed []db.SavedResearchTopic
	if json.Unmarshal([]byte(txt), &parsed) != nil || len(parsed) == 0 {
		return nil, false
	}

	// Attach real grounded source URLs from Gemini Search Grounding (if returned)
	var groundedURLs []string
	seenURL := map[string]bool{}
	for _, chunk := range gResp.Candidates[0].GroundingMetadata.GroundingChunks {
		u := strings.TrimSpace(chunk.Web.URI)
		if u != "" && !seenURL[u] {
			seenURL[u] = true
			groundedURLs = append(groundedURLs, u)
		}
	}
	if len(groundedURLs) > 0 {
		for i := range parsed {
			if len(parsed[i].SourceURLs) == 0 {
				parsed[i].SourceURLs = groundedURLs
			}
		}
	}
	return parsed, true
}

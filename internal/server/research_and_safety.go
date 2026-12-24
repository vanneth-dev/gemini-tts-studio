package server

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"strings"
	"time"
)

// SavedResearchTopic is a persisted Cambodia AI research topic stored in studio/studio.db.
type SavedResearchTopic struct {
	ID              string   `json:"id"`
	Niche           string   `json:"niche"`
	TitleKhmer      string   `json:"titleKhmer"`
	Category        string   `json:"category"`
	HookKhmer       string   `json:"hookKhmer"`
	Summary         string   `json:"summary"`
	RecommendedSlot string   `json:"recommendedSlot"`
	SuggestedStyle  string   `json:"suggestedStyle"`
	WhyCambodia     string   `json:"whyCambodia"`
	SourceURLs      []string `json:"sourceUrls"`
	RelevanceScore  int      `json:"relevanceScore"`
	IsDuplicate     bool     `json:"isDuplicate"`
	Status          string   `json:"status"` // new | saved | used | dismissed
	SourceModel     string   `json:"sourceModel"`
	ResearchedAt    string   `json:"researchedAt"`
}

// InitResearchSchema creates the persistent research_topics table in studio/studio.db.
func (db *SocialDB) InitResearchSchema() {
	if db == nil || !db.ready {
		return
	}
	db.mu.Lock()
	defer db.mu.Unlock()

	schema := `
CREATE TABLE IF NOT EXISTS research_topics (
	id TEXT PRIMARY KEY,
	niche TEXT NOT NULL DEFAULT '',
	title_khmer TEXT NOT NULL,
	category TEXT NOT NULL DEFAULT '',
	hook_khmer TEXT NOT NULL DEFAULT '',
	summary TEXT NOT NULL DEFAULT '',
	recommended_slot TEXT NOT NULL DEFAULT '19:30 ICT',
	suggested_style TEXT NOT NULL DEFAULT 'coding-tutorial',
	why_cambodia TEXT NOT NULL DEFAULT '',
	source_urls_json TEXT NOT NULL DEFAULT '[]',
	relevance_score INTEGER NOT NULL DEFAULT 80,
	is_duplicate INTEGER NOT NULL DEFAULT 0,
	status TEXT NOT NULL DEFAULT 'new',
	source_model TEXT NOT NULL DEFAULT '',
	researched_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_research_topics_time ON research_topics (researched_at DESC);
`
	if err := db.execSQL(schema); err != nil {
		log.Printf("WARN: failed to init research_topics table: %v", err)
	}
}

func (db *SocialDB) InsertResearchTopics(topics []SavedResearchTopic) error {
	if db == nil || !db.ready || len(topics) == 0 {
		return nil
	}
	db.mu.Lock()
	defer db.mu.Unlock()

	now := time.Now().UTC().Format(time.RFC3339)
	var b strings.Builder
	b.WriteString("BEGIN IMMEDIATE;\n")
	for _, t := range topics {
		if t.ID == "" {
			t.ID = newShortID("top")
		}
		if t.ResearchedAt == "" {
			t.ResearchedAt = now
		}
		if t.Status == "" {
			t.Status = "new"
		}
		if t.RelevanceScore <= 0 {
			t.RelevanceScore = 80
		}
		urlsJSON, _ := json.Marshal(t.SourceURLs)
		if len(urlsJSON) == 0 || string(urlsJSON) == "null" {
			urlsJSON = []byte("[]")
		}
		dupInt := 0
		if t.IsDuplicate {
			dupInt = 1
		}
		b.WriteString(fmt.Sprintf(`
INSERT OR REPLACE INTO research_topics
(id, niche, title_khmer, category, hook_khmer, summary, recommended_slot, suggested_style, why_cambodia, source_urls_json, relevance_score, is_duplicate, status, source_model, researched_at)
VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %d, %d, %s, %s, %s);
`,
			sqlQuote(t.ID), sqlQuote(t.Niche), sqlQuote(t.TitleKhmer), sqlQuote(t.Category),
			sqlQuote(t.HookKhmer), sqlQuote(t.Summary), sqlQuote(t.RecommendedSlot),
			sqlQuote(t.SuggestedStyle), sqlQuote(t.WhyCambodia), sqlQuote(string(urlsJSON)),
			t.RelevanceScore, dupInt, sqlQuote(t.Status), sqlQuote(t.SourceModel), sqlQuote(t.ResearchedAt),
		))
	}
	b.WriteString("COMMIT;\n")
	return db.execSQL(b.String())
}

func (db *SocialDB) ListResearchTopics(limit int) ([]SavedResearchTopic, error) {
	if db == nil || !db.ready {
		return []SavedResearchTopic{}, nil
	}
	if limit <= 0 || limit > 200 {
		limit = 60
	}
	db.mu.Lock()
	defer db.mu.Unlock()

	raw, err := db.queryJSON(fmt.Sprintf(`
		SELECT id, niche, title_khmer AS titleKhmer, category, hook_khmer AS hookKhmer,
		       summary, recommended_slot AS recommendedSlot, suggested_style AS suggestedStyle,
		       why_cambodia AS whyCambodia, source_urls_json AS sourceUrlsJson,
		       relevance_score AS relevanceScore, is_duplicate AS isDuplicateInt,
		       status, source_model AS sourceModel, researched_at AS researchedAt
		FROM research_topics
		ORDER BY researched_at DESC
		LIMIT %d;
	`, limit))
	if err != nil {
		return nil, err
	}
	var rows []struct {
		ID              string `json:"id"`
		Niche           string `json:"niche"`
		TitleKhmer      string `json:"titleKhmer"`
		Category        string `json:"category"`
		HookKhmer       string `json:"hookKhmer"`
		Summary         string `json:"summary"`
		RecommendedSlot string `json:"recommendedSlot"`
		SuggestedStyle  string `json:"suggestedStyle"`
		WhyCambodia     string `json:"whyCambodia"`
		SourceURLsJSON  string `json:"sourceUrlsJson"`
		RelevanceScore  int    `json:"relevanceScore"`
		IsDuplicateInt  int    `json:"isDuplicateInt"`
		Status          string `json:"status"`
		SourceModel     string `json:"sourceModel"`
		ResearchedAt    string `json:"researchedAt"`
	}
	if err := json.Unmarshal(raw, &rows); err != nil {
		return nil, err
	}
	out := make([]SavedResearchTopic, 0, len(rows))
	for _, r := range rows {
		var urls []string
		_ = json.Unmarshal([]byte(r.SourceURLsJSON), &urls)
		if urls == nil {
			urls = []string{}
		}
		out = append(out, SavedResearchTopic{
			ID:              r.ID,
			Niche:           r.Niche,
			TitleKhmer:      r.TitleKhmer,
			Category:        r.Category,
			HookKhmer:       r.HookKhmer,
			Summary:         r.Summary,
			RecommendedSlot: r.RecommendedSlot,
			SuggestedStyle:  r.SuggestedStyle,
			WhyCambodia:     r.WhyCambodia,
			SourceURLs:      urls,
			RelevanceScore:  r.RelevanceScore,
			IsDuplicate:     r.IsDuplicateInt != 0,
			Status:          r.Status,
			SourceModel:     r.SourceModel,
			ResearchedAt:    r.ResearchedAt,
		})
	}
	return out, nil
}

func (db *SocialDB) UpdateResearchTopicStatus(id, status string) error {
	if db == nil || !db.ready {
		return fmt.Errorf("database unavailable")
	}
	db.mu.Lock()
	defer db.mu.Unlock()
	return db.execSQL(fmt.Sprintf("UPDATE research_topics SET status = %s WHERE id = %s;", sqlQuote(status), sqlQuote(id)))
}

// --- HTTP Handlers: Research Topics & Emergency Stop ---

func (s *Server) handleListResearchTopics(w http.ResponseWriter, r *http.Request) {
	topics, err := s.socialDB.ListResearchTopics(80)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":     true,
		"topics": topics,
	})
}

func (s *Server) handleUpdateResearchTopicStatus(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(r.PathValue("id"))
	var req struct {
		Status string `json:"status"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "Invalid JSON payload")
		return
	}
	switch req.Status {
	case "new", "saved", "used", "dismissed":
	default:
		writeError(w, http.StatusBadRequest, "status must be one of: new, saved, used, dismissed")
		return
	}
	if err := s.socialDB.UpdateResearchTopicStatus(id, req.Status); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "id": id, "status": req.Status})
}

// handleEmergencyStopAutomation immediately halts background workers, disables auto-gen,
// cancels any running local auto-gen video job, and records an audit entry without
// corrupting in-flight remote API calls.
func (s *Server) handleEmergencyStopAutomation(w http.ResponseWriter, r *http.Request) {
	cfg, _ := s.socialDB.GetAutomationConfig()
	cfg.Enabled = false
	cfg.AutoGenEnabled = false
	cfg.RequireApproval = true
	if err := s.socialDB.SaveAutomationConfig(cfg); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}

	canceledJobID := ""
	live := s.getAutoGenLiveState()
	if live.Running && live.JobID != "" {
		if s.videoJobs.cancelJob(live.JobID) {
			canceledJobID = live.JobID
		}
		s.setAutoGenLiveState(func(st *AutoGenLiveState) {
			st.Running = false
			st.Step = "error"
			st.LastError = "Stopped via Emergency Stop"
		})
	}

	detail := "Emergency stop activated: background worker paused, auto-video disabled, manual approval enforced."
	if canceledJobID != "" {
		detail += fmt.Sprintf(" Canceled active video job %s.", canceledJobID)
	}

	_ = s.socialDB.InsertAutomationRun(AutomationRun{
		RunType: "emergency_stop",
		Topic:   detail,
		Status:  "ok",
	})
	_ = s.socialDB.InsertLog(PublishLogEntry{
		Platform: "system",
		Action:   "emergency_stop",
		Status:   "ok",
		Detail:   detail,
	})

	writeJSON(w, http.StatusOK, map[string]any{
		"ok":            true,
		"config":        cfg,
		"canceledJobId": canceledJobID,
		"detail":        detail,
	})
}

// researchCambodiaTopicsPersistent runs Gemini research (trying gemini-3.5-flash-lite with Google Search
// grounding first, then JSON fallback, then gemini-2.5-flash, then curated Cambodia fallback),
// flags duplicates against existing SQLite topics, and persists every discovered topic.
func (s *Server) researchCambodiaTopicsPersistent(ctx context.Context, niche string) ([]SavedResearchTopic, string) {
	existing, _ := s.socialDB.ListResearchTopics(100)
	seenTitles := map[string]bool{}
	for _, t := range existing {
		seenTitles[strings.ToLower(strings.TrimSpace(t.TitleKhmer))] = true
	}

	var rawTopics []SavedResearchTopic
	sourceModel := "curated_cambodia_fallback"

	if len(s.cfg.APIKeys) > 0 {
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
			topics, ok := s.callGeminiCambodiaResearch(ctx, att.model, att.useSearch, niche)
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
		rawTopics = []SavedResearchTopic{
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
		rawTopics[i].ID = newShortID("top")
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

	_ = s.socialDB.InsertResearchTopics(rawTopics)
	return rawTopics, sourceModel
}

func (s *Server) callGeminiCambodiaResearch(ctx context.Context, model string, useSearch bool, niche string) ([]SavedResearchTopic, bool) {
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
	endpoint := fmt.Sprintf("%s/%s:generateContent?key=%s", s.cfg.GeminiBaseURL, model, s.cfg.APIKeys[0])
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(body))
	if err != nil {
		return nil, false
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := s.httpClient.Do(req)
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

	var parsed []SavedResearchTopic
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

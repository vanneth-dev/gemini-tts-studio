package server

import (
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"sort"
	"strconv"
	"strings"
	"time"
)

type ActivityLogEntry struct {
	ID         int64  `json:"id"`
	Actor      string `json:"actor"`     // user | ai_agent | system
	EventType  string `json:"eventType"` // page_view | ui_action | api_call
	Feature    string `json:"feature"`
	Action     string `json:"action"`
	Path       string `json:"path"`
	Method     string `json:"method"`
	StatusCode int    `json:"statusCode"`
	DurationMs int64  `json:"durationMs"`
	MetaJSON   string `json:"metaJson"`
	CreatedAt  string `json:"createdAt"`
}

type FeatureUsageStat struct {
	Feature        string `json:"feature"`
	Label          string `json:"label"`
	Route          string `json:"route"`
	Category       string `json:"category"` // core | tool
	TotalEvents    int    `json:"totalEvents"`
	PageViews      int    `json:"pageViews"`
	APICalls       int    `json:"apiCalls"`
	UIActions      int    `json:"uiActions"`
	UserEvents     int    `json:"userEvents"`
	AgentEvents    int    `json:"agentEvents"`
	ErrorCount     int    `json:"errorCount"`
	LastUsedAt     string `json:"lastUsedAt"`
	Recommendation string `json:"recommendation"` // improve_high_usage | fix_errors | keep | low_usage | unused_delete_candidate
	Reason         string `json:"reason"`
}

type studioFeatureMeta struct {
	ID       string
	Label    string
	Route    string
	Category string
}

var knownStudioFeatures = []studioFeatureMeta{
	{ID: "overview", Label: "MMO Hub (Overview & Bulk Schedule)", Route: "/", Category: "core"},
	{ID: "video", Label: "Create Video (AI Studio)", Route: "/video", Category: "core"},
	{ID: "publish", Label: "Publish & Queue", Route: "/publish", Category: "core"},
	{ID: "calendar", Label: "Publishing Calendar", Route: "/calendar", Category: "core"},
	{ID: "automation", Label: "Autopilot 24/7", Route: "/automation", Category: "core"},
	{ID: "research", Label: "AI Research", Route: "/research", Category: "tool"},
	{ID: "accounts", Label: "Channels & Accounts", Route: "/accounts", Category: "tool"},
	{ID: "projects", Label: "Library (MP4 Projects)", Route: "/projects", Category: "tool"},
	{ID: "voice", Label: "Voice TTS (Khmer)", Route: "/voice", Category: "tool"},
	{ID: "analytics", Label: "Analytics", Route: "/analytics", Category: "tool"},
	{ID: "memory", Label: "Memory Rules", Route: "/memory", Category: "tool"},
	{ID: "logs", Label: "Logs & Activity", Route: "/logs", Category: "tool"},
}

func (db *SocialDB) InitActivitySchema() {
	if db == nil || !db.ready {
		return
	}
	schema := `
CREATE TABLE IF NOT EXISTS activity_logs (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	actor TEXT NOT NULL DEFAULT 'user',
	event_type TEXT NOT NULL,
	feature TEXT NOT NULL,
	action TEXT NOT NULL,
	path TEXT NOT NULL DEFAULT '',
	method TEXT NOT NULL DEFAULT '',
	status_code INTEGER NOT NULL DEFAULT 200,
	duration_ms INTEGER NOT NULL DEFAULT 0,
	meta_json TEXT NOT NULL DEFAULT '{}',
	created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_activity_logs_created
	ON activity_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_activity_logs_feature_created
	ON activity_logs (feature, created_at DESC);
`
	if err := db.execSQL(schema); err != nil {
		log.Printf("WARN: failed to initialize activity_logs schema: %v", err)
	}
}

func (db *SocialDB) InsertActivity(entry ActivityLogEntry) error {
	if db == nil || !db.ready {
		return nil
	}
	db.mu.Lock()
	defer db.mu.Unlock()

	if strings.TrimSpace(entry.Actor) == "" {
		entry.Actor = "user"
	}
	if strings.TrimSpace(entry.EventType) == "" {
		entry.EventType = "ui_action"
	}
	if strings.TrimSpace(entry.Feature) == "" {
		entry.Feature = "other"
	}
	if strings.TrimSpace(entry.MetaJSON) == "" {
		entry.MetaJSON = "{}"
	}
	if strings.TrimSpace(entry.CreatedAt) == "" {
		entry.CreatedAt = time.Now().UTC().Format(time.RFC3339)
	}

	q := fmt.Sprintf(
		`INSERT INTO activity_logs
		(actor, event_type, feature, action, path, method, status_code, duration_ms, meta_json, created_at)
		VALUES (%s, %s, %s, %s, %s, %s, %d, %d, %s, %s);`,
		sqlQuote(entry.Actor),
		sqlQuote(entry.EventType),
		sqlQuote(entry.Feature),
		sqlQuote(entry.Action),
		sqlQuote(entry.Path),
		sqlQuote(entry.Method),
		entry.StatusCode,
		entry.DurationMs,
		sqlQuote(entry.MetaJSON),
		sqlQuote(entry.CreatedAt),
	)
	return db.execSQL(q)
}

func (db *SocialDB) ListActivityLogs(days int, feature, actor, eventType, query string, limit int) ([]ActivityLogEntry, error) {
	if db == nil || !db.ready {
		return []ActivityLogEntry{}, nil
	}
	db.mu.Lock()
	defer db.mu.Unlock()

	if limit <= 0 || limit > 500 {
		limit = 200
	}
	var clauses []string
	if days > 0 {
		since := time.Now().UTC().AddDate(0, 0, -days).Format(time.RFC3339)
		clauses = append(clauses, fmt.Sprintf("created_at >= %s", sqlQuote(since)))
	}
	if f := strings.TrimSpace(feature); f != "" && f != "all" {
		clauses = append(clauses, fmt.Sprintf("feature = %s", sqlQuote(f)))
	}
	if a := strings.TrimSpace(actor); a != "" && a != "all" {
		clauses = append(clauses, fmt.Sprintf("actor = %s", sqlQuote(a)))
	}
	if et := strings.TrimSpace(eventType); et != "" && et != "all" {
		clauses = append(clauses, fmt.Sprintf("event_type = %s", sqlQuote(et)))
	}
	if qStr := strings.TrimSpace(query); qStr != "" {
		like := sqlQuote("%" + qStr + "%")
		clauses = append(clauses, fmt.Sprintf(
			"(feature LIKE %s OR action LIKE %s OR path LIKE %s OR meta_json LIKE %s)",
			like, like, like, like,
		))
	}
	where := ""
	if len(clauses) > 0 {
		where = "WHERE " + strings.Join(clauses, " AND ")
	}

	q := fmt.Sprintf(
		`SELECT id, actor, event_type AS eventType, feature, action, path, method,
		        status_code AS statusCode, duration_ms AS durationMs, meta_json AS metaJson,
		        created_at AS createdAt
		 FROM activity_logs
		 %s
		 ORDER BY id DESC
		 LIMIT %d;`,
		where,
		limit,
	)
	raw, err := db.queryJSON(q)
	if err != nil {
		return nil, err
	}
	var out []ActivityLogEntry
	if err := json.Unmarshal(raw, &out); err != nil {
		return nil, err
	}
	return out, nil
}

func (db *SocialDB) SummarizeActivity(days int) ([]FeatureUsageStat, int, error) {
	if db == nil || !db.ready {
		return []FeatureUsageStat{}, 0, nil
	}
	db.mu.Lock()
	defer db.mu.Unlock()

	where := ""
	if days > 0 {
		since := time.Now().UTC().AddDate(0, 0, -days).Format(time.RFC3339)
		where = fmt.Sprintf("WHERE created_at >= %s", sqlQuote(since))
	}

	q := fmt.Sprintf(
		`SELECT feature,
		        COUNT(*) AS totalEvents,
		        SUM(CASE WHEN event_type = 'page_view' THEN 1 ELSE 0 END) AS pageViews,
		        SUM(CASE WHEN event_type = 'api_call' THEN 1 ELSE 0 END) AS apiCalls,
		        SUM(CASE WHEN event_type = 'ui_action' THEN 1 ELSE 0 END) AS uiActions,
		        SUM(CASE WHEN actor = 'user' THEN 1 ELSE 0 END) AS userEvents,
		        SUM(CASE WHEN actor = 'ai_agent' THEN 1 ELSE 0 END) AS agentEvents,
		        SUM(CASE WHEN status_code >= 400 THEN 1 ELSE 0 END) AS errorCount,
		        MAX(created_at) AS lastUsedAt
		 FROM activity_logs
		 %s
		 GROUP BY feature;`,
		where,
	)
	raw, err := db.queryJSON(q)
	if err != nil {
		return nil, 0, err
	}

	type aggRow struct {
		Feature     string `json:"feature"`
		TotalEvents int    `json:"totalEvents"`
		PageViews   int    `json:"pageViews"`
		APICalls    int    `json:"apiCalls"`
		UIActions   int    `json:"uiActions"`
		UserEvents  int    `json:"userEvents"`
		AgentEvents int    `json:"agentEvents"`
		ErrorCount  int    `json:"errorCount"`
		LastUsedAt  string `json:"lastUsedAt"`
	}
	var rows []aggRow
	if err := json.Unmarshal(raw, &rows); err != nil {
		return nil, 0, err
	}

	byFeature := make(map[string]aggRow, len(rows))
	totalEvents := 0
	for _, r := range rows {
		byFeature[r.Feature] = r
		totalEvents += r.TotalEvents
	}

	stats := make([]FeatureUsageStat, 0, len(knownStudioFeatures))
	seen := make(map[string]bool, len(knownStudioFeatures))
	for _, meta := range knownStudioFeatures {
		seen[meta.ID] = true
		r := byFeature[meta.ID]
		rec, reason := classifyFeatureUsage(meta, r.TotalEvents, r.ErrorCount, totalEvents)
		stats = append(stats, FeatureUsageStat{
			Feature:        meta.ID,
			Label:          meta.Label,
			Route:          meta.Route,
			Category:       meta.Category,
			TotalEvents:    r.TotalEvents,
			PageViews:      r.PageViews,
			APICalls:       r.APICalls,
			UIActions:      r.UIActions,
			UserEvents:     r.UserEvents,
			AgentEvents:    r.AgentEvents,
			ErrorCount:     r.ErrorCount,
			LastUsedAt:     r.LastUsedAt,
			Recommendation: rec,
			Reason:         reason,
		})
	}

	// Include any extra tracked feature buckets (e.g. "other") if present
	for feat, r := range byFeature {
		if seen[feat] {
			continue
		}
		meta := studioFeatureMeta{ID: feat, Label: strings.Title(feat), Route: "", Category: "tool"}
		rec, reason := classifyFeatureUsage(meta, r.TotalEvents, r.ErrorCount, totalEvents)
		stats = append(stats, FeatureUsageStat{
			Feature:        feat,
			Label:          meta.Label,
			Route:          "",
			Category:       "tool",
			TotalEvents:    r.TotalEvents,
			PageViews:      r.PageViews,
			APICalls:       r.APICalls,
			UIActions:      r.UIActions,
			UserEvents:     r.UserEvents,
			AgentEvents:    r.AgentEvents,
			ErrorCount:     r.ErrorCount,
			LastUsedAt:     r.LastUsedAt,
			Recommendation: rec,
			Reason:         reason,
		})
	}

	sort.Slice(stats, func(i, j int) bool {
		if stats[i].TotalEvents != stats[j].TotalEvents {
			return stats[i].TotalEvents > stats[j].TotalEvents
		}
		return stats[i].Label < stats[j].Label
	})

	return stats, totalEvents, nil
}

func classifyFeatureUsage(meta studioFeatureMeta, count, errors, total int) (string, string) {
	if count == 0 {
		return "unused_delete_candidate", "0 events recorded in this period — candidate to hide, simplify, or remove."
	}
	if errors > 0 && float64(errors)/float64(count) >= 0.25 {
		return "fix_errors", fmt.Sprintf("%d of %d calls failed (%.0f%% error rate) — fix reliability first.", errors, count, float64(errors)*100/float64(count))
	}
	share := 0.0
	if total > 0 {
		share = float64(count) / float64(total)
	}
	if count >= 15 || (total >= 20 && share >= 0.18) {
		return "improve_high_usage", fmt.Sprintf("High usage (%d events, %.0f%% of activity) — prioritize polish & speed.", count, share*100)
	}
	if count <= 2 && meta.Category == "tool" {
		return "low_usage", fmt.Sprintf("Low usage (%d events) — review if still needed or merge into another page.", count)
	}
	return "keep", fmt.Sprintf("Active feature (%d events) — keep as-is.", count)
}

func (db *SocialDB) ClearActivityLogs() error {
	if db == nil || !db.ready {
		return nil
	}
	db.mu.Lock()
	defer db.mu.Unlock()
	return db.execSQL("DELETE FROM activity_logs;")
}

// --- Middleware & Route-to-Feature Mapping ---

type statusCaptureWriter struct {
	http.ResponseWriter
	status int
}

func (w *statusCaptureWriter) WriteHeader(code int) {
	w.status = code
	w.ResponseWriter.WriteHeader(code)
}

func (s *Server) withActivityLogging(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		path := r.URL.Path
		if !shouldTrackAPIPath(r.Method, path) {
			next.ServeHTTP(w, r)
			return
		}

		start := time.Now()
		cw := &statusCaptureWriter{ResponseWriter: w, status: http.StatusOK}
		next.ServeHTTP(cw, r)
		dur := time.Since(start).Milliseconds()

		actor := detectRequestActor(r)
		feature := mapPathToFeature(path)
		action := r.Method + " " + normalizeAPIPath(path)

		go func() {
			_ = s.socialDB.InsertActivity(ActivityLogEntry{
				Actor:      actor,
				EventType:  "api_call",
				Feature:    feature,
				Action:     action,
				Path:       path,
				Method:     r.Method,
				StatusCode: cw.status,
				DurationMs: dur,
				MetaJSON:   "{}",
			})
		}()
	})
}

func shouldTrackAPIPath(method, path string) bool {
	if !strings.HasPrefix(path, "/api/") {
		return false
	}
	// Skip self-logging, health/config/polling endpoints to keep signal clean
	switch {
	case strings.HasPrefix(path, "/api/activity"):
		return false
	case path == "/api/config" && method == http.MethodGet:
		return false
	case path == "/api/files" && method == http.MethodGet:
		return false
	case strings.HasPrefix(path, "/api/audio/") && method == http.MethodGet:
		return false
	case strings.HasPrefix(path, "/api/video/jobs/") && method == http.MethodGet:
		return false
	case path == "/api/automation/auto-gen/status" && method == http.MethodGet:
		return false
	default:
		return true
	}
}

func detectRequestActor(r *http.Request) string {
	if hdr := strings.ToLower(strings.TrimSpace(r.Header.Get("X-Actor"))); hdr != "" {
		switch hdr {
		case "ai_agent", "agent":
			return "ai_agent"
		case "system":
			return "system"
		default:
			return "user"
		}
	}
	ua := strings.ToLower(r.Header.Get("User-Agent"))
	if ua == "" ||
		strings.Contains(ua, "curl") ||
		strings.Contains(ua, "python") ||
		strings.Contains(ua, "go-http-client") ||
		strings.Contains(ua, "node") ||
		strings.Contains(ua, "codex") ||
		strings.Contains(ua, "claude") ||
		strings.Contains(ua, "gemini") ||
		!strings.Contains(ua, "mozilla/") {
		return "ai_agent"
	}
	return "user"
}

func mapPathToFeature(path string) string {
	p := strings.ToLower(path)
	switch {
	case strings.HasPrefix(p, "/api/mmo/"), strings.HasPrefix(p, "/api/dashboard/"):
		return "overview"
	case strings.HasPrefix(p, "/api/video/"):
		return "video"
	case strings.HasPrefix(p, "/api/campaigns"),
		strings.HasPrefix(p, "/api/facebook/"),
		strings.HasPrefix(p, "/api/youtube/"):
		return "publish"
	case strings.HasPrefix(p, "/api/automation/"):
		return "automation"
	case strings.HasPrefix(p, "/api/research/"):
		return "research"
	case strings.HasPrefix(p, "/api/destinations"), strings.HasPrefix(p, "/api/destination-groups"):
		return "accounts"
	case strings.HasPrefix(p, "/api/projects"):
		return "projects"
	case strings.HasPrefix(p, "/api/generate"), strings.HasPrefix(p, "/api/files"), strings.HasPrefix(p, "/api/skill"):
		return "voice"
	case strings.HasPrefix(p, "/api/analytics"):
		return "analytics"
	case strings.HasPrefix(p, "/api/memory"), strings.HasPrefix(p, "/api/feedback"), strings.HasPrefix(p, "/api/improve"):
		return "memory"
	case strings.HasPrefix(p, "/api/publish/logs"), strings.HasPrefix(p, "/api/audit-logs"):
		return "logs"
	default:
		return "other"
	}
}

func normalizeAPIPath(path string) string {
	parts := strings.Split(strings.Trim(path, "/"), "/")
	if len(parts) <= 3 {
		return path
	}
	// Collapse dynamic IDs (e.g. /api/campaigns/{id}/jobs/{jobId}) so grouping stays readable
	out := make([]string, len(parts))
	for i, seg := range parts {
		if i >= 2 && (len(seg) >= 12 || isMostlyDigits(seg)) {
			out[i] = ":id"
		} else {
			out[i] = seg
		}
	}
	return "/" + strings.Join(out, "/")
}

func isMostlyDigits(s string) bool {
	if s == "" {
		return false
	}
	digits := 0
	for _, r := range s {
		if r >= '0' && r <= '9' {
			digits++
		}
	}
	return digits > 0 && digits*2 >= len(s)
}

func buildAgentMarkdownReport(days int, totalEvents int, stats []FeatureUsageStat) string {
	window := "All Time"
	if days > 0 {
		window = fmt.Sprintf("Last %d Days", days)
	}
	var b strings.Builder
	b.WriteString(fmt.Sprintf("# Khmer Reel Studio — Feature Usage & Pruning Brief (%s)\n", window))
	b.WriteString(fmt.Sprintf("Generated: %s | Total Tracked Events: %d\n\n", time.Now().UTC().Format(time.RFC3339), totalEvents))

	b.WriteString("## Feature Usage Breakdown\n")
	b.WriteString("| Feature | Route | Total | Page Views | API Calls | User | AI Agent | Errors | Decision |\n")
	b.WriteString("|---|---|---:|---:|---:|---:|---:|---:|---|\n")
	for _, st := range stats {
		b.WriteString(fmt.Sprintf("| %s | `%s` | %d | %d | %d | %d | %d | %d | `%s` |\n",
			st.Label, st.Route, st.TotalEvents, st.PageViews, st.APICalls, st.UserEvents, st.AgentEvents, st.ErrorCount, st.Recommendation))
	}

	var unused, improve, fixErr []string
	for _, st := range stats {
		switch st.Recommendation {
		case "unused_delete_candidate", "low_usage":
			unused = append(unused, fmt.Sprintf("- **%s** (`%s`): %s", st.Label, st.Route, st.Reason))
		case "improve_high_usage":
			improve = append(improve, fmt.Sprintf("- **%s** (`%s`): %s", st.Label, st.Route, st.Reason))
		case "fix_errors":
			fixErr = append(fixErr, fmt.Sprintf("- **%s** (`%s`): %s", st.Label, st.Route, st.Reason))
		}
	}

	if len(fixErr) > 0 {
		b.WriteString("\n## Fix Reliability First\n" + strings.Join(fixErr, "\n") + "\n")
	}
	if len(improve) > 0 {
		b.WriteString("\n## High Usage — Invest & Improve\n" + strings.Join(improve, "\n") + "\n")
	}
	if len(unused) > 0 {
		b.WriteString("\n## Low / Zero Usage — Candidates to Delete or Simplify\n" + strings.Join(unused, "\n") + "\n")
	}
	return b.String()
}

// --- HTTP Handlers ---

func (s *Server) handleRecordActivity(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Actor     string         `json:"actor"`
		EventType string         `json:"eventType"`
		Feature   string         `json:"feature"`
		Action    string         `json:"action"`
		Path      string         `json:"path"`
		Meta      map[string]any `json:"meta"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 64<<10)).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "Invalid JSON payload")
		return
	}
	if strings.TrimSpace(req.Action) == "" {
		writeError(w, http.StatusBadRequest, "action is required")
		return
	}
	actor := strings.TrimSpace(req.Actor)
	if actor == "" {
		actor = detectRequestActor(r)
	}
	metaBytes := []byte("{}")
	if len(req.Meta) > 0 {
		if encoded, err := json.Marshal(req.Meta); err == nil {
			metaBytes = encoded
		}
	}
	entry := ActivityLogEntry{
		Actor:      actor,
		EventType:  firstNonEmpty(strings.TrimSpace(req.EventType), "ui_action"),
		Feature:    firstNonEmpty(strings.TrimSpace(req.Feature), "other"),
		Action:     strings.TrimSpace(req.Action),
		Path:       strings.TrimSpace(req.Path),
		Method:     "UI",
		StatusCode: 200,
		MetaJSON:   string(metaBytes),
	}
	if err := s.socialDB.InsertActivity(entry); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

func (s *Server) handleListActivityLogs(w http.ResponseWriter, r *http.Request) {
	days := 30
	if raw := strings.TrimSpace(r.URL.Query().Get("days")); raw != "" {
		if parsed, err := strconv.Atoi(raw); err == nil && parsed >= 0 {
			days = parsed
		}
	}
	limit := 200
	if raw := strings.TrimSpace(r.URL.Query().Get("limit")); raw != "" {
		if parsed, err := strconv.Atoi(raw); err == nil && parsed > 0 {
			limit = parsed
		}
	}
	feature := strings.TrimSpace(r.URL.Query().Get("feature"))
	actor := strings.TrimSpace(r.URL.Query().Get("actor"))
	eventType := strings.TrimSpace(r.URL.Query().Get("eventType"))
	q := strings.TrimSpace(r.URL.Query().Get("q"))

	logs, err := s.socialDB.ListActivityLogs(days, feature, actor, eventType, q, limit)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":     true,
		"dbPath": s.cfg.DBPath,
		"days":   days,
		"count":  len(logs),
		"logs":   logs,
	})
}

func (s *Server) handleActivitySummary(w http.ResponseWriter, r *http.Request) {
	days := 30
	if raw := strings.TrimSpace(r.URL.Query().Get("days")); raw != "" {
		if parsed, err := strconv.Atoi(raw); err == nil && parsed >= 0 {
			days = parsed
		}
	}
	stats, totalEvents, err := s.socialDB.SummarizeActivity(days)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	report := buildAgentMarkdownReport(days, totalEvents, stats)
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":          true,
		"dbPath":      s.cfg.DBPath,
		"days":        days,
		"totalEvents": totalEvents,
		"features":    stats,
		"agentBrief":  report,
	})
}

func (s *Server) handleClearActivityLogs(w http.ResponseWriter, r *http.Request) {
	if err := s.socialDB.ClearActivityLogs(); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

package activity

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"
	"time"

	"gemini-tts-studio/go/internal/config"
	"gemini-tts-studio/go/internal/db"
	"gemini-tts-studio/go/internal/httpjson"
)

type Handler struct {
	cfg      config.AppConfig
	socialDB *db.SocialDB
}

func NewHandler(cfg config.AppConfig, socialDB *db.SocialDB) *Handler {
	return &Handler{cfg: cfg, socialDB: socialDB}
}

func (h *Handler) Register(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/publish/logs", h.handleListPublishLogs)
	mux.HandleFunc("GET /api/audit-logs", h.handleListPublishLogs)
	mux.HandleFunc("POST /api/activity", h.handleRecordActivity)
	mux.HandleFunc("GET /api/activity", h.handleListActivityLogs)
	mux.HandleFunc("GET /api/activity/summary", h.handleActivitySummary)
	mux.HandleFunc("DELETE /api/activity", h.handleClearActivityLogs)
}

func (h *Handler) handleListPublishLogs(w http.ResponseWriter, r *http.Request) {
	platform := strings.TrimSpace(r.URL.Query().Get("platform"))
	query := strings.TrimSpace(r.URL.Query().Get("q"))
	action := strings.TrimSpace(r.URL.Query().Get("action"))
	status := strings.TrimSpace(r.URL.Query().Get("status"))
	limit := 100
	if rawLim := strings.TrimSpace(r.URL.Query().Get("limit")); rawLim != "" {
		if parsed, err := strconv.Atoi(rawLim); err == nil && parsed > 0 {
			limit = parsed
		}
	}
	logs, err := h.socialDB.SearchLogs(query, platform, action, status, limit)
	if err != nil {
		httpjson.Error(w, http.StatusInternalServerError, err.Error())
		return
	}
	httpjson.Write(w, http.StatusOK, map[string]any{
		"ok":     true,
		"dbPath": h.cfg.DBPath,
		"count":  len(logs),
		"logs":   logs,
	})
}

type statusCaptureWriter struct {
	http.ResponseWriter
	status int
}

func (w *statusCaptureWriter) WriteHeader(code int) {
	w.status = code
	w.ResponseWriter.WriteHeader(code)
}

func (h *Handler) WithLogging(next http.Handler) http.Handler {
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
			_ = h.socialDB.InsertActivity(db.ActivityLogEntry{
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

func buildAgentMarkdownReport(days int, totalEvents int, stats []db.FeatureUsageStat) string {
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

func (h *Handler) handleRecordActivity(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Actor     string         `json:"actor"`
		EventType string         `json:"eventType"`
		Feature   string         `json:"feature"`
		Action    string         `json:"action"`
		Path      string         `json:"path"`
		Meta      map[string]any `json:"meta"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 64<<10)).Decode(&req); err != nil {
		httpjson.Error(w, http.StatusBadRequest, "Invalid JSON payload")
		return
	}
	if strings.TrimSpace(req.Action) == "" {
		httpjson.Error(w, http.StatusBadRequest, "action is required")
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
	entry := db.ActivityLogEntry{
		Actor:      actor,
		EventType:  db.FirstNonEmpty(strings.TrimSpace(req.EventType), "ui_action"),
		Feature:    db.FirstNonEmpty(strings.TrimSpace(req.Feature), "other"),
		Action:     strings.TrimSpace(req.Action),
		Path:       strings.TrimSpace(req.Path),
		Method:     "UI",
		StatusCode: 200,
		MetaJSON:   string(metaBytes),
	}
	if err := h.socialDB.InsertActivity(entry); err != nil {
		httpjson.Error(w, http.StatusInternalServerError, err.Error())
		return
	}
	httpjson.Write(w, http.StatusOK, map[string]any{"ok": true})
}

func (h *Handler) handleListActivityLogs(w http.ResponseWriter, r *http.Request) {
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

	logs, err := h.socialDB.ListActivityLogs(days, feature, actor, eventType, q, limit)
	if err != nil {
		httpjson.Error(w, http.StatusInternalServerError, err.Error())
		return
	}
	httpjson.Write(w, http.StatusOK, map[string]any{
		"ok":     true,
		"dbPath": h.cfg.DBPath,
		"days":   days,
		"count":  len(logs),
		"logs":   logs,
	})
}

func (h *Handler) handleActivitySummary(w http.ResponseWriter, r *http.Request) {
	days := 30
	if raw := strings.TrimSpace(r.URL.Query().Get("days")); raw != "" {
		if parsed, err := strconv.Atoi(raw); err == nil && parsed >= 0 {
			days = parsed
		}
	}
	stats, totalEvents, err := h.socialDB.SummarizeActivity(days)
	if err != nil {
		httpjson.Error(w, http.StatusInternalServerError, err.Error())
		return
	}
	report := buildAgentMarkdownReport(days, totalEvents, stats)
	httpjson.Write(w, http.StatusOK, map[string]any{
		"ok":          true,
		"dbPath":      h.cfg.DBPath,
		"days":        days,
		"totalEvents": totalEvents,
		"features":    stats,
		"agentBrief":  report,
	})
}

func (h *Handler) handleClearActivityLogs(w http.ResponseWriter, r *http.Request) {
	if err := h.socialDB.ClearActivityLogs(); err != nil {
		httpjson.Error(w, http.StatusInternalServerError, err.Error())
		return
	}
	httpjson.Write(w, http.StatusOK, map[string]any{"ok": true})
}

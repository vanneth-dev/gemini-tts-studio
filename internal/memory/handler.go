package memory

import (
	"encoding/json"
	"gemini-tts-studio/go/internal/config"
	"gemini-tts-studio/go/internal/httpjson"
	"io"
	"net/http"
	"strings"
)

type Handler struct {
	cfg   config.AppConfig
	store *MemoryStore
}

func NewHandler(cfg config.AppConfig, store *MemoryStore) *Handler {
	return &Handler{cfg: cfg, store: store}
}

func (h *Handler) Register(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/memory", h.handleGetMemory)
	mux.HandleFunc("POST /api/memory/auto-apply", h.handleSetAutoApply)
	mux.HandleFunc("POST /api/memory/rules", h.handleUpsertRule)
	mux.HandleFunc("DELETE /api/memory/rules/{id}", h.handleDeleteRule)
	mux.HandleFunc("POST /api/feedback", h.handleFeedback)
	mux.HandleFunc("POST /api/improve", h.handleImprove)
}

func (h *Handler) handleGetMemory(w http.ResponseWriter, r *http.Request) {
	httpjson.Write(w, http.StatusOK, h.store.Snapshot())
}

func (h *Handler) handleSetAutoApply(w http.ResponseWriter, r *http.Request) {
	var body struct {
		AutoApply bool `json:"autoApply"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<16)).Decode(&body); err != nil {
		httpjson.Error(w, http.StatusBadRequest, "Invalid JSON body.")
		return
	}
	if err := h.store.SetAutoApply(body.AutoApply); err != nil {
		httpjson.Error(w, http.StatusInternalServerError, err.Error())
		return
	}
	httpjson.Write(w, http.StatusOK, map[string]any{"ok": true, "autoApply": body.AutoApply})
}

func (h *Handler) handleUpsertRule(w http.ResponseWriter, r *http.Request) {
	var body struct {
		ID       string `json:"id"`
		Category string `json:"category"`
		Rule     string `json:"rule"`
		Enabled  *bool  `json:"enabled"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<16)).Decode(&body); err != nil {
		httpjson.Error(w, http.StatusBadRequest, "Invalid JSON body.")
		return
	}
	if body.ID != "" && body.Enabled != nil {
		if !h.store.ToggleRule(body.ID, *body.Enabled) {
			httpjson.Error(w, http.StatusNotFound, "Rule not found.")
			return
		}
		httpjson.Write(w, http.StatusOK, map[string]any{"ok": true, "memory": h.store.Snapshot()})
		return
	}
	if strings.TrimSpace(body.Rule) == "" {
		httpjson.Error(w, http.StatusBadRequest, "Rule text is required.")
		return
	}
	added, err := h.store.AddRules([]LearnedRule{{
		Category: body.Category,
		Rule:     body.Rule,
		Source:   "user",
	}}, nil)
	if err != nil {
		httpjson.Error(w, http.StatusInternalServerError, err.Error())
		return
	}
	httpjson.Write(w, http.StatusOK, map[string]any{"ok": true, "added": added, "memory": h.store.Snapshot()})
}

func (h *Handler) handleDeleteRule(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(r.PathValue("id"))
	if id == "" || !h.store.DeleteRule(id) {
		httpjson.Error(w, http.StatusNotFound, "Rule not found.")
		return
	}
	httpjson.Write(w, http.StatusOK, map[string]any{"ok": true, "memory": h.store.Snapshot()})
}

func (h *Handler) handleFeedback(w http.ResponseWriter, r *http.Request) {
	var body struct {
		BaseName string  `json:"baseName"`
		Rating   string  `json:"rating"`
		Feedback string  `json:"feedback"`
		Style    string  `json:"style"`
		Voice    string  `json:"voice"`
		Speed    float64 `json:"speed"`
		Agent    string  `json:"agent,omitempty"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&body); err != nil {
		httpjson.Error(w, http.StatusBadRequest, "Invalid JSON body.")
		return
	}
	body.BaseName = strings.TrimSpace(body.BaseName)
	body.Feedback = strings.TrimSpace(body.Feedback)
	if body.BaseName == "" {
		httpjson.Error(w, http.StatusBadRequest, "baseName is required.")
		return
	}
	if body.Rating != "good" && body.Rating != "bad" {
		httpjson.Error(w, http.StatusBadRequest, "rating must be 'good' or 'bad'.")
		return
	}

	run, ok := h.store.FindRunByBaseName(body.BaseName)
	if !ok {
		run = GenerationRun{
			BaseName: body.BaseName,
			Voice:    body.Voice,
			Speed:    body.Speed,
			Style:    body.Style,
		}
	}

	var learnRes LearnResult
	learnedCount := 0
	if body.Feedback != "" || body.Rating == "bad" {
		res, err := h.runSelfLearningAgent(r.Context(), body.Agent, run, body.Rating, body.Feedback, h.store.Snapshot())
		if err != nil {
			_ = h.store.SaveFeedback(body.BaseName, body.Rating, body.Feedback, "")
			httpjson.Error(w, http.StatusBadGateway, "Feedback saved, but local AI learning failed: "+err.Error())
			return
		}
		learnRes = res
		learnedCount, _ = h.store.AddRules(res.NewRules, res.PronunciationFixes)
	}

	if err := h.store.SaveFeedback(body.BaseName, body.Rating, body.Feedback, learnRes.Summary); err != nil {
		httpjson.Error(w, http.StatusInternalServerError, err.Error())
		return
	}

	httpjson.Write(w, http.StatusOK, map[string]any{
		"ok":             true,
		"learnedCount":   learnedCount,
		"summary":        learnRes.Summary,
		"improvedStyle":  learnRes.ImprovedStyle,
		"suggestedSpeed": learnRes.SuggestedSpeed,
		"agentUsed":      learnRes.AgentUsed,
		"memory":         h.store.Snapshot(),
	})
}

func (h *Handler) handleImprove(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Style string `json:"style"`
		Text  string `json:"text"`
		Agent string `json:"agent,omitempty"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 2<<20)).Decode(&body); err != nil {
		httpjson.Error(w, http.StatusBadRequest, "Invalid JSON body.")
		return
	}
	body.Text = strings.TrimSpace(body.Text)
	if body.Text == "" {
		httpjson.Error(w, http.StatusBadRequest, "Script text is required to improve.")
		return
	}

	res, err := h.runAutoImproveAgent(r.Context(), body.Agent, body.Style, body.Text, h.store.Snapshot())
	if err != nil {
		httpjson.Error(w, http.StatusBadGateway, "Local AI Improve failed: "+err.Error())
		return
	}

	httpjson.Write(w, http.StatusOK, map[string]any{
		"ok":             true,
		"improvedStyle":  res.ImprovedStyle,
		"improvedScript": res.ImprovedScript,
		"changesSummary": res.ChangesSummary,
		"agentUsed":      res.AgentUsed,
	})
}

package video

import (
	"encoding/json"
	"gemini-tts-studio/go/internal/config"
	"gemini-tts-studio/go/internal/httpjson"
	"io"
	"net/http"
	"strings"
)

type Handler struct {
	cfg  config.AppConfig
	jobs *VideoJobManager
}

func NewHandler(cfg config.AppConfig, jobs *VideoJobManager) *Handler {
	return &Handler{cfg: cfg, jobs: jobs}
}

func (h *Handler) Jobs() *VideoJobManager {
	return h.jobs
}

func (h *Handler) Register(mux *http.ServeMux) {
	mux.HandleFunc("POST /api/video/generate", h.handleStartVideoJob)
	mux.HandleFunc("GET /api/video/jobs/{id}", h.handleGetVideoJob)
	mux.HandleFunc("POST /api/video/jobs/{id}/cancel", h.handleCancelVideoJob)
}

func (h *Handler) handleStartVideoJob(w http.ResponseWriter, r *http.Request) {
	var req VideoGenRequest
	if err := json.NewDecoder(io.LimitReader(r.Body, 2<<20)).Decode(&req); err != nil {
		httpjson.Error(w, http.StatusBadRequest, "Invalid JSON body.")
		return
	}
	if strings.TrimSpace(req.Topic) == "" && strings.TrimSpace(req.Script) == "" && strings.TrimSpace(req.SourceBaseName) == "" {
		httpjson.Error(w, http.StatusBadRequest, "Provide a topic, paste a script, or select an existing voiceover first.")
		return
	}

	job, err := h.StartJob(req)
	if err != nil {
		httpjson.Error(w, http.StatusBadRequest, err.Error())
		return
	}
	httpjson.Write(w, http.StatusOK, map[string]any{
		"ok":  true,
		"job": job,
	})
}

func (h *Handler) handleGetVideoJob(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(r.PathValue("id"))
	job, ok := h.jobs.Get(id)
	if !ok {
		httpjson.Error(w, http.StatusNotFound, "Video job not found.")
		return
	}
	httpjson.Write(w, http.StatusOK, map[string]any{
		"ok":  true,
		"job": job,
	})
}

func (h *Handler) handleCancelVideoJob(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(r.PathValue("id"))
	if !h.jobs.CancelJob(id) {
		httpjson.Error(w, http.StatusNotFound, "Running video job not found.")
		return
	}
	httpjson.Write(w, http.StatusOK, map[string]any{"ok": true})
}

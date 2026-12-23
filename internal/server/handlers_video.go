package server

import (
	"encoding/json"
	"io"
	"net/http"
	"strings"
)

func (s *Server) handleStartVideoJob(w http.ResponseWriter, r *http.Request) {
	var req VideoGenRequest
	if err := json.NewDecoder(io.LimitReader(r.Body, 2<<20)).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "Invalid JSON body.")
		return
	}
	if strings.TrimSpace(req.Topic) == "" && strings.TrimSpace(req.Script) == "" && strings.TrimSpace(req.SourceBaseName) == "" {
		writeError(w, http.StatusBadRequest, "Provide a topic, paste a script, or select an existing voiceover first.")
		return
	}

	job, err := s.startVideoJob(req)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":  true,
		"job": job,
	})
}

func (s *Server) handleGetVideoJob(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(r.PathValue("id"))
	job, ok := s.videoJobs.get(id)
	if !ok {
		writeError(w, http.StatusNotFound, "Video job not found.")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":  true,
		"job": job,
	})
}

func (s *Server) handleCancelVideoJob(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(r.PathValue("id"))
	if !s.videoJobs.cancelJob(id) {
		writeError(w, http.StatusNotFound, "Running video job not found.")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

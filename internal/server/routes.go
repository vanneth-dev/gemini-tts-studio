package server

import (
	"io/fs"
	"net/http"
)

func (s *Server) registerRoutes(mux *http.ServeMux, webRoot fs.FS) {
	mux.HandleFunc("GET /api/config", s.handleConfig)
	mux.HandleFunc("GET /api/skill", s.handleGetSkill)
	mux.HandleFunc("GET /api/files", s.handleListFiles)
	mux.HandleFunc("POST /api/generate", s.handleGenerate)
	mux.HandleFunc("GET /api/audio/{filename}", s.handleServeAudio)
	mux.HandleFunc("DELETE /api/files/{baseName}", s.handleDeleteFile)

	mux.HandleFunc("GET /api/memory", s.handleGetMemory)
	mux.HandleFunc("POST /api/memory/auto-apply", s.handleSetAutoApply)
	mux.HandleFunc("POST /api/memory/rules", s.handleUpsertRule)
	mux.HandleFunc("DELETE /api/memory/rules/{id}", s.handleDeleteRule)
	mux.HandleFunc("POST /api/feedback", s.handleFeedback)
	mux.HandleFunc("POST /api/improve", s.handleImprove)

	mux.HandleFunc("POST /api/video/generate", s.handleStartVideoJob)
	mux.HandleFunc("GET /api/video/jobs/{id}", s.handleGetVideoJob)
	mux.HandleFunc("POST /api/video/jobs/{id}/cancel", s.handleCancelVideoJob)

	s.projects.Register(mux)
	mux.Handle("GET /", http.FileServer(http.FS(webRoot)))
}

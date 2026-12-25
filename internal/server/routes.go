package server

import (
	"io/fs"
	"net/http"
	"net/url"
)

func (s *Server) registerRoutes(mux *http.ServeMux, webRoot fs.FS) {
	s.tts.Register(mux)
	s.memory.Register(mux)
	s.video.Register(mux)
	s.facebook.Register(mux)
	s.youtube.Register(mux)
	s.activity.Register(mux)
	s.hub.Register(mux)
	s.projects.Register(mux)
	mux.Handle("GET /", http.FileServer(http.FS(webRoot)))
}

func withLocalCORS(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		if origin != "" {
			if parsed, err := url.Parse(origin); err == nil {
				host := parsed.Hostname()
				if host == "localhost" || host == "127.0.0.1" {
					w.Header().Set("Access-Control-Allow-Origin", origin)
					w.Header().Set("Vary", "Origin")
					w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
					w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")
				}
			}
		}
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

package server

import (
	"io/fs"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"gemini-tts-studio/go/internal/activity"
	"gemini-tts-studio/go/internal/config"
	"gemini-tts-studio/go/internal/crypto"
	"gemini-tts-studio/go/internal/db"
	"gemini-tts-studio/go/internal/facebook"
	"gemini-tts-studio/go/internal/hub"
	"gemini-tts-studio/go/internal/memory"
	"gemini-tts-studio/go/internal/projects"
	"gemini-tts-studio/go/internal/tts"
	"gemini-tts-studio/go/internal/video"
	"gemini-tts-studio/go/internal/youtube"
)

type Server struct {
	cfg      config.AppConfig
	activity *activity.Handler
	memory   *memory.Handler
	tts      *tts.Handler
	video    *video.Handler
	facebook *facebook.Handler
	youtube  *youtube.Handler
	hub      *hub.Handler
	projects *projects.Handler
}

func New(cfg config.AppConfig) *Server {
	socialDB := db.NewSocialDB(cfg.DBPath)
	socialDB.InitHubSchema()
	socialDB.InitResearchSchema()
	socialDB.InitActivitySchema()

	cipher := crypto.NewTokenCipher(cfg.StudioRoot)
	memStore := memory.NewStore(cfg.MemoryPath)
	httpClient := &http.Client{Timeout: 5 * time.Minute}

	projHandler := projects.NewHandler(filepath.Join("studio", "projects"))
	activityHandler := activity.NewHandler(cfg, socialDB)
	memoryHandler := memory.NewHandler(cfg, memStore)
	ttsHandler := tts.NewHandler(cfg, memStore, httpClient)
	videoHandler := video.NewHandler(cfg, video.NewJobManager())
	fbHandler := facebook.NewHandler(cfg, socialDB, cipher, projHandler, httpClient)
	ytHandler := youtube.NewHandler(cfg, socialDB, cipher, projHandler, httpClient)
	hubHandler := hub.NewHandler(cfg, socialDB, cipher, projHandler, videoHandler, fbHandler, ytHandler, httpClient)

	hubHandler.SeedEnvDestinations()
	hubHandler.ReencryptLegacyDestinations()
	hubHandler.StartWorker()

	return &Server{
		cfg:      cfg,
		activity: activityHandler,
		memory:   memoryHandler,
		tts:      ttsHandler,
		video:    videoHandler,
		facebook: fbHandler,
		youtube:  ytHandler,
		hub:      hubHandler,
		projects: projHandler,
	}
}

func (s *Server) Handler(webFS fs.FS) (http.Handler, error) {
	webRoot := webFS
	if sub, err := fs.Sub(webFS, "web"); err == nil {
		if _, statErr := fs.Stat(sub, "index.html"); statErr == nil {
			webRoot = sub
		}
	}
	mux := http.NewServeMux()
	s.registerRoutes(mux, webRoot)
	return withLocalCORS(s.activity.WithLogging(mux)), nil
}

func Run(webFS fs.FS) {
	cfg := config.Load()
	if err := os.MkdirAll(cfg.OutputDir, 0o755); err != nil {
		log.Fatalf("failed to ensure output dir %s: %v", cfg.OutputDir, err)
	}

	srv := New(cfg)
	handler, err := srv.Handler(webFS)
	if err != nil {
		log.Fatalf("embedded web fs error: %v", err)
	}

	addr := cfg.Host + ":" + cfg.Port
	var agentNames []string
	for _, a := range cfg.LocalAgents {
		agentNames = append(agentNames, a.ID)
	}
	log.Printf(
		"Gemini TTS Studio listening on http://%s (audio: %s, videos: %s, keys: %d, localAgents: [%s])",
		addr,
		cfg.OutputDir,
		cfg.VideoOutputDir,
		len(cfg.APIKeys),
		strings.Join(agentNames, ", "),
	)
	if err := http.ListenAndServe(addr, handler); err != nil {
		log.Fatalf("server error: %v", err)
	}
}

package server

import (
	"io/fs"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"gemini-tts-studio/go/internal/httpjson"
	"gemini-tts-studio/go/internal/projects"
)

type Server struct {
	cfg        AppConfig
	memory     *MemoryStore
	socialDB   *SocialDB
	cipher     *TokenCipher
	videoJobs  *VideoJobManager
	projects   *projects.Handler
	httpClient *http.Client

	autoGenMu   sync.Mutex
	autoGenLive AutoGenLiveState
}

func New(cfg AppConfig) *Server {
	db := newSocialDB(cfg.DBPath)
	db.InitHubSchema()
	db.InitResearchSchema()
	db.InitActivitySchema()
	srv := &Server{
		cfg:       cfg,
		memory:    newMemoryStore(cfg.MemoryPath),
		socialDB:  db,
		cipher:    newTokenCipher(cfg.StudioRoot),
		videoJobs: newVideoJobManager(),
		projects:  projects.NewHandler(filepath.Join("studio", "projects")),
		httpClient: &http.Client{
			Timeout: 5 * time.Minute,
		},
	}
	srv.seedEnvDestinations()
	srv.reencryptLegacyDestinations()
	srv.startCampaignWorker()
	return srv
}

func (s *Server) Handler(webFS fs.FS) (http.Handler, error) {
	webRoot, err := fs.Sub(webFS, "web")
	if err != nil {
		return nil, err
	}
	mux := http.NewServeMux()
	s.registerRoutes(mux, webRoot)
	return s.withActivityLogging(mux), nil
}

func Run(webFS fs.FS) {
	cfg := loadConfig()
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

func writeJSON(w http.ResponseWriter, status int, payload any) {
	httpjson.Write(w, status, payload)
}

func writeError(w http.ResponseWriter, status int, msg string) {
	httpjson.Error(w, status, msg)
}

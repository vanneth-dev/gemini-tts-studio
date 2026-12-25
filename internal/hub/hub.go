package hub

import (
	"net/http"
	"sync"

	"gemini-tts-studio/go/internal/config"
	"gemini-tts-studio/go/internal/crypto"
	"gemini-tts-studio/go/internal/db"
	"gemini-tts-studio/go/internal/facebook"
	"gemini-tts-studio/go/internal/projects"
	"gemini-tts-studio/go/internal/video"
	"gemini-tts-studio/go/internal/youtube"
)

type Handler struct {
	cfg        config.AppConfig
	socialDB   *db.SocialDB
	cipher     *crypto.TokenCipher
	projects   *projects.Handler
	video      *video.Handler
	facebook   *facebook.Handler
	youtube    *youtube.Handler
	httpClient *http.Client

	autoGenMu   sync.Mutex
	autoGenLive AutoGenLiveState
}

func NewHandler(
	cfg config.AppConfig,
	socialDB *db.SocialDB,
	cipher *crypto.TokenCipher,
	proj *projects.Handler,
	vid *video.Handler,
	fb *facebook.Handler,
	yt *youtube.Handler,
	httpClient *http.Client,
) *Handler {
	return &Handler{
		cfg:        cfg,
		socialDB:   socialDB,
		cipher:     cipher,
		projects:   proj,
		video:      vid,
		facebook:   fb,
		youtube:    yt,
		httpClient: httpClient,
	}
}

func (h *Handler) StartWorker() {
	h.startCampaignWorker()
}

func (h *Handler) Register(mux *http.ServeMux) {
	mux.HandleFunc("PUT /api/facebook/posts/{postId}", h.handleFacebookEditPost)
	mux.HandleFunc("PUT /api/youtube/videos/{videoId}", h.handleYouTubeEditVideo)

	mux.HandleFunc("GET /api/destinations", h.handleListDestinations)
	mux.HandleFunc("GET /api/destinations/{id}/credentials", h.handleGetDestinationCredentials)
	mux.HandleFunc("POST /api/destinations", h.handleCreateDestination)
	mux.HandleFunc("PUT /api/destinations/{id}", h.handleUpdateDestination)
	mux.HandleFunc("DELETE /api/destinations/{id}", h.handleDeleteDestination)
	mux.HandleFunc("POST /api/destinations/{id}/check", h.handleCheckDestination)

	mux.HandleFunc("GET /api/destination-groups", h.handleListDestinationGroups)
	mux.HandleFunc("POST /api/destination-groups", h.handleSaveDestinationGroup)
	mux.HandleFunc("PUT /api/destination-groups/{id}", h.handleSaveDestinationGroup)
	mux.HandleFunc("DELETE /api/destination-groups/{id}", h.handleDeleteDestinationGroup)

	mux.HandleFunc("GET /api/campaigns", h.handleListCampaigns)
	mux.HandleFunc("POST /api/campaigns", h.handleCreateCampaign)
	mux.HandleFunc("PUT /api/campaigns/{id}", h.handleEditCampaign)
	mux.HandleFunc("DELETE /api/campaigns/{id}", h.handleDeleteCampaign)
	mux.HandleFunc("POST /api/campaigns/{id}/approve", h.handleApproveCampaign)
	mux.HandleFunc("POST /api/campaigns/{id}/cancel", h.handleCancelCampaign)
	mux.HandleFunc("POST /api/campaigns/{id}/retry-failed", h.handleRetryCampaignFailed)
	mux.HandleFunc("POST /api/campaigns/{id}/jobs/{jobId}/retry", h.handleRetryCampaignFailed)
	mux.HandleFunc("PUT /api/campaigns/{id}/jobs/{jobId}", h.handleEditCampaignJob)
	mux.HandleFunc("DELETE /api/campaigns/{id}/jobs/{jobId}", h.handleDeleteCampaignJob)
	mux.HandleFunc("POST /api/campaigns/{id}/jobs/{jobId}/refresh", h.handleRefreshCampaignJobStatus)

	mux.HandleFunc("GET /api/automation/config", h.handleGetAutomationConfig)
	mux.HandleFunc("PUT /api/automation/config", h.handleSaveAutomationConfig)
	mux.HandleFunc("POST /api/automation/pause", h.handleToggleAutomation(false))
	mux.HandleFunc("POST /api/automation/resume", h.handleToggleAutomation(true))
	mux.HandleFunc("POST /api/automation/emergency-stop", h.handleEmergencyStopAutomation)
	mux.HandleFunc("POST /api/automation/auto-gen/run", h.handleRunAutoGenNow)
	mux.HandleFunc("GET /api/automation/auto-gen/status", h.handleAutoGenStatus)
	mux.HandleFunc("POST /api/research/cambodia-topics", h.handleCambodiaTopicResearch)
	mux.HandleFunc("GET /api/research/topics", h.handleListResearchTopics)
	mux.HandleFunc("PATCH /api/research/topics/{id}", h.handleUpdateResearchTopicStatus)

	mux.HandleFunc("GET /api/dashboard/summary", h.handleDashboardSummary)
	mux.HandleFunc("GET /api/analytics", h.handleGetAnalytics)
	mux.HandleFunc("POST /api/analytics/sync", h.handleSyncAnalytics)

	mux.HandleFunc("GET /api/mmo/unscheduled", h.handleMMOUnscheduled)
	mux.HandleFunc("POST /api/mmo/bulk-schedule", h.handleMMOBulkSchedule)
}

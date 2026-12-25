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

	mux.HandleFunc("GET /api/facebook/config", s.handleFacebookConfig)
	mux.HandleFunc("POST /api/facebook/pages/discover", s.handleFacebookDiscoverPages)
	mux.HandleFunc("POST /api/facebook/pages/sync", s.handleFacebookSyncPages)
	mux.HandleFunc("GET /api/facebook/scheduled-posts", s.handleFacebookListScheduled)
	mux.HandleFunc("POST /api/facebook/posts/schedule", s.handleFacebookSchedulePost)
	mux.HandleFunc("POST /api/facebook/reels/schedule", s.handleFacebookScheduleReel)
	mux.HandleFunc("GET /api/facebook/reels/status/{videoId}", s.handleFacebookReelStatus)
	mux.HandleFunc("PUT /api/facebook/posts/{postId}", s.handleFacebookEditPost)
	mux.HandleFunc("DELETE /api/facebook/posts/{postId}", s.handleFacebookDeletePost)

	mux.HandleFunc("GET /api/youtube/config", s.handleYouTubeConfig)
	mux.HandleFunc("GET /api/youtube/scheduled-videos", s.handleYouTubeListScheduled)
	mux.HandleFunc("POST /api/youtube/videos/schedule", s.handleYouTubeScheduleVideo)
	mux.HandleFunc("PUT /api/youtube/videos/{videoId}", s.handleYouTubeEditVideo)
	mux.HandleFunc("DELETE /api/youtube/videos/{videoId}", s.handleYouTubeDeleteVideo)
	mux.HandleFunc("GET /api/youtube/playlists", s.handleYouTubeListPlaylists)
	mux.HandleFunc("POST /api/youtube/playlists", s.handleYouTubeCreatePlaylist)
	mux.HandleFunc("POST /api/youtube/playlists/{playlistId}/items", s.handleYouTubeAddPlaylistItems)
	mux.HandleFunc("POST /api/youtube/playlists/{playlistId}/image", s.handleYouTubeUploadPlaylistImage)
	mux.HandleFunc("DELETE /api/youtube/playlists/{playlistId}", s.handleYouTubeDeletePlaylist)

	mux.HandleFunc("GET /api/publish/logs", s.handleListPublishLogs)
	mux.HandleFunc("GET /api/audit-logs", s.handleListPublishLogs)

	// User & AI Agent Activity + Feature Usage Telemetry
	mux.HandleFunc("POST /api/activity", s.handleRecordActivity)
	mux.HandleFunc("GET /api/activity", s.handleListActivityLogs)
	mux.HandleFunc("GET /api/activity/summary", s.handleActivitySummary)
	mux.HandleFunc("DELETE /api/activity", s.handleClearActivityLogs)

	// Multi-Platform, Multi-Account Hub & Automation APIs
	mux.HandleFunc("GET /api/destinations", s.handleListDestinations)
	mux.HandleFunc("GET /api/destinations/{id}/credentials", s.handleGetDestinationCredentials)
	mux.HandleFunc("POST /api/destinations", s.handleCreateDestination)
	mux.HandleFunc("PUT /api/destinations/{id}", s.handleUpdateDestination)
	mux.HandleFunc("DELETE /api/destinations/{id}", s.handleDeleteDestination)
	mux.HandleFunc("POST /api/destinations/{id}/check", s.handleCheckDestination)

	mux.HandleFunc("GET /api/destination-groups", s.handleListDestinationGroups)
	mux.HandleFunc("POST /api/destination-groups", s.handleSaveDestinationGroup)
	mux.HandleFunc("PUT /api/destination-groups/{id}", s.handleSaveDestinationGroup)
	mux.HandleFunc("DELETE /api/destination-groups/{id}", s.handleDeleteDestinationGroup)

	mux.HandleFunc("GET /api/campaigns", s.handleListCampaigns)
	mux.HandleFunc("POST /api/campaigns", s.handleCreateCampaign)
	mux.HandleFunc("PUT /api/campaigns/{id}", s.handleEditCampaign)
	mux.HandleFunc("DELETE /api/campaigns/{id}", s.handleDeleteCampaign)
	mux.HandleFunc("POST /api/campaigns/{id}/approve", s.handleApproveCampaign)
	mux.HandleFunc("POST /api/campaigns/{id}/cancel", s.handleCancelCampaign)
	mux.HandleFunc("POST /api/campaigns/{id}/retry-failed", s.handleRetryCampaignFailed)
	mux.HandleFunc("POST /api/campaigns/{id}/jobs/{jobId}/retry", s.handleRetryCampaignFailed)
	mux.HandleFunc("PUT /api/campaigns/{id}/jobs/{jobId}", s.handleEditCampaignJob)
	mux.HandleFunc("DELETE /api/campaigns/{id}/jobs/{jobId}", s.handleDeleteCampaignJob)
	mux.HandleFunc("POST /api/campaigns/{id}/jobs/{jobId}/refresh", s.handleRefreshCampaignJobStatus)

	mux.HandleFunc("GET /api/automation/config", s.handleGetAutomationConfig)
	mux.HandleFunc("PUT /api/automation/config", s.handleSaveAutomationConfig)
	mux.HandleFunc("POST /api/automation/pause", s.handleToggleAutomation(false))
	mux.HandleFunc("POST /api/automation/resume", s.handleToggleAutomation(true))
	mux.HandleFunc("POST /api/automation/emergency-stop", s.handleEmergencyStopAutomation)
	mux.HandleFunc("POST /api/automation/auto-gen/run", s.handleRunAutoGenNow)
	mux.HandleFunc("GET /api/automation/auto-gen/status", s.handleAutoGenStatus)
	mux.HandleFunc("POST /api/research/cambodia-topics", s.handleCambodiaTopicResearch)
	mux.HandleFunc("GET /api/research/topics", s.handleListResearchTopics)
	mux.HandleFunc("PATCH /api/research/topics/{id}", s.handleUpdateResearchTopicStatus)

	mux.HandleFunc("GET /api/dashboard/summary", s.handleDashboardSummary)
	mux.HandleFunc("GET /api/analytics", s.handleGetAnalytics)
	mux.HandleFunc("POST /api/analytics/sync", s.handleSyncAnalytics)

	// MMO 1-Click Bulk Scheduling & Unscheduled Queue
	mux.HandleFunc("GET /api/mmo/unscheduled", s.handleMMOUnscheduled)
	mux.HandleFunc("POST /api/mmo/bulk-schedule", s.handleMMOBulkSchedule)

	s.projects.Register(mux)
	mux.Handle("GET /", http.FileServer(http.FS(webRoot)))
}

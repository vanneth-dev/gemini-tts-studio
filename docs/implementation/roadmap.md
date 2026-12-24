# Feature Backlog & Implementation Roadmap

*Last updated: 2026-12-24*

| Priority | Feature | Problem Solved | Implementation Files | Status | Verification |
|---|---|---|---|---|---|
| P0 | **5-Step Guided Publish Page Redesign** | Previous Publish page mixed legacy single-platform forms, API key drawers, and multi-platform hub into one crowded view. | `frontend/src/features/publish/PublishPage.tsx`, `frontend/src/features/publish/PublishQueuePanel.tsx` | **Implemented** | `tsc -b && vite build` |
| P0 | **Multi-Platform Grouped Account Selector + Persistence** | Users needed visual multi-select across Facebook, YouTube, TikTok, Telegram, and Instagram with clear disconnected states and remembered selections. | `frontend/src/features/publish/PublishPage.tsx` | **Implemented** | `tsc -b && vite build` |
| P0 | **Duplicate Schedule Prevention & Multi-Dest Confirmation** | Risk of double-scheduling the same video to the same account or accidentally publishing to multiple accounts without review. | `frontend/src/features/publish/PublishPage.tsx` | **Implemented** | `tsc -b && vite build` |
| P0 | **Grounded Cambodia AI Research + SQLite Persistence** | Previous research used deprecated `gemini-2.5-flash`, had no search grounding, no source URLs, no duplicate detection, and lost results on refresh. | `internal/server/research_and_safety.go`, `internal/server/handlers_hub.go`, `frontend/src/features/hub/AIResearchPage.tsx` | **Implemented** | `go test` + `npm run build` |
| P0 | **1-Click Research → Video Studio Pre-fill** | Clicking "Create Video" from AI Research only copied text to clipboard instead of pre-filling the Video Studio form. | `frontend/src/features/hub/AIResearchPage.tsx`, `frontend/src/features/video/components/VideoStudioPage.tsx` | **Implemented** | `tsc -b && vite build` |
| P0 | **Automation Emergency Stop** | Pausing the worker did not disable daily auto-gen or cancel a running video job atomically. | `internal/server/research_and_safety.go`, `internal/server/routes.go`, `frontend/src/features/hub/AutomationPage.tsx` | **Implemented** | `go test` + `npm run build` |
| P1 | **Dashboard, Calendar, Automation & AI Research Redesign** | Earlier pages had fragmented hierarchy, missing Day/Week/Month calendar views, and no auto-video worker controls. | `OverviewPage.tsx`, `CalendarPage.tsx`, `AutomationPage.tsx`, `AIResearchPage.tsx`, `PlatformIcon.tsx` | **Implemented** | `go test` + `npm run build` |
| P2 | **Remove Deprecated `gemini-2.5-flash-preview-tts` Option** | Shuts down Jan 30, 2027 per Google AI Studio deprecation schedule. | `internal/server/config.go` | Planned (before Jan 30, 2027) | — |
| P2 | **Automated Post-Render Media Validation (`ffprobe`)** | Automatically verify rendered MP4 aspect ratio (9:16 / 16:9), audio track presence, duration, and non-zero bitrate before scheduling. | `internal/server/video_job.go` | Planned | — |
| P2 | **Calendar Drag-and-Drop Rescheduling** | Allow dragging pending scheduled cards between days in Week/Month views to reschedule via `PUT /api/campaigns/{id}`. | `frontend/src/features/hub/CalendarPage.tsx` | Planned | — |

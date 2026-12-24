# Khmer Reel Studio — System Architecture

## Overview
Khmer Reel Studio is a local-first, single-binary **Go + React/Vite/Tailwind + SQLite** platform for autonomous Cambodian short-video creation, topic research, and multi-platform publishing (`Asia/Phnom_Penh`, ICT UTC+7).

```text
React + TypeScript SPA (frontend/)
  ├── Overview Dashboard        (/)
  ├── Voice Studio              (/voice)
  ├── Video Studio (10 Styles)  (/video)
  ├── Projects Library          (/projects)
  ├── Guided 5-Step Publish     (/publish)
  ├── Content Calendar          (/calendar)
  ├── AI Topic Research         (/research)
  ├── Automation & Worker       (/automation)
  ├── Connected Accounts        (/accounts)
  ├── Analytics & Audit Logs    (/analytics, /logs)
  └── Voice Memory Rules        (/memory)
            │
            ▼  HTTP REST API (/api/*)
Go Backend Server (internal/server/)
  ├── routes.go                 HTTP mux & static SPA serving
  ├── research_and_safety.go    Gemini 3.5 Flash-Lite + Search grounding, duplicate detection, Emergency Stop
  ├── auto_video_worker.go      Autonomous Research → Render MP4 → Auto-Schedule pipeline
  ├── campaign_worker.go        15s background scheduler, retry backoff, status recomputation
  ├── platform_adapters.go      Official YouTube, Facebook, Telegram, Instagram, TikTok adapters
  ├── post_management.go        Remote edit/delete/refresh honoring official API capabilities
  ├── video_job.go              Local coding-agent video generation runner (agy/codex/claude)
  ├── tts_engine.go             Gemini 3.8 Flash TTS + Edge Neural Khmer TTS
  ├── token_crypto.go           AES-256-GCM credential encryption at rest
  └── studio_db_v2.go           SQLite persistence layer (studio/studio.db)
```

## SQLite Persistence (`studio/studio.db`)
All operational state is persisted locally in `studio/studio.db` with idempotent schema initialization on startup:
- `social_destinations` — Encrypted multi-account credentials, status, and last error per account.
- `destination_groups` — Reusable multi-account publishing groups.
- `publish_campaigns` & `campaign_jobs` — Multi-destination campaigns with independent per-destination job rows and unique `idempotency_key`.
- `automation_config` & `automation_runs` — Posting presets, auto-video worker settings, and execution history.
- `research_topics` — Persisted Cambodia research topics with `source_urls_json`, `relevance_score`, `is_duplicate`, and workflow `status` (`new` | `saved` | `used` | `dismissed`).
- `analytics_snapshots` — Cached post performance metrics synced from platform APIs.
- `publish_logs` — Searchable audit log covering research, account updates, scheduling, edits, deletions, analytics sync, and emergency stops.

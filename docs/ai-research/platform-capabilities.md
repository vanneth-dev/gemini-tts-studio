# Official Social Platform API Capabilities Matrix

*Last updated: 2026-12-24 · Verified against official platform API docs and `internal/server/platform_adapters.go` / `frontend/src/features/hub/api.ts`*

Khmer Reel Studio never fakes publishing success and never exposes unsupported API actions. Every destination job tracks its own independent status (`queued`, `publishing`, `scheduled_remote`, `published`, `failed`, `canceled`).

| Platform | Multi-Account Support | Video / Reel Upload | Native Remote Scheduling | Edit Live Post via API | Delete Live Post via API | Status Refresh | Key Limits & Verified Constraints |
|---|---|---|---|---|---|---|---|
| **YouTube Data API v3** | Yes (multiple OAuth channels) | Yes (`videos.insert`, up to 256 GiB, 9:16 ≤ 3 min auto-detected as Shorts) | Yes (`privacyStatus: "private"` + ISO 8601 `publishAt`) | Yes (`videos.update`, 50 units) | Yes (`videos.delete`) | Yes (`videos.list`, 1 unit) | Since June 1, 2026: dedicated Video Uploads bucket of **100 `videos.insert` calls/day** per project (1 unit each), plus 10,000 shared units/day. Title max 100 chars; description max 5,000 chars. |
| **Facebook Graph API** | Yes (multiple Pages) | Yes (`/{page_id}/video_reels` 3-phase upload: `start` → `rupload` → `finish`) | Yes (`scheduled_publish_time`) | Feed posts (`pageId_postId`) only; **Reels not editable via API** | Feed posts only; **Reels not deletable via API** | Yes | Requires `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`. Reels: 9:16, 3–90s, 24–60 fps. |
| **Telegram Bot API** | Yes (multiple Channels/Groups) | Yes (`sendVideo`) | Local scheduler dispatches at ICT time | Yes (`editMessageCaption`) | Yes (`deleteMessage`) | No polling endpoint | Video caption max **1,024 chars**. Bot must be channel admin with post/edit/delete permissions. |
| **Instagram Graph API** | Yes (multiple Business/Creator accounts) | Yes (Reels container + publish) | Local scheduler dispatches at ICT time | **No** (Meta API restriction — manage in IG app) | **No** (Meta API restriction — manage in IG app) | Yes | Caption max **2,200 chars**. Requires IG Professional account linked to Facebook Page. |
| **TikTok Content Posting API v2** | Yes (multiple creator accounts) | Yes (Direct Post / Inbox init + upload) | Local scheduler dispatches at ICT time | **No** (TikTok API v2 restriction) | **No** (TikTok API v2 restriction) | Yes | Caption max **2,200 chars**. Unaudited apps post as private/self-only until TikTok app review passes. |

## Security & Reliability Guarantees
- **Credential Encryption**: All OAuth tokens, Page tokens, and Bot tokens stored in `social_destinations` are encrypted at rest via `internal/server/token_crypto.go` (AES-256-GCM) and never returned in API responses.
- **Idempotency**: Every `campaign_jobs` row carries a unique `idempotency_key` (`<campaignId>:<destinationId>`). Retrying failed jobs strictly resets only `status = 'failed'` rows and never duplicates `published` or `scheduled_remote` posts.
- **2-Step Destructive Safety**: Deleting scheduled or live posts uses `SafeDeleteModal` (2-step review + typed `DELETE` confirmation for permanent live/local deletions) and logs every action to `studio/studio.db`.

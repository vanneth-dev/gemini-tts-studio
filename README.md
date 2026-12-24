# Khmer MMO Studio (`gemini-tts-studio`)

Local all-in-one **Khmer & English AI Video, Voiceover & Multi-Platform MMO Publishing Studio** backed by a native **Go** server, **SQLite** (`studio/studio.db`), and a modern **React + TypeScript + Tailwind** dashboard.

Built for local creators who want cloud-grade faceless video automation with **zero monthly SaaS fees**, **native Phnom Penh Khmer voiceovers**, and **cloud-safe native scheduling** (upload now to YouTube & Facebook with future ICT dates so your Mac/PC can sleep or shut down).

---

## 1. Quick Start (macOS, Windows & Linux)

**Requirements:** Go `1.24+`, `ffmpeg`, `sqlite3`, Node.js `20+` (or Docker for the React dashboard), and Python `3.10+` (for video renderers).

### Clone & Configure `.env`

```bash
git clone https://github.com/vanneth-dev/gemini-tts-studio.git
cd gemini-tts-studio
cp .env.example .env
```

Edit `.env` and add your Gemini API key (optional if using free Edge Neural Khmer TTS):

```env
GEMINI_API_KEY=your_primary_key
GEMINI_API_KEY_2=your_backup_key          # optional failover on 429/403
TTS_STUDIO_ROOT=.
TTS_OUTPUT_DIR=studio/audio
TTS_VIDEO_DIR=studio/projects
TTS_MEMORY_PATH=memory.json
STUDIO_DB_PATH=studio/studio.db
TTS_PORT=8787
TTS_HOST_ROOT=~/Development/gemini-tts-studio

# Optional .env fallbacks (recommended: connect multiple accounts in http://localhost:8788/accounts)
FACEBOOK_GRAPH_BASE_URL=https://graph.facebook.com
FACEBOOK_GRAPH_API_VERSION=v26.0
YOUTUBE_API_BASE_URL=https://www.googleapis.com
YOUTUBE_OAUTH_TOKEN_URL=https://oauth2.googleapis.com/token
```

### Start Everything in 1 Command

```bash
# macOS / Linux
python3 start_studio.py

# Windows
python start_studio.py
```

This builds and starts:
- **React Dashboard:** [http://localhost:8788](http://localhost:8788)
- **Go Backend API (Native):** [http://localhost:8787](http://localhost:8787) *(running natively lets **Open Folder** open Finder / Explorer directly and runs local AI video agents)*

### Auto-Start on Boot / Login

```bash
python3 start_studio.py --install-autostart     # macOS LaunchAgent / Windows Startup / Linux systemd
python3 start_studio.py --stop                  # stop backend + dashboard
python3 start_studio.py --rebuild               # force rebuild Go binary + dashboard
python3 start_studio.py --uninstall-autostart   # remove login auto-start
```

*(Optional full-Docker mode: `docker compose --profile docker-backend up -d --build`.)*

---

## 2. Dashboard Workflow (`http://localhost:8788`)

The sidebar is organized into **5 Core MMO Workflow Tabs** plus a collapsible **Studio Tools** drawer:

### Core Workflow
| Route | Page | What It Does |
| --- | --- | --- |
| `/` | **MMO Hub** | 1-screen command center: **Quick Create Video** (topic + style preset), **1-Click Bulk Schedule** (1/day or 2/day ICT cloud-safe native upload for all unscheduled MP4s), live KPIs, upcoming queue, and connected channels |
| `/video` | **Create Video** | 10-style Khmer video studio with live previews, AUTO MODE prompts, and local AI agent job runner (pre-fills from `?topic=...&style=...`) |
| `/publish` | **Publish** | 5-step guided multi-platform wizard (`Select Video → Platforms & Accounts → Customize Content → Publishing Time → Preview & Publish`), **Queue & Status** monitor, and **Multi-Day Batch** scheduler |
| `/calendar` | **Calendar** | Daily, weekly, and monthly Cambodia ICT schedule view with platform icons, edit/reschedule, and 2-step safe delete |
| `/automation` | **Autopilot** | 15s background worker, daily Auto-Generate Video pipeline (`1/day` or `2/day` ICT), Cambodia posting presets, execution history, and **Emergency Stop** |

### Studio Tools (Collapsible Drawer)
| Route | Page | What It Does |
| --- | --- | --- |
| `/research` | **AI Research** | Grounded Cambodia topic discovery (`gemini-3.5-flash-lite` + Google Search grounding), source URLs, relevance scores, duplicate detection, SQLite persistence, and 1-click **Create Video** |
| `/accounts` | **Channels** | Connect & verify multiple **Facebook Pages, YouTube Channels, TikTok Accounts, Telegram Channels, and Instagram Accounts** (AES-256-GCM encrypted in `studio/studio.db`) + reusable Destination Groups |
| `/projects` | **Library** | Browse standalone & nested series (`studio/projects/cpp/part-*`), play MP4s, copy `post.txt`, inspect `captions.srt` / `storyboard.json`, and 1-click **Open Folder** |
| `/voice` | **Voice TTS** | Generate Khmer/English voiceovers (Gemini TTS + free native Edge Khmer Neural), play, download, or delete takes |
| `/analytics` | **Analytics** | Cached SQLite views, likes, comments, and reach across connected channels with manual **Sync** |
| `/logs` | **Audit Logs** | Searchable SQLite history of every publish, schedule, verify, research, and automation event |
| `/memory` | **Memory Rules** | Persistent voice & production rules with Auto-Apply toggle |

---

## 3. Cloud-Safe Native Scheduling (Local Mac Friendly)

Because a local Mac/PC isn't online 24/7, Khmer MMO Studio separates platforms by native scheduling support:

- **YouTube** (`≥ 5 min` ahead) & **Facebook Page Reels** (`≥ 10 min` ahead): **Upload immediately right now** with their native future publish timestamps (`privacyStatus: "private"` + `publishAt` on YouTube; `video_state: "SCHEDULED"` + `scheduled_publish_time` on Facebook) and mark the job `scheduled_remote`. Once uploaded, **you can close or shut down your Mac** and the platform publishes automatically on schedule.
- **Telegram, TikTok, and Instagram**: Their official upload APIs do not support native future scheduling, so they remain queued in the local 15s worker and publish automatically at the scheduled `Asia/Phnom_Penh` (ICT) time while the studio is running.

---

## 4. Architecture

```text
gemini-tts-studio/
├── main.go                          # Thin root entrypoint
├── start_studio.py                  # Cross-platform launcher + auto-start
├── docker-compose.yml               # Dashboard (:8788) + optional Docker backend (:8787)
├── docs/
│   ├── ai-research/                 # Model, platform API & MMO tools research
│   ├── architecture/                # System architecture notes
│   └── implementation/              # Prioritized P0–P2 roadmap
├── internal/
│   ├── httpjson/                    # Shared JSON response & error helpers
│   ├── projects/                    # Studio project scanner, style detector, media & folder opener
│   └── server/                      # Go API, TTS engine, AES-256-GCM cipher, SQLite store,
│                                    # multi-platform adapters, 15s campaign/auto-video workers,
│                                    # grounded AI research, Emergency Stop, MMO bulk scheduler
├── frontend/                        # Vite + React + strict TypeScript + Tailwind + react-router-dom
│   └── src/
│       ├── shared/                  # DashboardShell, PlatformIcon, API clients, types
│       └── features/                # overview (MMO Hub), publish, hub, video, voice, projects, memory
├── skills/
│   ├── khmer-reel-video-studio/     # 10-style zero-manual Khmer video skill + CLI renderers
│   └── khmer-slide-deck/            # Beginner-friendly Khmer slide deck skill
└── studio/
    ├── studio.db                    # SQLite DB (encrypted accounts, campaigns, jobs, research, logs, analytics)
    ├── audio/                       # Saved voiceover takes
    └── projects/                    # Generated video projects & series
```

---

## 5. Connecting Social Channels

You can connect multiple accounts per platform directly in **`http://localhost:8788/accounts`** (credentials are encrypted with AES-256-GCM in `studio/studio.db`).

### A. Facebook Pages Setup (Meta 5-Step "Create an app" Wizard)

Meta's Graph API lets you upload a 9:16 Reel or Feed post now and have Facebook publish it automatically at your scheduled time (even if your Mac/PC is off). **Works for Facebook Pages only** (not personal profiles or Groups).

#### Step 1: Create a Meta Developer App
1. Open [Meta for Developers](https://developers.facebook.com/apps/) and click **Create App**.
2. **App details:**
   - **App name:** `Khmer Reel Studio` (or any name)
   - **App contact email:** your email → click **Next**.
3. **Use cases:**
   - Select **"Manage everything on your Page"** *(grants `pages_show_list`, `pages_read_engagement`, and `pages_manage_posts`)* → click **Next**.
   - *(If you also want Instagram Reels in the same app, pick **Other → Business** instead.)*
4. **Business:**
   - Select **"I don't want to connect a business portfolio yet"** (or select your existing Business Portfolio) → click **Next**.
5. **Requirements:**
   - Review and click **Next** — no Business Verification or App Review is required while posting only to your own Facebook Page in **Development Mode**.
6. **Overview:**
   - Click **Go to dashboard**.
   - Go to **App Settings → Basic** and copy your **App ID** and **App Secret**.

#### Step 2: Generate a Short-Lived User Token
1. Open Meta's [Graph API Explorer](https://developers.facebook.com/tools/explorer/).
2. **Meta App:** select your new app.
3. **User or Page:** select **User Token**.
4. **Permissions:** add `pages_show_list`, `pages_read_engagement`, and `pages_manage_posts`.
5. Click **Generate Access Token**, approve your Facebook Page, and copy the **Short-Lived User Token**.

#### Step 3: Exchange for a 60-Day Long-Lived User Token
```bash
curl -G "https://graph.facebook.com/v26.0/oauth/access_token" \
  --data-urlencode "grant_type=fb_exchange_token" \
  --data-urlencode "client_id=YOUR_APP_ID" \
  --data-urlencode "client_secret=YOUR_APP_SECRET" \
  --data-urlencode "fb_exchange_token=YOUR_SHORT_LIVED_USER_TOKEN"
```
Copy the `access_token` from the JSON response.

#### Step 4: Get `Page ID` & Never-Expiring `Page Access Token`
```bash
curl -G "https://graph.facebook.com/v26.0/me/accounts" \
  --data-urlencode "fields=id,name,access_token" \
  --data-urlencode "access_token=YOUR_LONG_LIVED_USER_TOKEN"
```
- `id` → **Page ID**
- `access_token` → **Never-Expiring Page Access Token** *(verify `Expires: Never` in [Access Token Debugger](https://developers.facebook.com/tools/debug/accesstoken/))*

#### Step 5: Add to Studio
Open **`http://localhost:8788/accounts`** → **Add Account** → **Facebook Page** → paste **Page ID** and **Page Access Token** → **Save** → click **Verify**.

> **Notes:** Schedule windows are `10 min – 29 days` for Reels (up to 30 API-published Reels/24h) and `10 min – 30 days` for Feed posts. Changing your Facebook password or losing Page admin invalidates the token (repeat Steps 2–4).

---

### B. YouTube Data API v3 Setup

YouTube uploads 9:16 Shorts (≤ 3 min) or widescreen MP4s immediately as `private` with a `publishAt` timestamp (`≥ 5 min` ahead) so YouTube publishes them automatically even when your Mac is off.

1. **Enable API:** In [Google Cloud Console](https://console.cloud.google.com/), go to **APIs & Services → Library**, search **YouTube Data API v3**, and click **Enable**.
2. **OAuth Consent Screen:** Choose **External**, fill in App name + email, and add your YouTube Google account under **Test users**. *(Click **Publish App** if you want refresh tokens that do not expire after 7 days.)*
3. **Create OAuth Credentials:** Go to **Credentials → Create Credentials → OAuth client ID** → **Web application** → add Authorized redirect URI:
   ```text
   https://developers.google.com/oauthplayground
   ```
   Copy **Client ID** and **Client Secret**.
4. **Get Refresh Token:** Open [Google OAuth 2.0 Playground](https://developers.google.com/oauthplayground/) → click the gear icon → check **Use your own OAuth credentials** → paste Client ID & Secret → ensure **Access type: Offline** → authorize:
   - `https://www.googleapis.com/auth/youtube.upload`
   - `https://www.googleapis.com/auth/youtube`
   Exchange authorization code for tokens and copy **`refresh_token`**.
5. **Add to Studio:** Open **`http://localhost:8788/accounts`** → **Add Account** → **YouTube Channel** → paste **Client ID**, **Client Secret**, and **Refresh Token** → **Save** → click **Verify**.

> **Quota note:** YouTube's dedicated Video Uploads quota bucket allows up to **100 uploads/day** per project (separate from the 10,000 units/day metadata/thumbnail quota).

---

### C. Telegram, TikTok & Instagram
Connect any of these directly in **`http://localhost:8788/accounts`**:
- **Telegram Channel:** Add your Bot Token (`@BotFather`) + Channel `@username` or `-100...` Chat ID (make the bot an admin of the channel; Bot API `sendVideo` supports MP4s up to 50 MB).
- **TikTok Account:** Add OAuth Access Token (`video.publish` / `video.upload` scope) with `direct` or `inbox` (Creator Drafts) mode.
- **Instagram Professional Account:** Add your `IG User ID` and Meta Graph Access Token (`instagram_content_publish` scope).

---

## 6. Bundled Skills & 10 Video Styles

Link the skills to your local AI agents (`~/.agents`, `~/.gemini`, `~/.claude`, `~/.codex`):

```bash
./install-skill.sh
```

Prompt **`khmer-reel-video-studio`** for end-to-end production (Script → Voiceover → Word Alignment → Storyboard → Render → `qa_video.py` → `video.mp4`, `captions.srt`, `thumbnail.png`, `post.txt`):

| # | Style | Engine |
| --- | --- | --- |
| **1** | Story Stick-Cartoon / Stickman | `scripts/render_stickman.py` |
| **2** | 2D Story / Paper Cutout / What-If | 2D Engine |
| **3** | 3D Pixar Story | SceneKit / Cocoa |
| **4** | Coding / UI-UX / AI News | Visual Studio (`scene.m`) |
| **5** | Camera / YouTuber / Edit Footage | FFmpeg Pipeline |
| **6** | Gemini Omni Video | Gemini Omni |
| **7** | Chibi Story Stick-Cartoon | `scripts/render_chibi_story.py` |
| **8** | Khmer Voice Only + SRT | TTS + `align_captions.py` |
| **9** | 2D Card-in-3D World Cartoon | `scripts/render_cartoon3d.py` (Three.js + Remotion) |
| **10** | Stylized 3D ModernGL Cartoon | `scripts/render_moderngl3d.py` (Python ModernGL) |

---

## 7. Development & Verification

```bash
# Backend build & unit tests
go build -o gemini-tts-studio .
go test -v ./internal/server ./internal/projects

# Frontend typecheck & production build
cd frontend && npm run build
```

## Credits & Licenses

- Style 9 engine adapted from MIT-licensed `WinkLore/cartoon-shorts-kit` (`studio/cartoon-shorts-kit/LICENSE`, `NOTICE.md`).
- Style 10 engine adapted from Apache 2.0 `nocodehack/animation-engine` (`studio/animation-engine/LICENSE`, `NOTICE`).

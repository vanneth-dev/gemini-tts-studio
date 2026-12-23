# Gemini TTS & Khmer Video Studio

Local studio for **Khmer & English voiceovers** (Gemini TTS + Edge Neural Khmer), **10-style animated video production**, auto-synced karaoke captions (`.srt` / `.vtt`), and a modern **React + TypeScript Dashboard** backed by a modular **Go** API.

---

## 1. Quick Start (macOS, Windows & Linux)

**Requirements:** Go `1.24+`, `ffmpeg`, Docker (for the React dashboard), and Python `3.10+` (for video renderers).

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
TTS_PORT=8787
TTS_HOST_ROOT=~/Development/gemini-tts-studio

# Facebook Pages Auto-Scheduler (optional — see Section 5)
FACEBOOK_GRAPH_BASE_URL=https://graph.facebook.com
FACEBOOK_GRAPH_API_VERSION=v26.0
FACEBOOK_PAGE_ID=your_facebook_page_id
FACEBOOK_PAGE_ACCESS_TOKEN=your_never_expiring_page_access_token

# YouTube Data API v3 Auto-Scheduler (optional — see Section 5)
YOUTUBE_API_BASE_URL=https://www.googleapis.com
YOUTUBE_OAUTH_TOKEN_URL=https://oauth2.googleapis.com/token
YOUTUBE_CLIENT_ID=your_google_oauth_client_id
YOUTUBE_CLIENT_SECRET=your_google_oauth_client_secret
YOUTUBE_REFRESH_TOKEN=your_youtube_oauth_refresh_token
```

### Start Everything in 1 Command

```bash
# macOS / Linux
python3 start_studio.py

# Windows
python start_studio.py
```

This builds & starts:
- **React Dashboard (Docker):** [http://localhost:8788](http://localhost:8788)
- **Go Backend API (Native):** [http://localhost:8787](http://localhost:8787) *(running natively lets **Open Folder** open Mac Finder / Windows Explorer / Linux Files directly in 1 click and enables local AI agents)*

### Auto-Start on Boot / Login (All Devices)

```bash
python3 start_studio.py --install-autostart     # macOS LaunchAgent / Windows Startup / Linux systemd
python3 start_studio.py --stop                  # stop backend + dashboard
python3 start_studio.py --rebuild               # force rebuild Go binary + Docker dashboard
python3 start_studio.py --uninstall-autostart   # remove login auto-start
```

*(Optional full-Docker mode for both backend + frontend: `docker compose --profile docker-backend up -d --build`.)*

---

## 2. Dashboard Features (`http://localhost:8788`)

| Route | Page | What It Does |
| --- | --- | --- |
| `/` | **Overview** | Live counts (projects, rendered MP4s, audio takes, memory rules) & recent projects |
| `/voice` | **Voice Studio** | Generate single-take Khmer/English voiceovers, play, download, or delete audio takes |
| `/video` | **Video Studio (10 Styles)** | Pick any style, inspect descriptions, click example topics, watch real example MP4s, copy AUTO MODE / Guided prompts, or launch local agent jobs |
| `/projects` | **Projects & MP4 Player** | Browse standalone & nested series (`studio/projects/cpp/part-*`), filter by Series & Status, sort (default: newest created), play MP4s, copy `post.txt`, inspect `storyboard.json` / `captions.srt`, copy MP4 path, and 1-click **Open Folder** |
| `/publish` | **Social Publish (FB & YouTube)** | Schedule or publish 9:16 Reels/Shorts and Feed posts to **Facebook Pages** (`/publish?platform=facebook`) and **YouTube** (`/publish?platform=youtube`) directly from `studio/projects` or MP4 upload |
| `/memory` | **Memory Rules** | Manage persistent voice & production rules with Auto-Apply toggle |

---

## 3. Architecture

```text
gemini-tts-studio/
├── main.go                       # Thin root entrypoint (embeds web/*)
├── start_studio.py               # Cross-platform launcher + auto-start (Mac/Win/Linux)
├── docker-compose.yml            # Dashboard (:8788) + optional Docker backend (:8787)
├── internal/
│   ├── httpjson/                 # Shared JSON response & error helpers
│   ├── projects/                 # Studio project scanner (standalone + nested series), style detection, media & OS folder opener
│   └── server/                   # Modular HTTP routes, TTS engine (Gemini + Edge), memory store, SFX, subtitles, video jobs
├── frontend/                     # Vite + React + strict TypeScript + Tailwind + react-router-dom
│   └── src/
│       ├── shared/               # env.ts, configuration.ts, Axios clients, SearchableSelect, DashboardShell, types
│       └── features/             # overview, voice, video, projects, publish, facebook, youtube, memory
├── skills/
│   ├── khmer-reel-video-studio/  # 10-style zero-manual Khmer video skill + CLI renderers
│   └── khmer-slide-deck/         # Beginner-friendly Khmer slide deck skill
└── studio/
    ├── audio/                    # Saved voiceover takes
    ├── projects/                 # Generated video projects & series (e.g. cpp/part-1..9)
    ├── cartoon-shorts-kit/       # Style 9 engine (Three.js + Remotion, MIT)
    └── animation-engine/         # Style 10 engine (Python ModernGL 3D, Apache 2.0)
```

---

## 4. Bundled Skills & 10 Video Styles

Link the skills to your local AI agents (`~/.agents`, `~/.gemini`, `~/.claude`, `~/.codex`):

```bash
./install-skill.sh
```

Then prompt **`khmer-reel-video-studio`** (asks only Style + Topic at the start, then runs **ZERO-MANUAL** end-to-end: Script → Voiceover → Word Alignment → Storyboard → Render → `qa_video.py` → Deliver `video.mp4`, `captions.srt`, `thumbnail.png`, `post.txt`):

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

### Example AUTO MODE Prompts

- **Style 9 (2D Card-in-3D World):**
  ```text
  Use khmer-reel-video-studio in AUTO MODE, Style 9 (2D Card-in-3D World Cartoon).
  Topic: រឿងកំប្លែងខ្លី ២០វិនាទី — កែតែ ១ បន្ទាត់ទេ តែ Server ដាច់ទាំងអស់ (20s, 9:16).
  ```
- **Style 10 (Stylized 3D ModernGL):**
  ```text
  Use khmer-reel-video-studio in AUTO MODE, Style 10 (Stylized 3D ModernGL Cartoon).
  Topic: ព្រិលធ្លាក់ថ្ងៃ Deploy តែ Senior Dev នៅតែញញឹម (20s, 9:16).
  ```

---

## 5. Facebook Pages Auto-Scheduler Setup

Meta's Graph API lets you upload a post or 9:16 Reel right now and have Facebook automatically publish it at your scheduled time (even if your Mac/PC is turned off). **Works for Facebook Pages only** (not personal profiles or Groups).

### Step 1: Create a Meta Developer App
1. Open [Meta for Developers](https://developers.facebook.com/apps/) and click **Create App**.
2. Choose the **Other** → **Business** app type (or select the Pages use case: **"Manage everything on your Page"**).
3. Fill in an app name and create the app.
4. Copy your **App ID** and **App Secret** from **App Settings → Basic**.

> **Personal Page tip:** If you are only posting to your own Facebook Page, keep the app in **Development Mode** — you do **not** need App Review or Business Verification.

### Step 2: Generate a Short-Lived User Token
1. Open Meta's [Graph API Explorer](https://developers.facebook.com/tools/explorer/).
2. In **Meta App** (top right), select the app you just created.
3. In **User or Page**, select **User Token**.
4. Under **Permissions**, add these 3 permissions:
   - `pages_show_list`
   - `pages_read_engagement`
   - `pages_manage_posts`
5. Click **Generate Access Token**, approve your Facebook Page in the popup, and copy the **Short-Lived User Token**.

### Step 3: Exchange for a 60-Day Long-Lived User Token
Run this in your terminal (replace the 3 placeholders):

```bash
curl -G "https://graph.facebook.com/v26.0/oauth/access_token" \
  --data-urlencode "grant_type=fb_exchange_token" \
  --data-urlencode "client_id=YOUR_APP_ID" \
  --data-urlencode "client_secret=YOUR_APP_SECRET" \
  --data-urlencode "fb_exchange_token=YOUR_SHORT_LIVED_USER_TOKEN"
```

Copy the `access_token` returned in the JSON response — this is your **Long-Lived User Token** (~60 days).

### Step 4: Get `FACEBOOK_PAGE_ID` & Never-Expiring `FACEBOOK_PAGE_ACCESS_TOKEN`
Call `/me/accounts` using the **Long-Lived User Token** from Step 3:

```bash
curl -G "https://graph.facebook.com/v26.0/me/accounts" \
  --data-urlencode "fields=id,name,access_token" \
  --data-urlencode "access_token=YOUR_LONG_LIVED_USER_TOKEN"
```

You will get a JSON list of Pages you manage:

```json
{
  "data": [
    {
      "id": "123456789012345",
      "name": "Your Page Name",
      "access_token": "EAAG..."
    }
  ]
}
```

- `id` → your **`FACEBOOK_PAGE_ID`**
- `access_token` → your **never-expiring `FACEBOOK_PAGE_ACCESS_TOKEN`** *(only never-expiring when fetched using a Long-Lived User Token!)*

### Step 5: Verify & Paste into `.env`
1. *(Optional)* Paste your Page token into Meta's [Access Token Debugger](https://developers.facebook.com/tools/debug/accesstoken/) and confirm **`Expires: Never`** and scopes include `pages_manage_posts`.
2. Paste both values into `.env`:

```env
FACEBOOK_GRAPH_BASE_URL=https://graph.facebook.com
FACEBOOK_GRAPH_API_VERSION=v26.0
FACEBOOK_PAGE_ID=123456789012345
FACEBOOK_PAGE_ACCESS_TOKEN=EAAG...
```

3. Restart the studio (`python3 start_studio.py --rebuild`) and open **`http://localhost:8788/publish`**.

> **Notes:**
> - **Schedule windows:** Feed posts `10 min – 30 days` ahead; Reels `10 min – 29 days` ahead (up to 30 API-published Reels per 24 hours).
> - **Token invalidation:** Even a never-expiring Page token becomes invalid if you change your Facebook password, remove the app, or lose admin access to the Page — just repeat Steps 2–4 if that happens.

### YouTube Data API v3 Setup (`YOUTUBE_CLIENT_ID`, `YOUTUBE_CLIENT_SECRET`, `YOUTUBE_REFRESH_TOKEN`)

YouTube's Data API v3 lets you upload a 9:16 Short or regular MP4 right now as `private` with a `publishAt` timestamp, and YouTube automatically publishes it public on schedule (even if your Mac/PC is off).

#### Step 1: Enable YouTube Data API v3 in Google Cloud
1. Open [Google Cloud Console](https://console.cloud.google.com/) and create or select a project.
2. Go to **APIs & Services → Library**, search for **YouTube Data API v3**, and click **Enable**.

#### Step 2: Configure OAuth Consent Screen
1. Go to **APIs & Services → OAuth consent screen** (or **Google Auth Platform → Audience**).
2. Choose **External**, fill in an App name and your email, and save.
3. Under **Test users**, add the Google account that owns your YouTube channel.

> **7-day token tip:** While your OAuth app stays in **Testing** mode, Google expires refresh tokens after **7 days**. To keep your `YOUTUBE_REFRESH_TOKEN` working long-term, click **Publish App** (you can skip Google verification if you only authorize your own account, clicking **Advanced → Go to App (unsafe)** once during login).

#### Step 3: Create OAuth Client ID & Secret
1. Go to **APIs & Services → Credentials → Create Credentials → OAuth client ID**.
2. Application type: **Web application**.
3. Under **Authorized redirect URIs**, add:
   ```text
   https://developers.google.com/oauthplayground
   ```
4. Click **Create** and copy:
   - **Client ID** → `YOUTUBE_CLIENT_ID`
   - **Client Secret** → `YOUTUBE_CLIENT_SECRET`

#### Step 4: Get `YOUTUBE_REFRESH_TOKEN` via OAuth 2.0 Playground
1. Open [Google OAuth 2.0 Playground](https://developers.google.com/oauthplayground/).
2. Click the **Settings gear icon** (top right):
   - Check **Use your own OAuth credentials**.
   - Paste your **OAuth Client ID** and **OAuth Client secret**.
   - Make sure **Access type** is set to **Offline** (required to receive a refresh token).
3. In **Step 1 (Select & authorize APIs)** on the left, expand **YouTube Data API v3** and select:
   - `https://www.googleapis.com/auth/youtube.upload`
   - `https://www.googleapis.com/auth/youtube`
4. Click **Authorize APIs**, sign in with your YouTube channel Google account, and approve access.
5. In **Step 2**, click **Exchange authorization code for tokens**, then copy the **`refresh_token`** value.

#### Step 5: Verify & Paste into `.env`
1. *(Optional)* Test your refresh token in terminal:

```bash
curl -X POST "https://oauth2.googleapis.com/token" \
  -d "client_id=YOUR_CLIENT_ID" \
  -d "client_secret=YOUR_CLIENT_SECRET" \
  -d "refresh_token=YOUR_REFRESH_TOKEN" \
  -d "grant_type=refresh_token"
```

If it returns a JSON object containing `"access_token"`, you're ready.

2. Paste all 5 YouTube lines into `.env`:

```env
YOUTUBE_API_BASE_URL=https://www.googleapis.com
YOUTUBE_OAUTH_TOKEN_URL=https://oauth2.googleapis.com/token
YOUTUBE_CLIENT_ID=your_google_oauth_client_id.apps.googleusercontent.com
YOUTUBE_CLIENT_SECRET=GOCSPX-...
YOUTUBE_REFRESH_TOKEN=1//04...
```

3. Restart the studio (`python3 start_studio.py --rebuild`) and open **`http://localhost:8788/publish?platform=youtube`**.

> **Notes:**
> - **Shorts auto-detection:** Any vertical `9:16` MP4 ≤ 3 minutes uploaded through the API is automatically treated as a **YouTube Short**.
> - **Quota:** Default YouTube API quota is 10,000 units/day; each video upload uses ~1,600 units (~6 uploads/day on default free quota).

---

## 6. Development & Tests

```bash
# Backend unit tests & build
go test -v ./internal/projects/...
go build -o gemini-tts-studio .

# Frontend typecheck & production build
cd frontend && npm run typecheck && npm run build
```

## Credits & Licenses

- Style 9 engine adapted from MIT-licensed `WinkLore/cartoon-shorts-kit` (see `studio/cartoon-shorts-kit/LICENSE` and `NOTICE.md`).
- Style 10 engine adapted from Apache 2.0 `nocodehack/animation-engine` (see `studio/animation-engine/LICENSE` and `NOTICE`).

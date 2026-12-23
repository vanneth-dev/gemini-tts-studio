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
│       ├── shared/               # Axios clients, SearchableSelect (Select2), DashboardShell, types
│       └── features/             # overview, voice, video, projects, memory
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

## 5. Development & Tests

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

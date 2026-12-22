# Gemini TTS Studio

Lightweight local Web UI (single Go binary, zero external Go dependencies) for generating **Khmer & English voiceovers** with Google Gemini TTS, auto-synced subtitles (`.srt` / `.vtt`), procedural SFX mixing, and bundled **Agent Skills** for end-to-end Khmer reels, YouTube videos, and slide decks.

## 1. Install & Run

**Requirements:** Go `1.24+` and `ffmpeg` in your `PATH`.

### Step 1 — Install Prerequisites & Clone

**macOS:**
```bash
brew install go ffmpeg
git clone https://github.com/vanneth-dev/gemini-tts-studio.git
cd gemini-tts-studio
```

**Linux (Ubuntu / Debian):**
```bash
sudo apt update && sudo apt install -y golang-go ffmpeg
git clone https://github.com/vanneth-dev/gemini-tts-studio.git
cd gemini-tts-studio
```

### Step 2 — Configure `.env`

```bash
cp .env.example .env
```

Edit `.env` and add your Gemini API key:

```env
GEMINI_API_KEY=your_primary_key
GEMINI_API_KEY_2=your_backup_key          # optional auto-failover on 429/403
TTS_STUDIO_ROOT=.
TTS_OUTPUT_DIR=audio
TTS_VIDEO_DIR=reels
TTS_MEMORY_PATH=memory.json
TTS_PORT=8787
TTS_LOCAL_AGENT=agy                       # optional: agy | codex | claude | gemini | ollama | auto
```

### Step 3 — Install Skills (Local Agents)

```bash
./install-skill.sh                        # links skills to ~/.agents, ~/.gemini, ~/.claude, ~/.codex
# Or install globally via npx:
npx skills add vanneth-dev/gemini-tts-studio -g
```

### Step 4 — Build & Run Studio

```bash
# Build binary and start server
go build -o gemini-tts-studio . && ./gemini-tts-studio

# Or run directly without building
go run .
```

Open **http://127.0.0.1:8787** in your browser.

### Stop or Restart (if port `8787` is already in use)

```bash
# Stop existing instance on port 8787
lsof -ti:8787 | xargs kill

# Rebuild & restart
go build -o gemini-tts-studio . && ./gemini-tts-studio
```

> **Multi-machine tip:** Keep `TTS_STUDIO_ROOT=.` so relative paths (`audio`, `reels`, `memory.json`) work automatically on both macOS and Linux. Keep `.env`, `memory.json`, and `.video-template/` out of Git.

## 2. How to Use the Skills

This repo includes **2 skills** under `skills/`:

| Skill | Purpose |
| --- | --- |
| [`khmer-reel-video-studio`](skills/khmer-reel-video-studio/SKILL.md) | Full 9:16 Shorts/Reels & 16:9 YouTube videos (`video.mp4`, `captions.srt`, `thumbnail.png`, `post.txt`) |
| [`khmer-slide-deck`](skills/khmer-slide-deck/SKILL.md) | Beginner-friendly Khmer slide decks (HTML, PDF, Google Slides, or social carousels) |

### Option A — Use with Local AI Agents (Claude Code, Codex, Gemini CLI, Antigravity)

1. **Install / link the skills once** from the repo root:
   ```bash
   ./install-skill.sh
   # Or install globally via npx:
   npx skills add vanneth-dev/gemini-tts-studio -g
   ```
   *(Rerun `./install-skill.sh` if you move this folder to a new path.)*
2. **Start Gemini TTS Studio** (`./gemini-tts-studio`) so the agent can generate locked Phnom Penh Khmer voiceovers via `http://127.0.0.1:8787`.
3. **Trigger Guided Mode (2 Choices → Auto-All)** in your agent chat:
   ```text
   khmer-reel-video-studio
   ```
   - **Choice 1:** Pick a video style (`1–8`).
   - **Choice 2:** Pick a topic number (or type your own) + optional format (e.g. `លេខ 2` for `9:16`, or `លេខ 2 16:9 5m` for YouTube).
   - **Auto-All:** Runs Script → Phnom Penh Khmer Voiceover → Lip-Sync → Visuals → Render → Sync QA (`<= 60ms`) → Final deliverables in `reels/<topic-slug>/output/`.

### Option B — Use with Web Chatbots (Gemini Web, ChatGPT, Claude.ai)

1. **Copy `SKILL.md` to your clipboard** using any of these 3 methods:
   - Run `./install-skill.sh --clip`
   - Click **Copy Skill** in the Web UI's **1-Click Full Video** header
   - Or without cloning:
     ```bash
     # macOS
     curl -fsSL https://raw.githubusercontent.com/vanneth-dev/gemini-tts-studio/main/skills/khmer-reel-video-studio/SKILL.md | pbcopy
     # Linux (xclip)
     curl -fsSL https://raw.githubusercontent.com/vanneth-dev/gemini-tts-studio/main/skills/khmer-reel-video-studio/SKILL.md | xclip -selection clipboard
     ```
2. **Paste or upload `SKILL.md`** into your chat and send a 1-line prompt below.

### Ready-to-Use Prompts

- **Guided 2-Choice Mode:** `khmer-reel-video-studio`
- **Style 1 (Story Stick-Cartoon):** `ប្រើ khmer-reel-video-studio (Style 1: Story Stick-Cartoon, 9:16, 45s) អំពី៖ [ប្រធានបទ]`
- **Style 2 (2D Bold Vector Desk-Stage):** `ប្រើ khmer-reel-video-studio (Style 2: 2D Bold Vector Desk-Stage, 9:16, 45s) អំពី៖ [ប្រធានបទ]`
- **Style 4 (YouTube Coding Tutorial `16:9`):** `ប្រើ khmer-reel-video-studio (Style 4: Coding Tutorial, 16:9, 5m) អំពី៖ [ប្រធានបទ]`
- **Style 7 (Chibi Story Stick-Cartoon):** `ប្រើ khmer-reel-video-studio (Style 7: Chibi Story Stick-Cartoon, 9:16, 45s) អំពី៖ [ប្រធានបទ]`
- **From Existing Voiceover:** `Make a 9:16 Reel video from this voiceover (60s).`
- **Khmer Slides:** `ប្រើ khmer-slide-deck ធ្វើស្លាយភាសាខ្មែរសម្រាប់អ្នកថ្មី (8–10 slides) អំពី៖ [ប្រធានបទ]`

See [`skills/README.md`](skills/README.md) for more copyable Khmer prompts.

### All 8 Video Styles (`khmer-reel-video-studio`)

| # | Style | Reference |
| --- | --- | --- |
| **1** | **Story Stick-Cartoon / Stickman** (*Timeless Moments* or Whiteboard) | [`stickman-animation.md`](skills/khmer-reel-video-studio/references/stickman-animation.md) |
| **2** | **2D Story / Bold Vector Desk-Stage / Paper Cutout / What-If** | [`2d-story-video.md`](skills/khmer-reel-video-studio/references/2d-story-video.md) |
| **3** | **3D Pixar Keyframes & Code 3D** (Cocoa / SceneKit / Three.js) | [`pixar-keyframes-motion.md`](skills/khmer-reel-video-studio/references/pixar-keyframes-motion.md) |
| **4** | **Coding Tutorial, UI/UX Comparison & AI News** | [`visual-production.md`](skills/khmer-reel-video-studio/references/visual-production.md) |
| **5** | **Camera / YouTuber Presenter & Footage Editing** | [`camera-production.md`](skills/khmer-reel-video-studio/references/camera-production.md) |
| **6** | **Gemini Omni Video** (natural hands, acting, physics) | [`khmer-omni-video.md`](skills/khmer-reel-video-studio/references/khmer-omni-video.md) |
| **7** | **Chibi Story Stick-Cartoon** (Flat 2D Chibi dev + full-bleed Story Stick-Cartoon animation) | [`chibi-story-cartoon.md`](skills/khmer-reel-video-studio/references/chibi-story-cartoon.md) |
| **8** | **Khmer Voice Only + SRT** | Built-in Step 2 + sync alignment |

## 3. Core Studio Features

- **Native Phnom Penh Khmer Voiceover:** Defaults to `Charon` (`gemini-3.8-flash-tts`) with the **Khmer Phnom Penh Funny Bro** preset, 8 Gemini voices (`Charon`, `Orus`, `Puck`, `Kore`, `Fenrir`, `Aoede`, `Zephyr`, `Leda`), and pitch-preserving speed (`0.80x`–`1.35x`). All presets live in `config.go`.
- **Auto Synced Subtitles (`.srt` & `.vtt`):** Aligned directly to WAV speech bounds (`subtitles.go`) with live preview and 1-click download/copy.
- **Procedural SFX Mixer (`sfx.go`):** Peak-normalized effects (Pop, Command Click, Whoosh, Game Coin, Warning Boom, Comedy Pop, Outro Chime) with voice micro-ducking and Subtle / Balanced / Punchy presets.
- **Local AI Script Polish & Self-Learning (`agent.go`, `memory.json`):** Uses your local CLI (`agy`, `codex`, `claude`, `gemini`, `ollama`) for **AI Improve Script** and **Rate & Teach Agent** without using Google API quota.
- **Per-Generation Output Folders:**

```text
audio/<name>/
├── <name>.mp3
├── <name>.wav
├── <name>.srt
└── <name>.vtt
```

## 4. Project Layout

```text
gemini-tts-studio/
├── main.go / config.go / agent.go / sfx.go / subtitles.go   # Go server & audio/CC/SFX engine
├── web/                                                     # Local Web UI
├── install-skill.sh                                         # Links or copies skills for agents & web chat
├── skills/
│   ├── khmer-reel-video-studio/                             # Unified Khmer video skill (Styles 1–8)
│   └── khmer-slide-deck/                                    # Khmer slide deck skill
├── audio/                                                   # Generated voiceovers
├── reels/                                                   # Rendered video projects
└── .video-template/                                         # Private learnings & avatar assets (gitignored)
```

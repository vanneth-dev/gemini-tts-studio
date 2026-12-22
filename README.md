# Gemini TTS Studio

Lightweight local Web UI (single Go binary, zero external Go dependencies) for generating **Khmer & English voiceovers** with Google Gemini TTS, auto-synced subtitles (`.srt` / `.vtt`), procedural SFX mixing, and bundled **Agent Skills** for end-to-end Khmer reels, YouTube videos, and slide decks.

## Quick Start

**Requirements:** Go `1.24+` and `ffmpeg` in your `PATH`.

### macOS

```bash
brew install go ffmpeg
git clone https://github.com/vanneth-dev/gemini-tts-studio.git
cd gemini-tts-studio
cp .env.example .env   # add your GEMINI_API_KEY
go build -o gemini-tts-studio . && ./gemini-tts-studio
```

### Linux (Ubuntu / Debian)

```bash
sudo apt update && sudo apt install -y golang-go ffmpeg
git clone https://github.com/vanneth-dev/gemini-tts-studio.git
cd gemini-tts-studio
cp .env.example .env   # add your GEMINI_API_KEY
go build -o gemini-tts-studio . && ./gemini-tts-studio
```

Open **http://127.0.0.1:8787** in your browser.  
Rebuild after code edits with `go build -o gemini-tts-studio .`, or run directly with `go run .`.

## Configuration (`.env`)

Copy `.env.example` to `.env` and set your API key:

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

- **Multi-machine portability:** Keep `TTS_STUDIO_ROOT=.` so relative paths (`audio`, `reels`, `memory.json`) resolve cleanly per checkout. `~/` expands automatically on both macOS (`/Users/<you>`) and Linux (`/home/<you>`). Restart Studio after changing `.env`.
- **Private vs. shared files:** Keep personal media, `.video-template/` (`learnings.json`, `voice_learnings.json`, `avatar-pack/`), and `memory.json` out of Git and out of `skills/`.
- **Centralized presets:** All models, voices, and delivery style presets live in `config.go`.

## Features

- **Native Phnom Penh Khmer Voiceover:** Defaults to `Charon` (`gemini-3.8-flash-tts`) with the **Khmer Phnom Penh Funny Bro** preset for natural non-tonal Cambodian delivery. Supports 8 Gemini voices (`Charon`, `Orus`, `Puck`, `Kore`, `Fenrir`, `Aoede`, `Zephyr`, `Leda`) and pitch-preserving speed (`0.80x`–`1.35x`).
- **Auto Synced Subtitles (`.srt` & `.vtt`):** Aligned directly to WAV speech boundaries (`subtitles.go`) with live preview and 1-click download/copy.
- **Procedural SFX Mixer (`sfx.go`):** Peak-normalized sound effects (Pop, Command Click, Whoosh, Game Coin, Warning Boom, Comedy Pop, Outro Chime) with smooth voice micro-ducking and **Subtle (-10 dB)** / **Balanced (-6 dB)** / **Punchy (-2.5 dB)** levels.
- **Local AI Script Polish & Self-Learning (`agent.go`, `memory.json`):** Auto-detects local CLIs (`agy`, `codex`, `claude`, `gemini`, `ollama`) for **AI Improve Script** and **Rate & Teach Agent** without consuming Google API quota.
- **Organized Output Library:** Built-in player, safe delete confirmation, and per-generation folders:

```text
audio/<name>/
├── <name>.mp3
├── <name>.wav
├── <name>.srt
└── <name>.vtt
```

## Bundled Agent Skills

Start with [copyable Khmer prompts](skills/README.md) or load either skill directly:

| Skill | What It Builds |
| --- | --- |
| [`khmer-reel-video-studio`](skills/khmer-reel-video-studio/SKILL.md) | End-to-end 9:16 Shorts/Reels and 16:9 YouTube videos (`output/video.mp4`, `captions.srt`, `thumbnail.png`, `post.txt`) |
| [`khmer-slide-deck`](skills/khmer-slide-deck/SKILL.md) | Beginner-friendly Khmer slide decks (Dark Tech or Light Neutral) for HTML, PDF, Google Slides, or social carousels |

### Video Styles in `khmer-reel-video-studio`

| # | Style | Reference |
| --- | --- | --- |
| **1** | **Story Stick-Cartoon / Stickman** (*Timeless Moments* or Whiteboard) | [`stickman-animation.md`](skills/khmer-reel-video-studio/references/stickman-animation.md) |
| **2** | **2D Story / Bold Vector / Paper Cutout / What-If** | [`2d-story-video.md`](skills/khmer-reel-video-studio/references/2d-story-video.md) |
| **3** | **3D Pixar Keyframes & Code 3D** (Cocoa / SceneKit / Three.js) | [`pixar-keyframes-motion.md`](skills/khmer-reel-video-studio/references/pixar-keyframes-motion.md) |
| **4** | **Coding Tutorial, UI/UX Comparison & AI News** | [`visual-production.md`](skills/khmer-reel-video-studio/references/visual-production.md) |
| **5** | **Camera / YouTuber Presenter & Footage Editing** | [`camera-production.md`](skills/khmer-reel-video-studio/references/camera-production.md) |
| **6** | **Gemini Omni Video** (natural hands, acting, physics) | [`khmer-omni-video.md`](skills/khmer-reel-video-studio/references/khmer-omni-video.md) |
| **7** | **Chibi Story Stick-Cartoon** (Flat 2D Chibi dev + full-bleed Story Stick-Cartoon animation) | [`chibi-story-cartoon.md`](skills/khmer-reel-video-studio/references/chibi-story-cartoon.md) |
| **8** | **Khmer Voice Only + SRT** | Built-in Step 2 + sync alignment |

See [`RENDER.md`](skills/khmer-reel-video-studio/RENDER.md) for reproducing the Database Index reel and [`camera-production.md`](skills/khmer-reel-video-studio/references/camera-production.md#3d-renderer-selection-and-handoff) for 3D Veo/Blender handoff workflows.

### Install or Copy Skills

```bash
# Install globally via npx
npx skills add vanneth-dev/gemini-tts-studio -g

# Link this local checkout to local agents (~/.agents, ~/.gemini, ~/.claude, ~/.codex)
./install-skill.sh

# Copy SKILL.md to clipboard for ChatGPT, Claude.ai, or Gemini Web
./install-skill.sh --clip
```

Without cloning:

```bash
# macOS
curl -fsSL https://raw.githubusercontent.com/vanneth-dev/gemini-tts-studio/main/skills/khmer-reel-video-studio/SKILL.md | pbcopy

# Linux (xclip)
curl -fsSL https://raw.githubusercontent.com/vanneth-dev/gemini-tts-studio/main/skills/khmer-reel-video-studio/SKILL.md | xclip -selection clipboard
```

You can also click **Copy Skill** in the Web UI's **1-Click Full Video** header.

### Example 1-Line Prompts

- **Guided Mode (2 choices → Auto-All):** `"$khmer-reel-video-studio"`
- **Chibi Story Stick-Cartoon:** `"Make a 60s Chibi Story Stick-Cartoon reel about running git blame and finding my own code."`
- **Story Stick-Cartoon:** `"Make a 30-second Khmer Stick Cartoon about a market vendor chasing a receipt blown away by a fan."`
- **Tech Tutorial Reel:** `"Make a full Khmer tech Reel video about Docker basics (60s)."`
- **From Existing Voiceover:** `"Make a 9:16 Reel video from this voiceover (60s)."`

## Project Layout

```text
gemini-tts-studio/
├── main.go / config.go / agent.go / sfx.go / subtitles.go   # Go server & audio/CC/SFX engine
├── web/                                                     # Local Web UI assets
├── skills/
│   ├── khmer-reel-video-studio/                             # Unified Khmer video skill (Styles 1–8)
│   └── khmer-slide-deck/                                    # Khmer slide deck skill
├── audio/                                                   # Generated voiceovers (per-take folders)
├── reels/                                                   # Local video projects
└── .video-template/                                         # Private learnings & avatar assets (gitignored)
```

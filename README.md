# Gemini TTS Studio

Lightweight local Web UI (single Go binary, zero external Go dependencies) for generating Khmer & English voiceovers with **Google Gemini TTS**, saving each generation into its own organized folder (`.mp3`, `.wav`, `.srt`, `.vtt`)—plus bundled **Agent Skills** for 1-prompt Remotion motion-graphics videos.

## Installation & Quick Start

Requirements: **Go 1.24+** and **ffmpeg** in your `PATH`.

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

Then open **http://127.0.0.1:8787** in your browser.

> Rebuild after code edits with `go build -o gemini-tts-studio .`, or run directly with `go run .`.

---

## Configuration (`.env`)

Edit `.env` in the project folder (see `.env.example`):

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

Start Studio from the checkout on each PC. Keep `TTS_STUDIO_ROOT=.` to use that checkout or set the path to another complete checkout. Relative audio, video and memory paths resolve under that root. Absolute paths and `~/` overrides still take precedence, so replace old machine-specific paths with the relative settings above. Restart the app after changing settings.

Each PC keeps its own settings and files. The shared `.video-template/` folder holds `learnings.json`, `voice_learnings.json`, the original avatar images and `avatar-pack/`. Back up these private folders and `memory.json` separately from Git. Keep personal media out of `skills/`, which is shared.

- **Cross-platform output path:** `~/...` resolves to `/Users/<you>/...` on **macOS** and `/home/<you>/...` on **Linux** (and auto-converts `/home/...` <-> `/Users/...` if copied between machines).
- **Per-generation folders:** Every generation creates its own subfolder:
  ```text
  <TTS_OUTPUT_DIR>/<filename>/
  ├── <filename>.mp3
  ├── <filename>.wav
  ├── <filename>.srt
  └── <filename>.vtt
  ```
- **Local AI Agents (No Google API needed for Improve / Learn):** Auto-detects installed local CLIs (`agy`, `codex`, `claude`, `gemini`, `ollama`) for **AI Improve Script** and **Rate & Teach Agent**.
- All models, voices, and style presets are centralized in `config.go`.

---

## Khmer video and slide skills

Start with the [copyable Khmer prompts](skills/README.md) or upload either linked `SKILL.md` to a web chat.

- [khmer-reel-video-studio](skills/khmer-reel-video-studio/SKILL.md) turns a topic, script or recording into a narrated reel. Try **Khmer Stick Cartoon** for general 2D stories. Optional local renders include `output/reel.mp4`, `captions.srt`, `thumbnail.png` and `post.txt`.
- [khmer-slide-deck](skills/khmer-slide-deck/SKILL.md) turns a topic, finished project or reel into beginner-friendly Khmer slides. Choose Dark Tech or Light Neutral for HTML, PDF, Google Slides or a social carousel.

Both skills choose tools by output quality. They use hosted tools alone when equally good or better, and automatically use local tools for steps that benefit from them.

Start with `$khmer-reel-video-studio` or `$khmer-slide-deck` for Guided Mode. New narration defaults to Charon on `gemini-3.8-flash-tts` with a native, non-tonal Phnom Penh Khmer accent. The Studio video button uses the selected settings in automatic mode. See the [renderer guide](skills/khmer-reel-video-studio/RENDER.md) to reproduce the Database Index reel.

For 3D shots, options include Veo 3.1 in Gemini and Antigravity, and Claude Code with 3D-Agent and Blender for precise camera moves and developer stories. These integrations require separate access. [See the renderer workflow](skills/khmer-reel-video-studio/references/camera-production.md#3d-renderer-selection-and-handoff) for silent vertical clips, Remotion and the Go/FFmpeg voice and caption pipeline.

### 1. Easy 1-Command Install or Copy

- **Install globally (via `npx`):**
  ```bash
  npx skills add vanneth-dev/gemini-tts-studio -g
  ```
- **Link each PC’s checkout to its local agents** (`~/.agents`, `~/.gemini`, `~/.claude`, `~/.codex`):
  ```bash
  ./install-skill.sh          # rerun from the new checkout if you move it
  ```
  The installer links directly to this copy of the source and archives old installations in `.video-template/archive/agents/`. Git syncs committed source only. Transfer private media and learning files separately if you want the same data on another PC.
- **1-Command Copy `SKILL.md` to Clipboard** (for **ChatGPT**, **Claude.ai**, **Gemini Web**):
  ```bash
  ./install-skill.sh --clip
  ```
  Or without cloning the repo:
  ```bash
  # macOS
  curl -fsSL https://raw.githubusercontent.com/vanneth-dev/gemini-tts-studio/main/skills/khmer-reel-video-studio/SKILL.md | pbcopy
  # Linux (xclip)
  curl -fsSL https://raw.githubusercontent.com/vanneth-dev/gemini-tts-studio/main/skills/khmer-reel-video-studio/SKILL.md | xclip -selection clipboard
  ```
- **In the Web UI:** Click the **Copy Skill** button in the **1-Click Full Video** header to copy `SKILL.md` in one click.

### 2. How to Use It (1-Line Prompts)

- **Khmer Stick Cartoon**
  > Make a 30-second Khmer Stick Cartoon about a market vendor chasing a receipt blown away by a fan.
- **1-Prompt Full Video (Topic -> Script -> Voiceover -> Video + SFX):**
  > *"Make a full Khmer tech Reel video about Docker basics (60s)"*
- **Already have `voiceover.mp3` + `captions.srt` in a folder:**
  > *"Make a 9:16 Reel video from this voiceover (60s)"*
- **No files or topic yet:**
  > *"Make a full Khmer video"* *(choose a topic type, then pick from 5–10 Khmer ideas and recommended settings in one reply)*

---

## Features

- **Local AI Agent Improve & Self-Learning (`agent.go`, `memory.json`):**
  - **AI Improve Script** polishes your Style Prompt & Khmer/English script using your local AI CLI (`agy`, `codex`, `claude`, `gemini`, `ollama`) and learned rules—without spending Google API quota.
  - Rate any voiceover (**Good** / **Needs Fix**) and click **Learn** to distill reusable rules & pronunciation fixes into `memory.json`.
- **Auto Sound Effects (SFX) Mixer (`sfx.go`):**
  - Peak-normalized procedural SFX (**Pop**, **Command Click**, **Transition Whoosh**, **Game Coin**, **Warning Boom**, **Comedy Pop**, **Outro Chime**) with smooth voice micro-ducking and **Subtle (-10 dB) / Balanced (-6 dB) / Punchy (-2.5 dB)** controls.
- **Auto CC / Subtitles (`.srt` & `.vtt`):**
  - Synced to WAV speech bounds with live CC preview + 1-click **Download SRT**, **Download VTT**, and **Copy CC**.
- **Khmer Phnom Penh Default Preset:** Defaults to `Charon` with the **Khmer Phnom Penh Funny Bro** style preset for authentic non-tonal Cambodian Khmer delivery.
- **8 Gemini voices** (`Charon`, `Orus`, `Puck`, `Kore`, `Fenrir`, `Aoede`, `Zephyr`, `Leda`) + pitch-preserving **Speed (`0.80x`–`1.35x`)** via `ffmpeg`.
- **Built-in audio player & file library** with per-generation folders, MP3/WAV/SRT/VTT downloads, and safe delete confirmation.

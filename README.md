# Gemini TTS Studio

Lightweight local Web UI (single Go binary, zero external Go dependencies) for generating Khmer & English voiceovers with **Google Gemini TTS** and saving `.mp3` + `.wav` directly to your output folder.

## Quick Start

### 1. Run immediately (pre-built binary)
```bash
cd /home/vanneth-tak/Development/gemini-tts-studio
./gemini-tts-studio
```
Then open **http://127.0.0.1:8787** in your browser.

### 2. Or run / rebuild from source
Requirements: **Go 1.24+** and **ffmpeg** in your `PATH`.

```bash
cd /home/vanneth-tak/Development/gemini-tts-studio
go run .
```

Rebuild the standalone binary after edits:
```bash
go build -o gemini-tts-studio .
```

## Configuration (`.env`)

Edit `.env` in this folder (see `.env.example`):

```env
GEMINI_API_KEY=your_primary_key
GEMINI_API_KEY_2=your_backup_key   # optional auto-failover on 429/403
TTS_OUTPUT_DIR=~/TeleDrive         # macOS: /Users/<you>/TeleDrive | Linux: /home/<you>/TeleDrive
TTS_PORT=8787
```

- **Cross-platform output path:** `~/TeleDrive` (or leaving `TTS_OUTPUT_DIR` blank) automatically resolves to `/Users/<your-username>/TeleDrive` on **macOS** and `/home/<your-username>/TeleDrive` on **Linux**. Even if you copy a Linux `/home/...` path in `.env` onto a Mac, it auto-converts to `/Users/<your-username>/...`.
- **Running on macOS:**
  ```bash
  brew install go ffmpeg
  git clone https://github.com/vanneth-dev/gemini-tts-studio.git
  cd gemini-tts-studio
  cp .env.example .env   # add your GEMINI_API_KEY
  go build -o gemini-tts-studio . && ./gemini-tts-studio
  ```
- All models, voices, and style presets are centralized in `config.go`.
- You can also override the API key per request under **Optional: API Key Override** in the Web UI.

## Features
- **Self-Learning AI Agent (`memory.json`):**
  - Rate any generated voiceover (**Good** / **Needs Fix**) and add a note (e.g. *"slower on English commands"* or *"bigger pause before jokes"*).
  - Click **Learn** and the built-in Gemini Flash agent distills reusable rules + pronunciation fixes into `memory.json` and upgrades your Style Prompt automatically.
  - **Auto-apply learned rules** automatically applies your active rules and pronunciation fixes to every new generation.
  - **AI Improve Script** polishes your Style Prompt & Khmer/English script using your learned memory *before* generating audio.
- **Auto Sound Effects (SFX) Mixer (`sfx.go`):**
  - Automatically synthesizes and mixes copyright-free studio SFX (**Pop**, **Command Click**, **Transition Whoosh**, **Game Coin**, **Warning Boom**, **Comedy Pop**, **Outro Sparkle**) right onto the voiceover timeline using your subtitle cues—with cooldown spacing and **Subtle / Balanced / Punchy** volume control.
- **Auto CC / Subtitles (`.srt` & `.vtt`):**
  - Automatically generates Reels-friendly Khmer/English `.srt` (CapCut / Premiere / YouTube / Facebook Reels) and `.vtt` subtitles synced to the generated WAV speech bounds.
  - Live CC preview box synced to playback + 1-click **Download SRT**, **Download VTT**, and **Copy CC** buttons.
- **Style presets** for Khmer tech tutorials & Facebook Reels (or custom prompt)
- **8 Gemini voices** (`Puck`, `Kore`, `Fenrir`, `Charon`, `Aoede`, `Zephyr`, `Orus`, `Leda`)
- **Speed adjustment** (`0.80x`–`1.35x`, pitch-preserving via `ffmpeg`)
- **Clean Timestamps** button to strip `[0:00 - ...]` headers and `->` arrows
- **Built-in audio player & file library** with per-generation folders (`<TTS_OUTPUT_DIR>/<filename>/`), MP3/WAV/SRT/VTT downloads, and safe delete confirmation

## Agent Skills (1-Prompt Video & Voiceover Automation)

This repo bundles two Agent Skills in `skills/` for Antigravity, Claude Code, and Codex:
- **`khmer-reel-video-studio`**: 1-prompt full pipeline (Topic -> TTS-clean Khmer/English script -> Gemini TTS Studio `Charon` dry voiceover -> custom Remotion motion video + synced CC + frame-locked SFX).
- **`auto-voiceover-motion-video`**: Turn any `voiceover.mp3` + optional `captions.srt` into a 100% custom-animated Remotion `.mp4` with frame-locked SFX and synced subtitles.

### 1. Easy 1-Command Install

Install both skills globally on any Mac/Linux machine:
```bash
npx skills add vanneth-dev/gemini-tts-studio -g
```

Or install a single skill:
```bash
npx skills add vanneth-dev/gemini-tts-studio --skill khmer-reel-video-studio -g
npx skills add vanneth-dev/gemini-tts-studio --skill auto-voiceover-motion-video -g
```

### 2. How to Use Them (1-Line Prompts)

- **1-Prompt Full Video (Topic -> Script -> Voiceover -> Video + SFX):**
  > *"Make a full Khmer tech Reel video about Docker basics (80s)"*
- **Already have `voiceover.mp3` + `captions.srt` in a folder:**
  > *"Make a 9:16 Reel video from this voiceover (80s)"*
- **No files attached yet:**
  > *"Make a video from voiceover"* *(the skill will automatically ask you for topic, format, length, and voiceover)*

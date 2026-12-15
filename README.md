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
TTS_OUTPUT_DIR=~/TeleDrive/GeminiTTS      # macOS: /Users/<you>/... | Linux: /home/<you>/...
TTS_PORT=8787
TTS_LOCAL_AGENT=agy                       # optional: agy | codex | claude | gemini | ollama | auto
```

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

# Khmer Video & Slide Skills — How to Install & Use

Only **2 skills** to manage — clean, unified, and ready for local agents or web chatbots:

| Skill | Use For |
| --- | --- |
| [`khmer-reel-video-studio`](khmer-reel-video-studio/SKILL.md) | **All Khmer Videos** (`9:16` Shorts/Reels, `16:9` YouTube, `1:1`/`4:5` Feed) — Story Stick-Cartoon, 2D Bold Vector Desk-Stage, Chibi Story Stick-Cartoon, Paper Cutout `បែបក្រដាស`, 3D Pixar, Coding/Tech/AI News, Camera/Footage Editing, Gemini Omni, and Khmer Voice Only |
| [`khmer-slide-deck`](khmer-slide-deck/SKILL.md) | **Beginner Khmer Slides** (`សម្រាប់អ្នកថ្មី`) — HTML, PDF, PPTX, Google Slides, or social carousels |

## 1. How to Install & Run

### Option A — Local AI Agents (Claude Code, Codex, Gemini CLI, Antigravity)

1. **Link both skills once** from the `gemini-tts-studio` root folder:
   ```bash
   ./install-skill.sh
   # Or install globally via npx:
   npx skills add vanneth-dev/gemini-tts-studio -g
   ```
   *(Rerun `./install-skill.sh` if you move the repo to another path.)*
2. **Start Gemini TTS Studio** so the skill can generate native Phnom Penh Khmer voiceovers locally:
   ```bash
   go build -o gemini-tts-studio . && ./gemini-tts-studio
   # Runs at http://127.0.0.1:8787
   ```
3. **Run in your agent chat** by typing `khmer-reel-video-studio` or `khmer-slide-deck`.

### Option B — Web Chatbots (Gemini Web, ChatGPT, Claude.ai)

1. **Copy `SKILL.md` to your clipboard:**
   ```bash
   ./install-skill.sh --clip khmer-reel-video-studio
   # Or click "Copy Skill" inside the Web UI at http://127.0.0.1:8787
   ```
2. **Paste or upload `SKILL.md`** into your web chat and send any prompt below.

## 2. How to Use (Guided 2-Choice Mode → Auto-All)

Type this in any chat:

```text
khmer-reel-video-studio
```

1. **Choice 1:** Pick your video style (`1–8`).
2. **Choice 2:** Pick a topic number (or type your own) + format (e.g. `លេខ 2` for `9:16`, or `លេខ 2 16:9 5m` for YouTube).
3. **Auto-All:** Runs automatically end-to-end (Script → Phnom Penh Khmer Voiceover → Vowel Lip-Sync → Visuals → Render → Mandatory `verify_sync.py` Sync QA `<= 60ms` → Final `output/video.mp4`, `captions.srt`, `thumbnail.png`, `post.txt`).

## 3. All 8 Styles Inside `khmer-reel-video-studio`

| # | Style | What It Looks Like (Simple) |
| --- | --- | --- |
| **1** | **Story Stick-Cartoon / Stickman** | Round ivory face, hair, colored outfit, stick arms/legs (*Timeless Moments* style) OR classic whiteboard stickman (`scripts/render_stickman.py`) |
| **2** | **2D Story / Bold Vector Desk-Stage / Paper Cutout** | Flat 2D Vector Desk-Stage (dark top HUD + live laptop + bottom progress bar), Paper Cutout (`បែបក្រដាស`), Layered Parallax 2D, or What-If 2D-in-3D |
| **3** | **3D Pixar Story (Local)** | Character-locked 3D Pixar keyframes + Cocoa motion, or Swift SceneKit / Three.js |
| **4** | **Coding / UI-UX / AI News** | Crisp code terminal, bento diagrams, real UI screenshots, live-verified stats |
| **5** | **Camera / YouTuber / Edit Footage** | Presenter video, editing your own recordings (keeps original voice), short films, product ads |
| **6** | **Gemini Omni Video** | Cloud AI video (`gemini.google.com` or Omni API) for realistic hands, fluid body acting, water/fire/physics |
| **7** | **Chibi Story Stick-Cartoon** | Flat 2D Vector Chibi dev + optional laptop/action-pill props inside full-bleed multi-scene Story Stick-Cartoon animation (`scripts/render_chibi_story.py`) |
| **8** | **Khmer Voice Only** | Dry single-take Phnom Penh Khmer voiceover (`gemini-3.8-flash-tts`, `Charon`) + aligned `.srt` |

## 4. Quick Copy-Paste Prompts

### Start Guided Mode

```text
khmer-reel-video-studio
```

### Direct Style Prompts (Skip Choice 1)

- **Story Stick-Cartoon (Style 1):** `ប្រើ khmer-reel-video-studio (Style 1: Story Stick-Cartoon, 9:16, 45s) អំពី៖ [ប្រធានបទ]`
- **2D Bold Vector Desk-Stage (Style 2):** `ប្រើ khmer-reel-video-studio (Style 2: 2D Bold Vector Desk-Stage, 9:16, 45s) អំពី៖ [ប្រធានបទ]`
- **Paper Cutout (Style 2):** `ប្រើ khmer-reel-video-studio (Style 2: បែបក្រដាស, 9:16, 45s) អំពី៖ [ប្រធានបទ]`
- **YouTube Coding Tutorial (Style 4, `16:9`):** `ប្រើ khmer-reel-video-studio (Style 4: Coding Tutorial, 16:9, 5m) អំពី៖ [ប្រធានបទ]`
- **Gemini Omni (Style 6, Hands / Physics):** `ប្រើ khmer-reel-video-studio (Style 6: Gemini Omni, 9:16, 45s) អំពី៖ [ប្រធានបទ]`
- **Chibi Story Stick-Cartoon (Style 7):** `ប្រើ khmer-reel-video-studio (Style 7: Chibi Story Stick-Cartoon, 9:16, 45s) អំពី៖ [ប្រធានបទ]`
- **From Existing Voiceover:** `ប្រើ khmer-reel-video-studio ធ្វើវីដេអូ 9:16 ពីសំឡេងដែលមានស្រាប់នេះ (Style 7: Chibi Story Stick-Cartoon)`
- **Beginner Khmer Slides:** `ប្រើ khmer-slide-deck ធ្វើស្លាយភាសាខ្មែរសម្រាប់អ្នកថ្មី (8–10 slides) អំពី៖ [ប្រធានបទ]`

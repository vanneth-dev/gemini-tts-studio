# Khmer Video & Slide Skills — Easy Guide

Only **2 skills** to manage — super clean and easy to control:

| Skill | Use For |
| --- | --- |
| **`khmer-reel-video-studio`** | **All Khmer Videos** (`9:16` Shorts/Reels, `16:9` YouTube, `1:1`/`4:5` Feed) — Story Stick-Cartoon, 2D Bold Vector Desk-Stage, Chibi Story Stick-Cartoon, Paper Cutout `បែបក្រដាស`, 3D Pixar, Coding/Tech/AI News, Camera/Footage Editing, Gemini Omni, and Khmer Voice Only |
| **`khmer-slide-deck`** | **Beginner Khmer Slides** (`សម្រាប់អ្នកថ្មី`) — HTML, PDF, PPTX, Google Slides, carousels |

## Easiest Way (1 Prompt → 2 Choices → Auto-All)

Type this in any chat:

```text
khmer-reel-video-studio
```

1. **Choice 1:** Pick your video style (`1–8`).
2. **Choice 2:** Pick a topic number (or type your own) + format (e.g. `លេខ 2` for `9:16`, or `លេខ 2 16:9 5m` for YouTube).
3. **Auto-All:** Runs automatically end-to-end (Script → Phnom Penh Khmer Voiceover → Vowel Lip-Sync → Visuals → Render → Mandatory `verify_sync.py` Sync QA `<= 60ms` → Final `MP4` + `SRT` + `thumbnail.png` + `post.txt`).

## All 8 Styles Inside `khmer-reel-video-studio`

| # | Style | What It Looks Like (Simple) |
| --- | --- | --- |
| **1** | **Story Stick-Cartoon / Stickman** | Big round ivory face, hair, colored outfit, stick arms/legs (*Timeless Moments* style) OR classic whiteboard stickman (`scripts/render_stickman.py`) |
| **2** | **2D Story / Bold Vector Desk-Stage / Paper Cutout** | Flat 2D Vector Desk-Stage (dark top HUD + live laptop + bottom progress bar), Paper Cutout (`បែបក្រដាស`), Layered Parallax 2D, or What-If 2D-in-3D |
| **3** | **3D Pixar Story (Local)** | Character-locked 3D Pixar keyframes + Cocoa motion, or Swift SceneKit / Three.js |
| **4** | **Coding / UI-UX / AI News** | Crisp code terminal, bento diagrams, real UI screenshots, live-verified stats |
| **5** | **Camera / YouTuber / Edit Footage** | Presenter video, editing your own recordings (keeps original voice), short films, product ads |
| **6** | **Gemini Omni Video** | Cloud AI video (`gemini.google.com` or Omni API) for realistic hands, fluid body acting, water/fire/physics |
| **7** | **Chibi Story Stick-Cartoon** | Flat 2D Vector Chibi dev + optional laptop/action-pill props inside full-bleed multi-scene Story Stick-Cartoon animation (`scripts/render_chibi_story.py`) |
| **8** | **Khmer Voice Only** | Dry single-take Phnom Penh Khmer voiceover (`gemini-3.8-flash-tts`, `Charon`) + aligned `.srt` |

## Quick Copy-Paste Prompts

### Start Guided 2-Choice Mode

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
- **Beginner Khmer Slides:** `ប្រើ khmer-slide-deck ធ្វើស្លាយភាសាខ្មែរសម្រាប់អ្នកថ្មី (8–10 slides) អំពី៖ [ប្រធានបទ]`

## Install / Update Both Skills

```bash
./install-skill.sh
```

Copy a skill for Web Chatbots (ChatGPT / Claude / Gemini Web):

```bash
./install-skill.sh --clip khmer-reel-video-studio
```

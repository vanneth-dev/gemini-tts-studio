---
name: khmer-tech-coding-reel
description: Create Khmer coding tutorial, system design, UI/UX tool comparison, and AI/tech news myth-busting videos (both 9:16 Shorts/Reels and 16:9 YouTube tutorials @ 30fps) with 100% live fact verification, crisp code terminals, bento diagrams, real UI screenshots, downloaded Devicon/3D icons, native Phnom Penh Khmer voiceover, and synced karaoke captions. Use whenever the user asks for a coding video/reel, tech tutorial, UI/UX comparison, AI news, or myth-busting Khmer video.
---

# Khmer Tech, Coding & UI/UX Reel (`khmer-tech-coding-reel`)

Focused production workflow for crisp, high-retention Khmer tech & coding videos — supports **Vertical Shorts/Reels (`9:16`, `1080×1920`)** and **Horizontal YouTube Tutorials (`16:9`, `1920×1080`)** at `30 fps`, using the shared Gemini TTS Studio core (`$CORE = $STUDIO/skills/khmer-reel-video-studio`).

## 1. Visual Kits & Renderers
| Topic Type | Visual Kit & Engine | Reference |
| --- | --- | --- |
| **Coding / System Design / Bug Trace / API** | Tech Terminal / Whiteboard + downloaded Devicon/3D icons via Cocoa (`$CORE/RENDER.md`, `$CORE/scripts/render.py`, `scene.m`) or Remotion 2D | `$CORE/references/visual-production.md` |
| **UI/UX / SaaS / Tool Comparison** | Real UI screenshots inside clean browser/phone frames + Bento cards | `$CORE/references/engines-and-models.md` |
| **AI News / Myth-Busting ("90% ធ្វើខុស!")** | Punchy Hook + Neon/Bento diagrams + verified benchmark/stat callouts | `$CORE/references/pro-editing-presets.md` |

## 2. Mandatory Live Fact Verification (`assets/research.md`)
- Before writing any tech, news, pricing, version, or benchmark script, verify **every** number, version, date, and claim live via `search_web` against official/primary sources.
- Save each verified fact, date checked, and source URL in `assets/research.md`. **Never invent stats or placeholder numbers.**
- Download ready-made SVG/PNG tech logos/icons first into `assets/images/icons/` (cache in `$STUDIO/.video-template/icons/`), strip backgrounds with `swift "$CORE/scripts/remove_bg.swift"`.

## 3. Ask Once at Start → Then Auto-All
Ask only missing choices in one short Khmer message:
1. **Topic:** Suggest 5 numbered Khmer tech/coding hooks if no topic is given (check `reels/` and `slides/` to avoid repeats).
2. **Format, Duration & Kit:** `9:16` Shorts (`45–60s`) or `16:9` YouTube Tutorial (`2–15m`), recommended visual kit + BGM (`Lo-Fi Tech Chill` / `Upbeat Reels Tech Beat` / `Corporate Clean`).
3. **Voice & Signature:** Default `Charon` (`gemini-3.8-flash-tts`, native Phnom Penh Khmer) and `@vannethtak · Full-Stack Developer` (keep/edit/skip).

**Once the user answers once, run Steps 2 & 4 automatically end-to-end with zero extra stops** (research → script → voiceover → sync → render → QA → deliver).

## 4. Production Pipeline
1. **Spoken Khmer Script (`assets/script.txt`):** 3-second hook + practical takeaway in natural Phnom Penh `ភាសានិយាយ`. Expand spoken acronyms (`API` → `A P I`) in TTS copy while keeping clean code/labels on screen. Cross-check every number against `assets/research.md`.
2. **Dry Single-Take Voiceover (`assets/audio/voice.wav`):** Generate via local Gemini TTS Studio (`http://127.0.0.1:8787/`, `gemini-3.8-flash-tts`, `Charon`, `speed: 1.0`, `enableSfx: false`, mandatory direction in `$CORE/references/khmer-voice-and-script.md`). Never chop audio.
3. **Word-Level Sync & Mix:** Build `timings.json` (`fps: 30`, exact `triggerWord` for every click/highlight/card reveal), run pre-render `verify_sync.py`, and mix `-16 LUFS` voice + click/whoosh/pop SFX (`$CORE/scripts/mixer/mix.go`) + ducked BGM (`-24 dB`).
4. **Render, Mandatory Sync QA & Deliver:**
   - Render `output/video.mp4` (`1080×1920` for `9:16` or `1920×1080` for `16:9`, `30 fps`), `output/captions.srt`, dedicated high-CTR `output/thumbnail.png`, and `output/post.txt`.
   - **Agentic Sync Verification (Required Before Delivery):** Run post-render `python3 "$CORE/scripts/verify_sync.py" --audio assets/audio/voice.wav --timings timings.json --video output/video.mp4 --srt output/captions.srt` + `ffprobe` to verify voiceover, video scenes, and CC align within `<= 60ms`. If voiceover runs faster or slower than CC or video, **stop, fix `timings.json`, re-render, and re-verify** until it passes.
   - Visually inspect (`read_file`) peak frames for every scene + `thumbnail.png` (zero code overflow, intact Khmer subscripts).
   - Offer the 1-click Khmer Slide Deck add-on (`khmer-slide-deck`) from the same verified facts.

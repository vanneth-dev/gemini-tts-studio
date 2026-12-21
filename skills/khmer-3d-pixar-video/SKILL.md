---
name: khmer-3d-pixar-video
description: Create Khmer 3D animated story videos and reels — Pixar-style 3D character-locked keyframes with cinematic Cocoa motion, Code-Driven 3D (Swift SceneKit / Remotion Three.js / Blender), and cloud AI 3D video (Veo 3.1 / Gemini Omni) — with native Phnom Penh Khmer voiceover, synced captions, and thumbnails. Use whenever the user asks for 3D Pixar video, 3D animation, Veo 3D story, Chibi/Cartoon 3D, or 3D Khmer reels.
---

# Khmer 3D Pixar & Cinematic Video (`khmer-3d-pixar-video`)

Focused production workflow for Khmer 3D animated videos — supports **Vertical Shorts/Reels (`9:16`, `1080×1920`)** and **Horizontal YouTube/Long-form (`16:9`, `1920×1080`)** at `30 fps`, using the shared Gemini TTS Studio core (`$CORE = $STUDIO/skills/khmer-reel-video-studio`).

## 1. 3D Engine Routing (Default: Pixar Keyframes + Cinematic Motion)
| Priority | Engine | Best For | Reference & Script |
| --- | --- | --- | --- |
| **1 (Default)** | **Pixar 3D Character-Locked Keyframes + Cocoa Motion** | Exact consistent Pixar character in every scene, fast local Cocoa render, `$0` video API credits | `$CORE/references/pixar-keyframes-motion.md` · `$CORE/scripts/render_pixar.m` |
| **2** | **Code-Driven 3D Motion** | Precision camera paths, Swift SceneKit (`Chibi.swift` / `CartoonLead.swift` / `AnimeLead.swift`), Three.js, or Blender | `$CORE/references/camera-production.md` · `$CORE/references/Chibi.swift` |
| **3** | **Cloud AI 3D Lively Video (Veo 3.1 / Gemini Omni)** | Full-motion AI 3D clips when requested (never start/recommend local AI video servers) | `$CORE/references/veo-3d-scene-to-scene.md` · `$CORE/scripts/generate_ai_video.py` |

## 2. Ask Once at Start → Then Auto-All
Ask only missing choices in one short Khmer message:
1. **Topic:** Suggest 5 numbered Khmer 3D story hooks if no topic is given (check `reels/` to avoid repeats).
2. **3D Engine, Format & Duration:** Default **Pixar 3D Character-Locked Keyframes**; `9:16` (`45–60s`) or `16:9` YouTube (`2–10m`).
3. **Voice & Signature:** Default `Charon` (`gemini-3.8-flash-tts`, native Phnom Penh Khmer) and `@vannethtak · Full-Stack Developer` (keep/edit/skip). Omit personal 2D avatar overlay on 3D stories.

**Once the user answers once, run Step 3 automatically end-to-end with zero extra stops** (no script approval pause unless the user explicitly asks).

## 3. Production Pipeline
1. **Spoken Khmer Script (`assets/script.txt`):** 3-second cold-open hook + visual comedy/story beats in natural Phnom Penh `ភាសានិយាយ`. Proceed straight to voiceover automatically.
2. **Dry Single-Take Voiceover (`assets/audio/voice.wav`):** Generate via local Gemini TTS Studio (`http://127.0.0.1:8787/`, `gemini-3.8-flash-tts`, `Charon`, `speed: 1.0`, `enableSfx: false`, mandatory non-tonal Phnom Penh direction in `$CORE/references/khmer-voice-and-script.md`). Never chop audio.
3. **Word-Level Sync & Mix:** Build `timings.json` (`fps: 30`), run pre-render gate (`$CORE/scripts/verify_sync.py`), and mix `-16 LUFS` voice + SFX (`$CORE/scripts/mixer/mix.go`) + ducked BGM (`-24 dB`).
4. **3D Visuals & Continuity:**
   - **Pixar Keyframes:** Lock cast & palette in Scene 1 (`NO text, NO letters, NO watermarks`), carry character reference across scenes `01..NN`, and render smooth cinematic camera motion via `$CORE/scripts/render_pixar.m`.
   - **Cloud Veo/Omni:** Generate silent 9:16 clips (carry end frame + palette forward), strip any returned audio (`-an`), and composite locked Khmer voice + captions once at `1080×1920 @ 30fps`. Confirm paid usage first.
5. **Render, QA & Deliver:**
   - Export `output/reel.mp4`, `output/captions.srt`, high-CTR `output/thumbnail.png`, and `output/post.txt`.
   - Visually inspect (`read_file`) peak frames for every scene + `thumbnail.png`, and verify with post-render `verify_sync.py` + `ffprobe`.

---
name: khmer-2d-story-video
description: Create Khmer 2D animated story videos and reels — Paper Cutout (បែបក្រដាស), Layered Parallax 2D (real-life & wholesome-spooky folktales), Cel-in-Depth 2D, and What-If 2D-in-3D (10s end-frame chained prompts) — with native Phnom Penh Khmer voiceover, living props, synced captions, and thumbnails. Use whenever the user asks for 2D animation, paper cutout (បែបក្រដាស), What-If 2D story, folktale, or layered 2D Khmer reels. (For stickman / Timeless Moments stick-cartoon style, use stickman-animation.)
---

# Khmer 2D Story Video (`khmer-2d-story-video`)

Focused production workflow for Khmer 2D animated story videos — supports **Vertical Shorts/Reels (`9:16`, `1080×1920`)** and **Horizontal YouTube/Long-form (`16:9`, `1920×1080`)** at `30 fps`, using the shared Gemini TTS Studio core (`$CORE = $STUDIO/skills/khmer-reel-video-studio`).

## 1. Choose 2D Sub-Style (Lock 1 Per Video)
| Sub-Style | Best For | Reference |
| --- | --- | --- |
| **Paper Cutout (`បែបក្រដាស`)** | Dev comedy, explainers, viral Shorts (`12 fps` stepped hinge motion on `30 fps` clock, matte cardstock + white die-cut trim) | `$CORE/references/2d-story-video.md` |
| **Layered Parallax 2D** | Real-life Cambodian stories, wholesome-spooky folktales (4 depth layers + `remove_bg.swift` + Cocoa/Remotion) | `$CORE/references/2d-story-video.md` |
| **Cel-in-Depth 2D** | Fun dev skits, modern city stories (flat 2D characters in stylized 3D environments) | `$CORE/references/2d-story-video.md` |
| **What-If 2D-in-3D** | 10-second end-frame chained narrative prompts + Khmer narration (5-stage prompt-first engine) | `$CORE/references/khmer-what-if-2d-engine.md` |

> If the user asks for **Stickman / Timeless Moments Stick-Cartoon**, route to `stickman-animation`.

## 2. Ask Once at Start → Then Auto-All
Ask only missing choices in one short Khmer message (with recommendation):
1. **Topic:** Suggest 5 numbered Khmer story hooks (10 for What-If) if no topic is given. Check `reels/` to avoid repeats.
2. **Sub-style, Format & Duration:** Support `9:16` Shorts (`45–60s`) or `16:9` YouTube (`2–10m`).
3. **Voice & Signature:** Default `Charon` (`gemini-3.8-flash-tts`, native Phnom Penh Khmer) and `@vannethtak · Full-Stack Developer` (keep/edit/skip).

**Once the user answers once, run Step 3 automatically end-to-end with zero extra stops** (no script approval pause unless the user explicitly asks to review the script first).

## 3. Production Pipeline
1. **Spoken Khmer Script (`assets/script.txt`):** Write a 3-second cold-open hook + escalating beats in authentic Phnom Penh `ភាសានិយាយ` (`អ៊ីចឹង`, `តែ`, `ព្រោះ`, `អត់`, `ម៉េច`, `ហ្មង` — never textbook `ដូច្នេះ`/`ប៉ុន្តែ`/`ពីព្រោះ`). Proceed straight to voiceover automatically.
2. **Dry Single-Take Voiceover (`assets/audio/voice.wav`):** Generate via local Gemini TTS Studio (`http://127.0.0.1:8787/`, `gemini-3.8-flash-tts`, `Charon`, `speed: 1.0`, `enableSfx: false`, mandatory non-tonal Phnom Penh Khmer direction in `$CORE/references/khmer-voice-and-script.md`). Never chop or `silenceremove`.
3. **Word-Level Sync & Mix:** Build `timings.json` (`fps: 30`, intact Khmer clusters) and run pre-render gate:
   ```sh
   python3 "$CORE/scripts/verify_sync.py" --audio assets/audio/voice.wav --timings timings.json --write-srt assets/subtitles/captions.srt
   ```
   Mix voice (`-16 LUFS`) + 12-SFX palette (`$CORE/scripts/mixer/mix.go`) + ducked BGM (`-24 dB`).
4. **Living 2D Visuals:** Lock character sheet (`assets/character.md`), generate clean scene art (`NO text, NO letters, NO watermarks`), cut layers via `swift "$CORE/scripts/remove_bg.swift"` when needed, and animate both character AND `1–2` living props per scene synced to `timings.json`.
5. **Render, Mandatory Sync QA & Deliver:**
   - Render `output/video.mp4` (`1080×1920` for `9:16` or `1920×1080` for `16:9`, `30 fps`), `output/captions.srt`, dedicated `output/thumbnail.png`, and `output/post.txt`.
   - **Agentic Sync Verification (Required Before Delivery):** Run post-render `python3 "$CORE/scripts/verify_sync.py" --audio assets/audio/voice.wav --timings timings.json --video output/video.mp4 --srt output/captions.srt` + `ffprobe` to verify voiceover, video scenes, and CC align within `<= 60ms`. If voiceover runs faster or slower than CC or video, **stop, fix `timings.json`, re-render, and re-verify** until it passes.
   - Visually inspect (`read_file`) peak frames for every scene + `thumbnail.png`.

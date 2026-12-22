---
name: khmer-omni-video
description: Full-automation Khmer video generator powered by Gemini Omni for scenes local code cannot do well: realistic hands, finger gestures, fluid body acting, physics (water, fire, wind, vehicles), 3D/Pixar motion, or cinematic live-action. Ask the user once at the start (topic, format 9:16/16:9, voice), then automatically run everything end-to-end with zero extra stops: Khmer script, single-take Phnom Penh voiceover, silent Omni clips with end-frame continuity, audio strip, synced Khmer captions, SFX/BGM mix, thumbnail, QA, and final MP4. Use whenever a video needs natural hands, fluid action, physics, or Gemini Omni video generation.
---

# Khmer Gemini Omni Video — Full Automation (`khmer-omni-video`)

Automated end-to-end pipeline for videos with **natural motion that local code cannot draw cleanly** (realistic hands, finger gestures, fluid acting, physics, cinematic 2D/3D/live-action), using the shared Gemini TTS Studio core (`$CORE = $STUDIO/skills/khmer-reel-video-studio`).

## 1. Ask Once at Start (Skip Anything Already Supplied)
Ask **one short grouped Khmer message** only for missing details (with defaults):
1. **Topic:** Suggest 5 numbered Khmer ideas if none given (check `reels/` to avoid repeats).
2. **Format & Length:** `9:16` Shorts/Reels (`30–60s`, default) or `16:9` YouTube (`2–5m+`).
3. **Voice & Signature:** `Charon` (`gemini-3.8-flash-tts`, native Phnom Penh Khmer) and `@vannethtak · Full-Stack Developer` (keep/edit/skip).
4. **Omni Clip Route:** Auto-run via local `generate_ai_video.py` (`gemini-omni-1.2-flash` / Veo) when credentials exist (confirm paid API usage once here), **or** Gemini App (`gemini.google.com`) prompts if no API key.

## 2. Auto-All Pipeline (Zero Extra Stops After Start!)
Once the user answers Step 1, **run every step below automatically from start to finish without pausing for script approval or extra questionnaires**:

1. **Auto-Script (`assets/script.txt`):** Write a 3s hook + visual action beats in authentic Phnom Penh spoken Khmer (`ភាសានិយាយ`: `អ៊ីចឹង`, `តែ`, `ព្រោះ`, `អត់`, `ម៉េច`, `ហ្មង`).
2. **Auto-Voiceover (`assets/audio/voice.wav`):** Generate 1 continuous single-take dry voiceover via local Gemini TTS Studio (`http://127.0.0.1:8787/`, `gemini-3.8-flash-tts`, `Charon`, `speed: 1.0`, `enableSfx: false`, mandatory non-tonal Phnom Penh direction in `$CORE/references/khmer-voice-and-script.md`). Never chop audio.
3. **Auto-Sync (`timings.json`):** Extract word-level timestamps (`fps: 30`, intact Khmer clusters) and run pre-render `python3 "$CORE/scripts/verify_sync.py" --audio assets/audio/voice.wav --timings timings.json --write-srt assets/subtitles/captions.srt`.
4. **Auto-Generate Silent Omni Clips (`assets/raw/01.mp4 .. NN.mp4`):**
   - Write continuity-locked shot prompts (`assets/veo_prompts.md`) matching each voice beat (`5–8s` per shot, always forcing: `Silent video only. NO spoken dialogue, NO music, NO subtitles, NO text, NO watermarks.`).
   - Run `python3 "$CORE/scripts/generate_ai_video.py" --prompts assets/veo_prompts.md --out assets/raw` (automatically chains end-frames `assets/anchors/NN_end.png` for exact character/hand/lighting continuity).
   - *(If no API key is configured, output the copy-ready multi-turn `gemini.google.com` prompts and auto-resume Steps 5–6 the moment clips land in `assets/raw/`.)*
5. **Auto-Composite Final MP4 (`output/video.mp4`):**
   - Strip all AI audio (`-an`), match each clip duration to the locked voice clock in `timings.json`, and stitch smoothly.
   - Mix locked Khmer voice (`-16 LUFS`) + subtle SFX (`$CORE/scripts/mixer/mix.go`) + voice-ducked BGM (`-24 dB`).
   - Burn crisp outlined Khmer captions (`Kantumruy Pro`, intact subscripts, safe zone) and generate dedicated high-CTR `output/thumbnail.png`.
6. **Auto-QA & Deliver (Required Before Delivery):**
   - **Agentic Sync Verification:** Run post-render `python3 "$CORE/scripts/verify_sync.py" --audio assets/audio/voice.wav --timings timings.json --video output/video.mp4 --srt output/captions.srt` + `ffprobe` on `output/video.mp4` (`1080×1920` for `9:16` or `1920×1080` for `16:9`, `30 fps`, `h264`, `yuv420p`, `+faststart`) to confirm voiceover, video, and CC align within `<= 60ms`. If voiceover runs faster or slower than CC or video, **stop, fix `timings.json`, re-render, and re-verify** until it passes.
   - Visually inspect (`read_file`) peak frames + `output/thumbnail.png`.
   - Deliver `output/video.mp4`, `output/captions.srt`, `output/thumbnail.png`, and `output/post.txt`.

---
name: stickman-animation
description: Generate local 2D stickman and Story Stick-Cartoon animation videos (MP4) in Khmer or English with big round ivory faces, hair, colored outfits, thin stick limbs, illustrated backgrounds, expressive faces, props, camera zoom/shake, comic SFX, bold outlined captions, and native Phnom Penh Khmer voiceover (Gemini TTS Studio). Use whenever the user asks to make, generate, create, or edit a stickman animation, Timeless Moments style story short, stick-figure explainer, whiteboard stickman skit, or 2D stick-cartoon reel/YouTube video.
---

# Stickman & Story Stick-Cartoon Video Generator

Build deterministic, local 2D stickman and **Story Stick-Cartoon** MP4 videos using `scripts/render_stickman.py` (Python 3 + Pillow + NumPy + FFmpeg) paired with your existing **Gemini TTS Studio** Khmer voiceover workflow.

## Visual Styles
- **`story` (Default — Viral Story Stick-Cartoon):** Big round ivory faces with thick charcoal outlines, expressive cartoon eyes & eyebrows, hair (`bob`, `bun`, `curly`, `spiky`, `short`), colored outfits, thin stick arms/legs, rich illustrated scene backgrounds (`bg_image`), and bold white captions with thick black outlines.
- **`classic` (Whiteboard / Minimal Stickman):** Clean line-drawn stickman on `whiteboard`, `dark`, or `notebook` paper.

---

## Workflow

### 1. Ask Once at Start → Then Auto-All (Skip if Supplied)
Ask **one short grouped question** only for missing items:
- **Topic / Story:** What happens in the video? (e.g., *"Why They Put Tires on a Train"*, funny history, dev skit, real-life story)
- **Style & Format:** `story` (default) or `classic`; `9:16` (`1080×1920`, default) or `16:9` (`1920×1080`)
- **Language & Voiceover:** Khmer (`Charon` Phnom Penh voice via Gemini TTS Studio, default), English, or SFX-only

**Once the user answers once, run Steps 2–6 automatically end-to-end with zero extra stops** (no script approval pause, no mid-run questionnaires).

### 2. Spoken Khmer Script (Existing Studio Style)
When making a Khmer video:
- Write a 3-second cold-open hook + tight story beats (`45–60s` or requested length) in authentic **Phnom Penh spoken Khmer (`ភាសានិយាយ`)**: use `អ៊ីចឹង`, `តែ`, `ព្រោះ`, `អត់`, `ម៉េច`, `ហ្មង` — never stiff textbook `ដូច្នេះ`/`ប៉ុន្តែ`/`ពីព្រោះ`.
- Save the approved script to `assets/script.txt` inside `reels/<topic-slug>/`.

### 3. Continuous Single-Take Khmer Voiceover (Gemini TTS Studio)
When voiceover is requested:
- Use **ONLY** `gemini-3.8-flash-tts`, default voice `Charon` (or user-chosen voice), dry `speed: 1.0`, `enableSfx: false`, **one continuous take** (never stitch, never `silenceremove`).
- Mandatory voice direction:
  > *"Read ONLY the exact Khmer script word-for-word. Speak with a 100% native Phnom Penh Khmer accent, chatting warmly into a close podcast mic. STRICTLY 100% non-tonal Phnom Penh Khmer pronunciation and flat-syllable rhythm. Preserve natural Khmer vowel lengths and sentence endings. Use pitch for expression only, never to assign tones to syllables. Same warm Cambodian chest resonance on English tech terms; subtle chuckle (សើចតិចៗ) only after the funniest line."*
- Call local Gemini TTS Studio (`http://127.0.0.1:8787/` via `GET /api/config` → `POST /api/generate`), stage PCM WAV at `assets/audio/voice.wav`, and verify exact duration with `ffprobe`.

### 4. Scene Backgrounds & `storyboard.json`
Read [references/storyboard-schema.md](references/storyboard-schema.md) for all fields, poses, expressions, hair, outfits, props, and SFX.
- **Illustrated Backgrounds (`story` style):** Generate `2–4` clean 2D storybook background images (`assets/bg_01.png`, ...) via `image-generator` with **`NO text, NO letters, NO characters, NO watermarks`** and reference them in scenes via `"bg_image": "assets/bg_01.png"`. (If no `bg_image` is set, the renderer draws a warm atmospheric storybook backdrop automatically.)
- **Lock Timing to Voiceover:** Split the story into lively `2.5–4.5s` scenes whose total `duration` matches `assets/audio/voice.wav`. Use camera push-ins (`zoom: 1.0 -> 1.08`), reaction holds, and `shake` on dramatic beats.
- **Cast & Props:** Differentiate characters by `hair`, `hair_color`, `outfit` color, and `accessory` (`glasses`, `cap`, `tie`, `krama`, `crown`). Keep captions short (`1–2` lines) and pair key beats with `sfx`.

### 5. Render MP4 + Preview Frames + SRT (Locked to `timings.json`)
Before rendering, build `timings.json` from the real decoded `assets/audio/voice.wav` and run the **pre-render sync gate**:
```bash
python3 "$CORE/scripts/verify_sync.py" --audio assets/audio/voice.wav --timings timings.json --write-srt assets/subtitles/captions.srt
```
Locate `SKILL_DIR` (the directory containing this `SKILL.md`) and render with `--timings timings.json` so **every video scene cut and every CC caption locks millisecond-for-millisecond to the voiceover** (never let voiceover run faster than CC or video):

```bash
python3 "$SKILL_DIR/scripts/render_stickman.py" \
  storyboard.json \
  -o output/video.mp4 \
  --audio assets/audio/voice.wav \
  --timings timings.json \
  --write-srt output/captions.srt \
  --snapshots output/previews
```

Optional flags: `--bgm assets/bgm.mp3` (quiet looped BGM), `--scale 0.5` (fast draft preview). Omit `--audio` and `--timings` only for SFX-only renders.

### 6. Mandatory Sync & Visual QA (Never Skip)
1. Run the **post-render sync gate** to verify voiceover, video, and CC match within `<= 60ms`:
   ```bash
   python3 "$CORE/scripts/verify_sync.py" --audio assets/audio/voice.wav --timings timings.json --video output/video.mp4 --srt output/captions.srt
   ```
   If `verify_sync.py` reports any drift (voiceover faster/slower than CC or video), fix `timings.json` and re-render before delivering.
2. Inspect `output/previews/scene_01.png` .. `scene_N.png` via `read_file` to check framing, faces, hair/outfit alignment, intact Khmer subscripts, and zero text overlap.
3. Verify final MP4 metadata with `ffprobe` and deliver `output/video.mp4`, `output/captions.srt`, and `storyboard.json`.

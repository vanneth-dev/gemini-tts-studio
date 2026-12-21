# Khmer Code-Drawn 2D Animation Engine ($0 Video Credits — ReachMora-Style, Khmer-Unique)

End-to-end automated pipeline for creating **viral 9:16 (`1080×1920`, `30 fps`) Khmer 2D animated Shorts/Reels using pure code** (SVG / HTML5 Canvas / Remotion → FFmpeg MP4) — **no Blender, no CapCut, \$0 AI video credits, and 0% face/hand warping**. Every character AND every scene object is programmatically animated and locked millisecond-for-millisecond to your native Phnom Penh Khmer voiceover (`timings.json`).

---

## Stage 1 — Topic, Style & Voice (Quick 1-Message Setup)

Ask only missing details in Khmer:
1. **Idea:** Does the user have a topic, or generate **10 viral Khmer 2D Short ideas** (fun dev skits, real-life Cambodian twists, "Did You Know / Tech History" stories, or beginner explainers — zero duplicates of existing `reels/` folders)?
2. **Code-Drawn 2D Visual Style (pick 1):**
   - **A. Khmer Dev / Story Vector Cartoon (Default):** Clean bold-outlined flat 2D characters (warm ivory faces, expressive floating eyebrows/eyes/mouths, hoodie/polo/coffee props) on crisp dark-tech (`#0D1520`) or daylight scenes.
   - **B. Khmer Paper Cutout 2D (`បែបក្រដាស`):** Matte cardstock cutouts with white die-cut borders, soft drop shadows, warm craft-paper background, and tactile `12 fps` stepped paper-boil wiggle on a `30 fps` timeline.
3. **Duration & Voice:** Default `45–60s` (`30s` or `75–90s` optional) + **100% Native Phnom Penh Khmer voice** (`Charon` proven default, `Piseth`, `Sreymom`, or user recording — strictly `gemini-3.8-flash-tts`, **ZERO Thai accent**).
4. **Footer Signature:** Default `@vannethtak · Full-Stack Developer` (keep / edit / skip).

---

## Stage 2 — Spoken Khmer Script, Single-Take Voiceover & Locked `timings.json`

Follow [khmer-voice-and-script.md](khmer-voice-and-script.md):
1. Write a high-retention Phnom Penh `ភាសានិយាយ` script:
   - `0–3s` Cold-open visual + verbal hook (zero slow intros)
   - `3–15s` Relatable setup
   - `15–38s` 2–3 escalating comic/visual beats (1 visual beat every `3–5s`)
   - `38–52s` Twist / punchline + 1-line Khmer takeaway & subtle CTA
2. Present script + scene beat list for **one single approval** (skip in `AUTO MODE`).
3. Generate **1 continuous single-take dry voiceover** (`gemini-3.8-flash-tts`, chosen voice, `1.0x`, `enableSfx: false`, mandatory zero-Thai Phnom Penh direction) → stage at `assets/audio/voice.wav`.
4. Extract word-level timestamps into `timings.json` (`fps: 30`, `scenes[]`, `captions[].words[]`, `animations[]` with exact `triggerWord` and `startSec`) and run the **pre-render `verify_sync.py` gate**.

---

## Stage 3 — Programmatic 2D Animation (Living Characters + Living Objects)

Build the entire `1080×1920 @ 30fps` visual timeline in **deterministic code** (Remotion React+SVG or HTML5 Canvas/SVG frame renderer piped to FFmpeg). **Never use CSS `@keyframes` or non-deterministic timers** — compute every pixel strictly from `t = frame / 30` against `timings.json`.

### 1. Reusable 2D Character Rig (Zero Warping, 100% Consistent)
Define a clean parametric character component in code (`CharacterRig`) driven by `(t, mood, pose, scale)`:
- **Idle Life:** Smooth breathing torso bob (`sin(t * 2.6) * 2.5px`) + automatic eye blinks (`0.12s` blink every `2.8–4.0s`).
- **Mood Presets (`mood`):** `happy`, `curious`, `shocked`, `panic`, `smug`, `facepalm`, `proud` — swaps graphic eyebrows, pupil size, mouth shape, and sweat-drop/sparkle accents instantaneously on trigger words.
- **Limb & Head Motion (`pose`):** Hinged SVG arm/hand rotations (`typing`, `pointing`, `hands_up`, `holding_coffee`, `shrug`) + subtle head tilt (`±6°`) on questions and punchlines.

### 2. Living Scene Objects (Mandatory)
Follow the shared **Living Objects, Camera Energy & Safe Zone rules** in [2d-story-video.md](2d-story-video.md) (every scene animates both `CharacterRig` and `1–2` living props synced to `timings.json`).
- **Live Khmer Karaoke Captions:** Render intact Khmer lines in `Kantumruy Pro` / `Noto Sans Khmer` (`lineHeight >= 1.5`) inside the bottom 24% safe zone, highlighting the active spoken word (`word.startSec <= t < word.endSec`), with optional `@vannethtak · Full-Stack Developer` below.

---

## Stage 4 — Audio Mix, MP4 Export, Visual QC & Social Pack

1. **Mix Audio (`scripts/mixer/mix.go`):** Voice `-14` to `-16 LUFS` on top, sidechain-ducked BGM (`-24 dB` under speech), synced 12-SFX hits (`click`, `pop`, `boing`, `glitch`, `whoosh`, `chime`), true peak `<= -1.0 dBFS`, `48 kHz`.
2. **Compile Final MP4:** Encode `output/reel.mp4` (`1080×1920`, `30 fps`, `h264_videotoolbox` or `libx264 -crf 16`, `yuv420p`, `+faststart`, `48 kHz 192k AAC`) and `output/captions.srt`.
3. **Mandatory QA Gates:**
   - Run **post-render `verify_sync.py`** + `ffprobe` duration/dimensions check.
   - Visually inspect (`read_file`) peak frames for **every scene (`1..N`)** and a dedicated high-CTR `output/thumbnail.png` (confirm zero text overflow, intact Khmer subscripts, crisp contrast, clean character proportions).
4. **Deliver:** `output/reel.mp4`, `output/captions.srt`, `output/thumbnail.png`, `output/post.txt` (3 Khmer hooks, Facebook/TikTok/YouTube Shorts posts, pinned comment), and offer the 1-click **Khmer Slide Deck** add-on.

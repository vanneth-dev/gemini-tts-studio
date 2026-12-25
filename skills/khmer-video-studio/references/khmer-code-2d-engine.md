# Khmer Stick Cartoon — optional local rendering

Use when requested or when a rig gives better control over character motion and timing under the [quality criteria](../SKILL.md). For code-only requests return source in chat.


End-to-end automated pipeline for creating **viral 9:16 (`1080×1920`, `30 fps`) Khmer 2D animated Shorts/Reels using pure code** (SVG / HTML5 Canvas / Remotion → FFmpeg MP4) — **no Blender, no CapCut, \$0 AI video credits, and 0% face/hand warping**. Each lead and its interacting props is programmatically animated and locked millisecond-for-millisecond to your native Phnom Penh Khmer voiceover (`timings.json`).

---

## Stage 1 — Use the shared [Guided Mode](../SKILL.md)
Include the visual choice in the grouped reply. Use [Style E, Khmer Stick Cartoon](2d-story-video.md) for narrated shorts. Offer bold vector cartoon (ivory faces, charcoal contours on daylight or navy) for fast acting or បែបក្រដាស for tactile comedy. Reuse the chosen voice, duration and signature.

## Stage 2 — Spoken Khmer Script, Single-Take Voiceover & Locked `timings.json`

Follow [khmer-voice-and-script.md](khmer-voice-and-script.md):
1. Write a high-retention Phnom Penh `ភាសានិយាយ` script:
   - Scale this example to the requested runtime. For Style E use the shot sequence in the shared style guide.
   - `0–3s` Cold-open visual + verbal hook (zero slow intros)
   - `3–15s` Relatable setup
   - `15–38s` 2–3 escalating comic/visual beats (1 visual beat every `3–5s`)
   - `38–52s` Twist / punchline + 1-line Khmer takeaway & subtle CTA
2. Present script + scene beat list for **one single approval** (skip in `AUTO MODE`).
3. Generate **1 continuous single-take dry voiceover** (`gemini-3.8-flash-tts`, chosen voice, `1.0x`, `enableSfx: false`, mandatory native non-tonal Phnom Penh Khmer direction) → stage at `assets/audio/voice.wav`.
4. Extract word-level timestamps into `timings.json` (`fps: 30`, `scenes[]`, `captions[].words[]`, `animations[]` with exact `triggerWord` and `startSec`) and run the **pre-render `verify_sync.py` gate**.

---

## Stage 3 — Programmatic 2D Animation (Living Characters + Living Objects)

Build the entire `1080×1920 @ 30fps` visual timeline in **deterministic code** (Remotion React+SVG or HTML5 Canvas/SVG frame renderer piped to FFmpeg). **Never use CSS `@keyframes` or non-deterministic timers** — compute every pixel strictly from `t = frame / 30` against `timings.json`.

### 1. Reusable 2D Character Rig (Zero Warping, 100% Consistent)
Define a clean parametric character component in code (`CharacterRig`) driven by `(t, mood, pose, scale)`:
- **Idle Life:** Smooth breathing torso bob (`sin(t * 2.6) * 2.5px`) + automatic eye blinks (`0.12s` blink every `2.8–4.0s`).
- **Mood Presets (`mood`):** `happy`, `curious`, `shocked`, `panic`, `smug`, `facepalm`, `proud` — swaps graphic eyebrows, pupil size, mouth shape, and sweat-drop/sparkle accents instantaneously on trigger words.
- **Khmer Voice-Synced Lip-Sync (Mandatory):** Generate `lipsync.json` from `assets/audio/voice.wav` via `python3 "$SKILL/scripts/lipsync_curve.py" assets/audio/voice.wav lipsync.json --fps 30` and drive the speaking character's mouth strictly from `frame.openness` (`< 0.08` = closed resting expression) and `frame.wideness` (round vs wide Khmer vowels). Never use a fixed timer loop that flaps the mouth during silence.
- **Limb & Head Motion (`pose`):** Hinged SVG arm/hand rotations (`typing`, `pointing`, `hands_up`, `holding_coffee`, `shrug`) + subtle head tilt (`±6°`) on questions and punchlines.

- Parent hips → chest → neck → head → facial features. Attach shoulder → elbow → wrist → grip in local coordinates. Draw back arm behind torso and front fingers over the held object. Pin feet while breathing.
- On a grab, switch the prop from table to wrist at contact using inverse wrist transform × world prop transform. Preserve the world pose on release. Check contact ±1 frame for jumps.
- Example at 30 fps, cue F = keypress. Eyes aim at F−6, wrist lifts at F−3, fingertip and key meet at F, key rebounds at F+2, screen changes at F+3, brow reacts at F+6. Hold the reaction before resetting. Suppress idle blinks across the reveal.

For Style E, draw each actor once in local coordinates. Place copies with independent pose and expression tracks. For walks alternate contact → down → passing → up, counter-swing the arms and solve the planted ankle against ground travel. Stop the gait on arrival. On turns swap front and rear limbs and redraw the face, preserving the accessory side. Render near props after the actors for occlusion.

### 2. Living Scene Objects (Mandatory)
Follow the shared **Living Objects, Camera Energy & Safe Zone rules** in [2d-story-video.md](2d-story-video.md) (every scene animates both `CharacterRig` and `1–2` living props synced to `timings.json`).
- **Live Khmer Karaoke Captions:** Render intact Khmer lines in `Kantumruy Pro` / `Noto Sans Khmer` (`lineHeight >= 1.5`) inside the bottom 24% safe zone, highlighting the active spoken word (`word.startSec <= t < word.endSec`), with the selected signature below if retained.

---

## Stage 4 — Audio Mix, MP4 Export, Visual QC & Social Pack

1. **Mix Audio (`scripts/mixer/mix.go`):** Voice `-14` to `-16 LUFS` on top, sidechain-ducked BGM (`-24 dB` under speech), synced 12-SFX hits (`click`, `pop`, `boing`, `glitch`, `whoosh`, `chime`), true peak `<= -1.0 dBFS`, `48 kHz`.
   - **Conditional Surprise-Ending SFX (`IF` ending has a surprise/twist/gag):** Right after the final spoken word, leave a brief `~0.15s` beat, then hit **1 punchy ending surprise SFX sting** (`boing`, `boom`, `glitch`, or `pop + chime`, `~0.25–0.35s`, synced to the exact reveal frame) with a clean `0.6–0.9s` silent/fade tail so the surprise lands hard. If the ending has **no surprise**, skip the sting and fade out smoothly.
2. **Compile Final MP4:** Encode `output/reel.mp4` (`1080×1920`, `30 fps`, `h264_videotoolbox` or `libx264 -crf 16`, `yuv420p`, `+faststart`, `48 kHz 192k AAC`) and `output/captions.srt`.
3. **Mandatory QA Gates:**
   - Run **post-render `verify_sync.py`** + `ffprobe` duration/dimensions check.
   - Visually inspect (`read_file`) peak frames for **every scene (`1..N`)** and a dedicated high-CTR `output/thumbnail.png` (confirm zero text overflow, intact Khmer subscripts, crisp contrast, clean character proportions).
4. **Deliver:** `output/reel.mp4`, `output/captions.srt`, `output/thumbnail.png`, `output/post.txt` (strict 1-option direct-post format ONLY: `TITLE:`, `TAGS:`, `FIRST_COMMENT:`, `CAPTION:` — NO `=== FACEBOOK ===` / `=== YOUTUBE ===` headers or multiple options, ready for 1-click `/publish`), and offer the 1-click **Khmer Slide Deck** add-on.

# Chibi Story Stick-Cartoon (`chibi-story-cartoon`)

Hybrid 2D cartoon style inside `khmer-reel-video-studio` (Style **#7**) combining **Flat 2D Vector Chibi characters & interactive dev UI props** with **full-bleed Story Stick-Cartoon multi-scene backdrops, rigged kinematics, and comic storytelling**.

## When to Pick Style #7 vs. Styles #1 and #2

- **Style #1 (`stickman-animation.md`):** Classic ivory-face *Timeless Moments* stickman or Whiteboard stickman.
- **Style #2 (`2d-story-video.md` / `khmer-code-2d-engine.md`):** Single-camera Flat 2D Vector Desk-Stage (3-band dark HUD + desk + bottom caption bar), Paper Cutout (`បែបក្រដាស`), or What-If 2D-in-3D.
- **Style #7 (`chibi-story-cartoon.md`):** Thick-outline Flat 2D Vector Chibi dev character (round glasses, spiky black hair, yellow/teal outfits) + optional laptop/action-pill/card props **staged inside full-bleed multi-scene 2D storybook backdrops** with rigged stick limbs, ground shadows, speech bubbles, and bold outlined Khmer captions.

## 1. Visual & Animation Spec

- **Chibi Character:** Bold dark outlines (`8-10px`, `#0d1526`), rounded peach face (`#fde0c5`), blush (`#f4978e`), spiky geometric hair, big round white glasses, pill torso (`yellow` primary dev, `teal`/`blue` cameo), rigged stick limbs + round white hands, flat contact shadow ellipse when standing.
- **Supported Poses (`mood`):** `shocked`, `rant`, `angry`, `dizzy`, `typing`, `thinking`, `horror`, `praying`, `happy`, `point`.
- **Lip-Sync & Motion:** Real `180-2400 Hz` Khmer vowel-band RMS lip-sync driven from `assets/audio/voice.wav`, automatic blinking (~3.4s), springy body bob, floating `?!` and sweat-drop emotes, and optional comedy `sinkPx` drop behind the laptop.
- **Interactive Dev Props (Optional per Scene):**
  - `laptop`: front-facing dark laptop with live-typing code/terminal bar + cute smiling/winking/sleeping mascot pill button.
  - `pill`: spring-bouncing action pill (`ENTER!`, `SAVE`, `CLEAN CODE`, `0 COMMENTS`).
  - `card`: floating dark overhead notification card (`GIT BLAME`, `BOSS`, `VARIABLES`).
  - `bubble`: white comic speech bubble with directional tail.
- **Captions:** Bold outlined Khmer + English text (`stroke_width=7`) in the lower third with automatic 2-line font scaling (`split_runs` HarfBuzz routing) + bottom progress bar.

## 2. Storyboard JSON Schema (`storyboard.json`)

```json
{
  "scenes": [
    {
      "startSec": 0.0,
      "endSec": 5.3,
      "background": "assets/images/bg_night_studio.jpg",
      "zoom": [1.0, 1.06],
      "panX": [0.0, -0.015],
      "badge": "DEV STORY · GIT BLAME",
      "mood": "rant",
      "shirt": "yellow",
      "label": "ME NOW",
      "bubble": "អ្នកណាសរសេរកូដហ្នឹង?!",
      "pill": { "text": "0 COMMENTS", "color": "yellow" },
      "laptop": {
        "title": "legacy_app.js",
        "line1": "// TODO: ??? (0 comments)",
        "line2": "let data1 = temp2;",
        "typewriter": false,
        "buttonColor": "red",
        "buttonFace": "happy"
      }
    },
    {
      "startSec": 37.82,
      "endSec": 48.8,
      "background": "assets/images/bg_warning_room.jpg",
      "zoom": [1.06, 1.0],
      "panX": [0.0, 0.0],
      "badge": "PLOT TWIST",
      "mood": "horror",
      "sinkPx": 120,
      "card": { "title": "GIT BLAME", "subtitle": "vannethtak (6m ago)", "color": "red" },
      "secondChar": { "mood": "point", "shirt": "teal", "label": "6 MONTHS AGO" },
      "laptop": {
        "title": "zsh — git blame",
        "line1": "vannethtak (6 months ago)",
        "line2": "\"quick fix, clean later\"",
        "buttonColor": "red",
        "buttonFace": "wink"
      }
    }
  ]
}
```

## 3. Render & Verify Commands

```bash
# 9:16 Reels/Shorts (default) or 16:9 YouTube (--aspect 16:9)
python3 "$SKILL/scripts/render_chibi_story.py" \
  --storyboard storyboard.json \
  --timings timings.json \
  --voice assets/audio/voice.wav \
  --audio assets/audio/mixed_audio.wav \
  --out output/video.mp4 \
  --previews output/previews/ \
  --aspect 9:16

# Mandatory sync & video QA
python3 "$SKILL/scripts/qa_video.py" \
  --video output/video.mp4 \
  --audio assets/audio/voice.wav \
  --timings timings.json \
  --srt output/captions.srt
```

## 4. Guardrails

- Follow the **Revision Clock Rule**: keep `assets/audio/voice.wav` and `timings.json` locked on visual restyles (`<= 60ms` drift, `0.0ms` target).
- Always generate text-free, character-free 2D storybook backdrops so characters, speech bubbles, and captions remain clean and legible.
- Visually inspect `output/previews/scene_*.png` for intact Khmer subscripts, zero tofu boxes, and zero overlap with TikTok/Reels safe zones.

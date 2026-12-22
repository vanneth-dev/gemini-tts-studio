# Chibi Story Stick-Cartoon (`chibi-story-cartoon`)

Hybrid 2D cartoon style inside `khmer-reel-video-studio` combining **Flat 2D Vector Chibi characters & dev UI props** with **full-bleed Story Stick-Cartoon animation, rigged kinematics, and multi-scene storytelling**.

## 1. Visual Identity & Animation Rules

- **Character Design (Flat 2D Vector Chibi):**
  - Thick dark outlines (`8-10px`, `#0d1526`) on every shape for crisp mobile readability.
  - Rounded peach face (`#fde0c5`) with pink cheek blushes (`#f4978e`), spiky geometric black hair (`#0f172a`), and oversized round white glasses (`#ffffff` lenses, `#0d1526` rims).
  - Pill/bean torso: primary dev in yellow (`#facc15`), secondary/cameo characters (past self, intern, senior, boss) in teal (`#2dd4bf`) or blue (`#3b82f6`).
  - Rigged thin stick arms and legs with round white hands supporting expressive poses (`shocked`, `rant`, `angry`, `dizzy`, `typing`, `thinking`, `horror`, `praying`, `happy`, `point`).
- **Story Stick-Cartoon Staging & Motion:**
  - Full-bleed `9:16` (`1080x1920`) cozy 2D storybook backdrops (text-free, character-free) that change per scene with smooth camera pan/zoom (`1.00 -> 1.06`).
  - Real `180-2400 Hz` Khmer vowel-band RMS lip-sync driven directly from `assets/audio/voice.wav`.
  - Automatic eye blinking (~3.4s cadence), springy body bounce, floating `?!` comic emotes, white comic speech bubbles with tails, and top scene badge pills.
  - Bold outlined Khmer + English captions (`stroke_width=7`, `#0d1526` stroke, `#ffffff` fill) in the lower third with automatic 2-line fitting and a subtle bottom progress bar.
  - Optional interactive dev props (laptop with live-typing code/terminal bar + smiling/winking mascot pill button, steaming coffee mug, pop-up action pills) when a scene calls for UI/code gags.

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
      "label": "ME NOW",
      "bubble": "អ្នកណាសរសេរកូដហ្នឹង?!",
      "secondChar": null
    },
    {
      "startSec": 37.82,
      "endSec": 48.8,
      "background": "assets/images/bg_warning_room.jpg",
      "zoom": [1.06, 1.0],
      "panX": [0.0, 0.0],
      "badge": "PLOT TWIST",
      "mood": "horror",
      "label": "ME NOW",
      "bubble": "vannethtak — 6 months ago!",
      "secondChar": {
        "mood": "point",
        "label": "6 MONTHS AGO"
      }
    }
  ]
}
```

## 3. Render Command

```bash
python3 "$SKILL/scripts/render_chibi_story.py" \
  --storyboard storyboard.json \
  --timings timings.json \
  --voice assets/audio/voice.wav \
  --audio assets/audio/mixed_audio.wav \
  --out output/video.mp4 \
  --previews output/previews/
```

## 4. Mandatory QA & Guardrails

- Always keep the locked `timings.json` and `assets/audio/voice.wav` clock (`verify_sync.py` drift `<= 60ms`, `0.0ms` target).
- Route Khmer Unicode (`U+1780-U+17FF`, `U+19E0-U+19FF`) to `NotoSansKhmer-Bold.ttf` and Latin/symbols to `NotoSans-Bold.ttf` (`split_runs` is built into `scripts/render_chibi_story.py`) so mixed Khmer + English lines never show tofu boxes.
- Visually inspect `output/previews/scene_*.png` for intact Khmer subscripts, zero caption truncation, and clean TikTok/Reels safe zones.

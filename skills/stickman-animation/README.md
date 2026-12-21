# Stickman Animation Skill (`stickman-animation`)

Generate local 2D stickman animation videos (MP4) from a topic, idea, or script — no paid video API needed.

## Features
- **Articulated Stickman Rig:** 18 built-in poses (`idle`, `walk`, `run`, `jump`, `wave`, `point_right`, `point_left`, `think`, `shrug`, `celebrate`, `facepalm`, `panic`, `sit_desk`, `typing`, `kick`, `punch`, `fall`, `bow`) with breathing, blinking, and talking mouth animation.
- **Expressive Faces & Accessories:** 12 expressions (`neutral`, `happy`, `smile`, `laugh`, `surprised`, `shocked`, `angry`, `sad`, `confused`, `smug`, `dead`, `sweat`) and accessories (`glasses`, `cap`, `tie`, `crown`, `headband`).
- **Props & Bubbles:** `desk`, `laptop`, `coffee`, `lightbulb`, `bug`, `exclamation`, `question_mark`, `heart`, `text_card`, `arrow`, `explosion`, `box`, plus speech and thought bubbles.
- **Themes & Aspect Ratios:** `whiteboard` (default), `dark`, `notebook` — in `9:16` (`1080x1920`) or `16:9` (`1920x1080`).
- **Audio & Captions:** Built-in comic SFX (`pop`, `whoosh`, `boing`, `ding`, `buzz`, `impact`, `typing`, `click`), optional voiceover (`--audio`) and background music (`--bgm`), plus English/Khmer captions and `.srt` export.

## Requirements
- Python 3
- Pillow (`PIL`) and NumPy (`numpy`)
- `ffmpeg` and `ffprobe`

## Quick Start

### 1. Use with Your AI Agent
Ask your agent with a prompt like:

```text
Use stickman-animation to make a 20-second 9:16 whiteboard stickman video about deploying code on Friday.
```

Or in Khmer:

```text
ប្រើ stickman-animation ធ្វើវីដេអូ stickman 9:16 បែប whiteboard រយៈពេល ២០ វិនាទី អំពីជីវិត Dev ពេលជួប bug ថ្ងៃសុក្រ។
```

### 2. Run the Renderer Directly (CLI)
Test with the included demo storyboard:

```bash
python3 skills/stickman-animation/scripts/render_stickman.py \
  skills/stickman-animation/examples/demo_bug_fix.json \
  -o output/demo_bug_fix.mp4 \
  --write-srt output/demo_bug_fix.srt \
  --snapshots output/previews
```

### Useful CLI Flags
| Flag | Description |
| --- | --- |
| `-o, --output` | Output MP4 file path (default: `output/stickman.mp4`) |
| `--audio` | Optional voiceover audio file (`.wav` / `.mp3`) |
| `--bgm` | Optional background music file (looped at quiet volume) |
| `--write-srt` | Export captions to an `.srt` file |
| `--snapshots` | Save 1 preview `.png` per scene for quick visual checks |
| `--scale` | Resolution scale (use `0.5` for fast draft preview, `1.0` for full HD) |

## Files
- [SKILL.md](SKILL.md) — Agent skill workflow and instructions
- [scripts/render_stickman.py](scripts/render_stickman.py) — Local stickman animation renderer
- [references/storyboard-schema.md](references/storyboard-schema.md) — Full storyboard JSON reference
- [examples/demo_bug_fix.json](examples/demo_bug_fix.json) — 10-second sample storyboard

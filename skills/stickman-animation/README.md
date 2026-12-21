# Stickman & Story Stick-Cartoon Skill (`stickman-animation`)

Generate local 2D **Story Stick-Cartoon** (Timeless Moments style) and **Classic Stickman** animation videos (MP4) with native Phnom Penh Khmer voiceover (Gemini TTS Studio) or English — zero paid video API needed.

## Two Built-In Styles
1. **`story` (Default — Viral Story Stick-Cartoon):**
   - Big round ivory faces with thick charcoal outlines, expressive cartoon eyes & eyebrows (`angry`, `squint`, `shocked`, `smug`, `laugh`, etc.)
   - Hair (`bob`, `bun`, `curly`, `spiky`, `short`), colored outfits, accessories (`glasses`, `cap`, `tie`, `krama`, `crown`), and thin stick arms/legs
   - Illustrated scene backgrounds (`bg_image`) or warm storybook lighting backdrop
   - Bold white captions with thick black outline + native Phnom Penh Khmer voiceover (`gemini-3.8-flash-tts`, `Charon`)
2. **`classic` (Whiteboard / Minimal Stickman):**
   - Clean line-drawn stickman on `whiteboard`, `dark`, or `notebook` paper

## Requirements
- Python 3 + Pillow (`PIL`) + NumPy (`numpy`)
- `ffmpeg` and `ffprobe`
- Optional: Local Gemini TTS Studio (`http://127.0.0.1:8787/`) for Khmer voiceover

## Quick Start

### 1. Ask Your AI Agent
Khmer Story Stick-Cartoon (default):
```text
ប្រើ stickman-animation ធ្វើវីដេអូ Story Stick-Cartoon ភាសាខ្មែរ (9:16, 45s, សំឡេង Charon Phnom Penh) អំពី៖ ហេតុអ្វីគេដាក់កង់កៅស៊ូលើរថភ្លើង?
```

Classic Whiteboard Stickman:
```text
Use stickman-animation (classic whiteboard style) to make a 20-second 9:16 stickman video about deploying code on Friday.
```

### 2. Run the Renderer Directly (CLI)
Khmer Story Stick-Cartoon demo:
```bash
python3 skills/stickman-animation/scripts/render_stickman.py \
  skills/stickman-animation/examples/demo_story_khmer.json \
  -o output/demo_story_khmer.mp4 \
  --write-srt output/demo_story_khmer.srt \
  --snapshots output/previews
```

Classic whiteboard demo:
```bash
python3 skills/stickman-animation/scripts/render_stickman.py \
  skills/stickman-animation/examples/demo_bug_fix.json \
  -o output/demo_bug_fix.mp4 \
  --snapshots output/previews_classic
```

### CLI Flags
| Flag | Description |
| --- | --- |
| `-o, --output` | Output MP4 path (default: `output/stickman.mp4`) |
| `--audio` | Voiceover audio file (`.wav` / `.mp3`, e.g., from Gemini TTS Studio) |
| `--bgm` | Optional background music file (quietly looped) |
| `--write-srt` | Export captions to `.srt` |
| `--snapshots` | Save 1 preview `.png` per scene for visual QA |
| `--scale` | Resolution scale (`0.5` fast draft, `1.0` full HD) |

## Files
- [SKILL.md](SKILL.md) — Agent workflow & Khmer voiceover rules
- [scripts/render_stickman.py](scripts/render_stickman.py) — Local renderer (`story` + `classic`)
- [references/storyboard-schema.md](references/storyboard-schema.md) — Full JSON schema
- [examples/demo_story_khmer.json](examples/demo_story_khmer.json) — Khmer Story Stick-Cartoon demo
- [examples/demo_bug_fix.json](examples/demo_bug_fix.json) — Classic whiteboard stickman demo

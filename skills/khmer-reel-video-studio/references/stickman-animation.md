# Stickman & Story Stick-Cartoon Guide (`scripts/render_stickman.py`)

Local 2D stickman & **Story Stick-Cartoon** (*Timeless Moments* style) renderer using Python 3 + Pillow + NumPy + FFmpeg + macOS CoreText Khmer shaping (`scripts/render_text_macos.swift`).

## Styles
- **`story` (Default):** Big round ivory faces, thick charcoal outlines, expressive eyes/brows, clean minimalist hair/headwear (default to `short`, `bun`, `bald`, `bob`, or `hair: null` + `accessory: "cap"` — avoid `spiky`/`curly` unless explicitly requested), colored outfits, thin stick limbs, illustrated `bg_image` backdrops, bold outlined Khmer/English captions.
- **`classic`:** Clean whiteboard / dark / notebook line-drawn stickman.

## Workflow (Inside `khmer-reel-video-studio` Auto-All)
1. Generate dry single-take Khmer voiceover (`assets/audio/voice.wav`) and `timings.json` via the shared pipeline in `SKILL.md`.
2. Run pre-render sync gate (`verify_sync.py --audio assets/audio/voice.wav --timings timings.json --write-srt assets/subtitles/captions.srt`).
3. For `story` style, generate `2–4` clean illustrated backgrounds (`NO text, NO letters, NO characters, NO watermarks`) via `image-generator` and reference them via `bg_image` in `storyboard.json` (see [stickman-storyboard-schema.md](stickman-storyboard-schema.md)).
4. Render MP4 locked to `timings.json` + Khmer vowel-synced lip-sync:
   ```bash
   python3 "$SKILL/scripts/render_stickman.py" \
     storyboard.json \
     -o output/video.mp4 \
     --audio assets/audio/voice.wav \
     --timings timings.json \
     --write-srt output/captions.srt \
     --snapshots output/previews
   ```
   Optional: `--bgm assets/bgm.mp3`, `--scale 0.5` (fast preview).
5. Run mandatory post-render `verify_sync.py` (`<= 60ms` voice/video/CC check) + visually inspect `output/previews/scene_*.png` via `read_file` before delivery. **Khmer Text Gate:** `render_stickman.py` automatically routes all Khmer text (`text_card`, `title`, `speech`, `thought`, `label`, and bottom captions) through `render_text_macos.swift` (CoreText `Kantumruy Pro`); always visually confirm zero broken dotted circles (`◌`) on top badges, bubbles, AND bottom CC.

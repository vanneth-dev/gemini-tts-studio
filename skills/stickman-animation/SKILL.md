---
name: stickman-animation
description: Generate local 2D stickman animation videos (MP4) from a topic, idea, or script with articulated stickman rigs, expressive faces, props, speech bubbles, camera zoom/shake, comic SFX, captions (English and Khmer), and optional voiceover. Use whenever the user asks to make, generate, create, or edit a stickman animation, stick figure video, whiteboard stickman explainer, stickman comedy skit, or 2D stick-figure reel/YouTube video.
---

# Stickman Animation Video Generator

Build deterministic, zero-API-cost 2D stickman animation MP4 videos locally using `scripts/render_stickman.py` (Python 3 + Pillow + NumPy + FFmpeg).

Supports:
- **Aspect ratios:** `9:16` (`1080×1920`, Reels/Shorts/TikTok) and `16:9` (`1920×1080`, YouTube)
- **Themes:** `whiteboard` (default), `dark`, `notebook`
- **Languages:** English & Khmer (auto-detects Khmer font for captions and bubbles)
- **Audio:** Built-in comic SFX (`pop`, `whoosh`, `boing`, `ding`, `buzz`, `impact`, `typing`) + optional `--audio` voiceover and `--bgm` music

---

## Workflow

### 1. Confirm Missing Inputs (Skip if Supplied)
If the user only gave a rough request, ask **one short grouped question** for any missing items (with defaults):
- **Topic / Story:** What happens in the animation?
- **Aspect:** `9:16` (Vertical, default) or `16:9` (Horizontal)
- **Theme:** `whiteboard` (default), `dark`, or `notebook`
- **Language & Audio:** English or Khmer; SFX only (default) or add voiceover/BGM

If the user already provided the topic/style or says `AUTO`, use defaults and go straight to Step 2.

### 2. Write `storyboard.json`
Read [references/storyboard-schema.md](references/storyboard-schema.md) for all supported poses, expressions, accessories, props, camera controls, and SFX.

Save the project inside a dedicated folder (for example, `reels/<topic-slug>/` in this workspace, or a folder the user specifies):
- `storyboard.json` — scene-by-scene beats (aim for `2.5–4.5s` per scene so motion stays lively)
- Use distinct `color` or `accessory` (`glasses`, `cap`, `tie`, `crown`, `headband`) when 2+ stickmen share a scene.
- Pair every key action with a matching `sfx` event (e.g., `ding` on lightbulb, `buzz` on bug/error, `boing` on jump/celebrate, `whoosh` on walk/run entrance, `impact` on punch/fall).
- Keep speech bubbles short (`<= 6` words) and captions concise (`1–2` lines) so nothing crowds the frame.

### 3. Optional Voiceover (Only When Requested)
- If the user provides an audio file, pass `--audio <path>`.
- If the user wants generated Khmer/English TTS in Gemini TTS Studio, generate the voiceover first, check its duration with `ffprobe`, and adjust scene `duration` values in `storyboard.json` so total scene duration matches the audio.

### 4. Render MP4 + Preview Frames + SRT
Locate `SKILL_DIR` (the directory containing this `SKILL.md`) and run:

```bash
python3 "$SKILL_DIR/scripts/render_stickman.py" \
  storyboard.json \
  -o output/stickman.mp4 \
  --write-srt output/captions.srt \
  --snapshots output/previews
```

Optional flags:
- `--audio assets/voice.wav` — mix narration
- `--bgm assets/bgm.mp3` — loop quiet background music (`16%` volume)
- `--scale 0.5` — half-resolution fast draft preview before final `1.0` render

### 5. Visual QA & Verification
1. Inspect the generated PNGs in `output/previews/` (`scene_01.png` .. `scene_N.png`) using `read_file` to confirm:
   - No overlapping text, bubbles, or cut-off heads
   - Clean contrast and readable English/Khmer text
   - Props line up with characters (e.g., laptop on desk)
2. Verify the final MP4 stream metadata:
   ```bash
   ffprobe -v error -show_entries format=duration:stream=codec_name,width,height,r_frame_rate -of default=noprint_wrappers=1 output/stickman.mp4
   ```
3. If any scene has layout issues, tweak coordinates/durations in `storyboard.json` and re-render.

### 6. Deliver
Return clickable links to:
- `output/stickman.mp4`
- `output/captions.srt`
- `storyboard.json`
And summarize total duration, resolution, scene count, and any unrun checks.

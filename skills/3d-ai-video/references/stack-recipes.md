# 3D AI Video Stack Recipes

Copy-ready templates and commands for Veo 3.1, Blender 3D-Agent, ChatCut, Remotion, and FFmpeg.

## 1. Google Veo 3.1 Scene-to-Scene

### Per-Shot Prompt Template
Repeat `[Subject Bible]` and `[World & Lighting]` verbatim across every shot in the same video:

```text
Vertical 9:16, <4|6|8> seconds, silent <style: stylized 3D Chibi cartoon | 3D product commercial | cinematic 3D film>.
[Subject Bible]: <exact character/product description, wardrobe, colors, proportions>.
[World & Lighting]: <exact setting, key/rim light direction, palette; focal subject framed in upper 62%>.
[Camera]: <shot type, lens feel, single motivated camera move>.
[Action Continuity]: Start from <exit pose of previous shot>. <Main physical beat or gesture>. End on <clean pose ready for next cut>.
No dialogue, no lip movement, no music, no sound effects, no on-screen text, no captions, no watermark.
```

### Last-Frame Anchor Extraction (Pose Chaining)
Extract the last clean frame of shot `N` to feed as the image-to-video / reference anchor for shot `N+1`:

```bash
mkdir -p assets/anchors
ffmpeg -nostdin -v error -sseof -0.10 -i assets/raw/01.mp4 -frames:v 1 -y assets/anchors/01_end.png
```

---

## 2. Blender + 3D-Agent (MCP)

Use Blender + 3D-Agent when you need deterministic camera orbits, exact 3D UI/product geometry, or repeatable developer story sets.

### Typical MCP Server Entry (`mcpServers`)
*(Confirm the exact installed binary/package name before enabling; never hardcode secrets.)*

```json
{
  "mcpServers": {
    "blender-3d-agent": {
      "command": "uvx",
      "args": ["blender-mcp"],
      "env": {
        "BLENDER_HOST": "127.0.0.1",
        "BLENDER_PORT": "9876"
      }
    }
  }
}
```

### Fast 9:16 Silent Render Defaults (Blender Python)
- Engine: `BLENDER_EEVEE_NEXT` (fast iteration) or `CYCLES` with denoiser (final hero shot).
- Resolution: `1080 x 1920`, `30 fps`, color management `AgX`.
- Output: FFmpeg Video -> MPEG-4 (`H264`), audio codec `NONE` (silent clip for Stage 4).
- Headless CLI render:
  ```bash
  blender -b scene.blend -o //renders/shot_01_ -F FFMPEG -s 1 -e 150 -a
  ```

---

## 3. ChatCut Handoff Checklist

Use ChatCut for fast visual trimming and beat-level rough cuts:
1. Import silent 3D clips (`assets/raw/01.mp4..NN.mp4`) + locked dry voiceover (`assets/audio/voice.wav`).
2. Cut on speech beats (`2.0–3.5s` visual rhythm); trim AI morph/drift tails at the end of clips.
3. Export either:
   - **Option A (Silent video master):** `1080x1920`, `30 fps`, no burned-in captions -> pass to Remotion/FFmpeg for exact typography, karaoke captions, and final audio mix.
   - **Option B (Final cut):** Only if ChatCut handles your exact font and caption style cleanly.

---

## 4. Remotion + FFmpeg Assembly

### Remotion Composition Defaults
- Canvas: `width={1080}`, `height={1920}`, `fps={30}`, `durationInFrames={timings.totalFrames}`.
- Layer stack (bottom to top):
  1. `<OffthreadVideo muted src={staticFile(clip.path)} />` (silent 3D clips inside `<TransitionSeries>` or `<Sequence>` locked to `timings.json`).
  2. Optional hybrid 2D callout/diagram layer (only on technical beats).
  3. Live word-level caption pill centered in safe zone (`y: 1320..1480`).
  4. `<Audio>` tracks: normalized voiceover (`1.0`), ducked BGM (`0.08–0.12`), frame-locked SFX (`0.18–0.25`).

### FFmpeg Stitch + Audio Mix + Master Encode
Concatenate beat-trimmed silent clips, duck BGM under voiceover, and export compliant MP4:

```bash
# 1. Concat silent clips (same codec/size/fps)
ffmpeg -f concat -safe 0 -i clips.txt -an -c:v libx264 -pix_fmt yuv420p -r 30 -y video_silent.mp4

# 2. Mix voiceover + ducked BGM (-23 dB) with silent video
ffmpeg -i video_silent.mp4 -i voice_norm.wav -i bgm.mp3 \
  -filter_complex "[2:a]volume=-23dB[bgm];[1:a][bgm]amix=inputs=2:duration=first:dropout_transition=2,alimiter=limit=0.89[aout]" \
  -map 0:v:0 -map "[aout]" -c:v copy -c:a aac -ar 48000 -b:a 192k -movflags +faststart -y final.mp4
```

### Quick Verification (`ffprobe`)
```bash
ffprobe -v error -select_streams v:0 -show_entries stream=width,height,r_frame_rate,pix_fmt,duration -of default=noprint_wrappers=1 final.mp4
```

# Stylized 3D ModernGL Cartoon (`scripts/render_moderngl3d.py` + `storyboard.json`)

Build fast GPU-rendered `9:16` (`1080×1920`, `30 fps`) stylized 3D animated shorts in Python (**ModernGL + Apple Metal OpenGL 4.1**, no Blender, no headless browser) with rim lighting, planted-feet walking, snow/breath particles, and Khmer `Kantumruy Pro` captions — controlled from a clean **`storyboard.json`** (or optional custom `scene.py`) inside `$STUDIO/studio/projects/<topic-slug>/`.

> **Engine:** `skills/khmer-reel-video-studio/scripts/render_moderngl3d.py` → `$STUDIO/studio/animation-engine/` (adapted from Apache 2.0 `nocodehack/animation-engine`; preserve `LICENSE` and `NOTICE`).

---

## 1. Project Folder Layout (Matches Your Studio)
```text
studio/projects/<topic-slug>/
├── assets/
│   ├── script.txt
│   ├── audio/voice.wav
│   └── subtitles/captions.srt
├── timings.json
├── storyboard.json        ← Easy JSON control (or custom scene.py)
└── output/
    ├── video.mp4
    ├── captions.srt
    ├── thumbnail.png
    └── post.txt
```

---

## 2. `storyboard.json` Schema (Easy Control)

```json
{
  "title": "Snow Day Deploy",
  "fps": 30,
  "world": "clearing",
  "light": "dawn",
  "snow": true,
  "cast": [
    { "id": "dev", "preset": "dew" },
    { "id": "friend", "preset": "pip" }
  ],
  "scenes": [
    {
      "id": "hook",
      "startSec": 0.0,
      "endSec": 3.5,
      "light": "dawn",
      "camera": { "preset": "push_in", "focus": [0, 0] },
      "characters": [
        { "id": "dev", "pos": [-1.2, 0.2], "pose": "wave", "expression": "smile", "talking": true },
        { "id": "friend", "pos": [1.2, 0.3], "endPos": [0.4, 0.4], "expression": "surprised" }
      ]
    }
  ]
}
```

### Supported Controls
| Field | Options |
| --- | --- |
| `world` | `"clearing"` (snowy forest), `"village"` (houses + lanterns), `"alpine"` (tower + bridge + mountain) |
| `light` | `"dawn"`, `"noon"`, `"dusk"`, `"night"`, `"alpine"` |
| `cast[].preset` | `"dew"`, `"pip"`, `"ren"`, `"skier"`, `"guest"`, `"fur"`, `"gunner"`, `"mayor"`, `"owner"`, `"waiter"`, `"baker"`, `"driver"`, `"flat"`, `"bowler"`, `"brim"` (or override `style`, `skin`, `body`, `clothes`, `hair`, `hat`) |
| `camera.preset` | `"wide"`, `"medium"`, `"closeup"`, `"push_in"`, `"low"` (or custom `pos`/`endPos`/`target`/`endTarget`/`fov` or raw `keys`) |
| `characters[].expression` | `"neutral"`, `"smile"`, `"surprised"`, `"squint"`, `"determined"`, `"sad"`, `"blink"` |
| `characters[].endPos` | Set `[x, z]` different from `pos` for automatic planted-feet `walk()` (add `"running": true` to sprint) |

---

## 3. Commands (AUTO-RUN: Fast Preview → Full Render → QA)

> **MANDATORY AUTO-RUN:** When local shell tools are available, **run these commands yourself end-to-end** (`render_moderngl3d.py` → `qa_video.py` → inspect frames). NEVER stop after writing `storyboard.json` and ask the user to run the render command in their terminal.

1. **Pre-render Khmer voice + alignment** (Steps 1–3 in `SKILL.md` → `assets/audio/voice.wav` + `timings.json`).
2. **Fast single-frame preview (`--still <sec>` + `--draft`):**
   ```sh
   .venv/bin/python3 "$SKILL/scripts/render_moderngl3d.py" \
     --storyboard storyboard.json \
     --timings timings.json \
     --still 1.5 --draft \
     --out output/preview.png
   ```
3. **Full `1080×1920` render + audio mux:**
   ```sh
   .venv/bin/python3 "$SKILL/scripts/render_moderngl3d.py" \
     --storyboard storyboard.json \
     --timings timings.json \
     --audio assets/audio/voice.wav \
     --out output/video.mp4
   ```
   *(Pass `--scene scene.py` instead of `--storyboard` for full custom Python ModernGL scenes — see `$STUDIO/studio/animation-engine/engine/SCENE_API.md`.)*
4. **Mandatory QA gate:**
   ```sh
   .venv/bin/python3 "$SKILL/scripts/qa_video.py" \
     --video output/video.mp4 \
     --audio assets/audio/voice.wav \
     --timings timings.json \
     --srt output/captions.srt
   ```

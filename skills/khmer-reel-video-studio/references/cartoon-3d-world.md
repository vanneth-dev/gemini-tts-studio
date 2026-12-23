# 2D Card-in-3D World Cartoon (`scripts/render_cartoon3d.py` + `storyboard.json`)

Build vertical `9:16` (`1080×1920`) or horizontal `16:9` (`1920×1080`) `30 fps` story videos with **flat 2D card characters** (3D IK skeleton, planted feet, cylinder-wrapped clothes, light-following face shade, Khmer vowel lip-sync) inside a **painted 3D world** (Three.js + Remotion), controlled from a single clean **`storyboard.json`** inside `$STUDIO/studio/projects/<topic-slug>/`.

> **Engine:** `skills/khmer-reel-video-studio/scripts/render_cartoon3d.py` → `$STUDIO/studio/cartoon-shorts-kit/engine/` (built on MIT-licensed `WinkLore/cartoon-shorts-kit`).

---

## 1. Project Folder Layout (Matches Your Studio)
```text
studio/projects/<topic-slug>/
├── assets/
│   ├── script.txt
│   ├── audio/voice.wav
│   └── subtitles/captions.srt
├── timings.json
├── storyboard.json        ← Easy JSON control (world, cast, props, scenes, camera, poses)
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
  "title": "Fix 1 Line",
  "aspect": "9:16",
  "fps": 30,
  "world": "office",
  "timeOfDay": "afternoon",
  "cast": [
    { "id": "dev", "shirt": "#2F62C9", "shirtStyle": "jacket", "accent": "#F2B92E", "hat": "none", "hairColor": "#241E1C" },
    { "id": "friend", "shirt": "#E54826", "shirtStyle": "striped", "hat": "bandana", "hatColor": "#F5B72A" }
  ],
  "props": [
    { "type": "desk", "pos": [0, -1.1] },
    { "type": "laptop", "pos": [0, -1.05], "y": 0.78 },
    { "type": "coffee", "pos": [0.55, -0.95], "y": 0.78 },
    { "type": "server", "pos": [-1.8, -1.6] }
  ],
  "scenes": [
    {
      "id": "hook",
      "startSec": 0.0,
      "endSec": 3.5,
      "camera": { "preset": "push_in", "focus": [0, 0] },
      "characters": [
        { "id": "dev", "pos": [-0.65, 0.2], "pose": "point", "expression": "smug", "talking": true },
        { "id": "friend", "pos": [0.75, 0.3], "pose": "think", "expression": "worried" }
      ]
    }
  ]
}
```

### Supported Controls
| Field | Options |
| --- | --- |
| `world` | `"office"`, `"cafe"`, `"park"`, `"deck"`, `"stage"` |
| `timeOfDay` | `"afternoon"`, `"dawn"`, `"night"` (can also override per scene) |
| `cast[].shirtStyle` | `"plain"`, `"striped"`, `"jacket"` |
| `cast[].hat` | `"none"`, `"bandana"`, `"straw"`, `"tricorn"` |
| `props[].type` | `"desk"`, `"laptop"`, `"coffee"`, `"server"`, `"barrel"`, `"crate"`, `"table"`, `"chair"`, `"tree"`, `"lamp"` |
| `camera.preset` | `"wide"`, `"medium"`, `"closeup"`, `"low"`, `"high"`, `"push_in"` (or custom `pos`, `endPos`, `target`, `endTarget`, `fov`, `roll`) |
| `characters[].pose` | `"idle"`, `"talk"`, `"point"`, `"wave"`, `"panic"`, `"shrug"`, `"think"`, `"celebrate"`, `"salute"`, `"sit"` |
| `characters[].expression` | `"neutral"`, `"happy"`, `"smile"`, `"laugh"`, `"surprised"`, `"shocked"`, `"angry"`, `"sad"`, `"smug"`, `"worried"` |
| `characters[].endPos` | Set `[x, z]` different from `pos` for automatic planted-feet `stepWalk()` |
| `characters[].talking` | `true` drives Khmer vowel lip-sync (`talkKhmer`) from `timings.json`; mouth closes during pauses |

---

## 3. Commands (AUTO-RUN: Fast Preview → Full Render → QA)

> **MANDATORY AUTO-RUN:** When local shell tools are available, **run these commands yourself end-to-end** (`render_cartoon3d.py` → `qa_video.py` → inspect frames). NEVER stop after writing `storyboard.json` and ask the user to run the render command in their terminal.

1. **Pre-render Khmer voice + alignment** (Steps 1–3 in `SKILL.md` → `assets/audio/voice.wav` + `timings.json`).
2. **Fast single-frame preview (`--still` + `--draft`):**
   ```sh
   python3 "$SKILL/scripts/render_cartoon3d.py" \
     --storyboard storyboard.json \
     --timings timings.json \
     --still 45 --draft \
     --out output/preview_f45.png
   ```
3. **Full `1080×1920` render + audio mux:**
   ```sh
   python3 "$SKILL/scripts/render_cartoon3d.py" \
     --storyboard storyboard.json \
     --timings timings.json \
     --audio assets/audio/voice.wav \
     --out output/video.mp4
   ```
   *(Add `--draft` for fast `540×960` test MP4; use `--gl swangle --concurrency 1` if GPU WebGL fails; add `--no-captions` for clean render.)*
4. **Mandatory QA gate:**
   ```sh
   python3 "$SKILL/scripts/qa_video.py" \
     --video output/video.mp4 \
     --audio assets/audio/voice.wav \
     --timings timings.json \
     --srt output/captions.srt
   ```

---

## 4. Advanced Custom 3D Sets (Optional)
If a story needs a custom Three.js set beyond the 5 built-in worlds, add a new branch in `$STUDIO/studio/cartoon-shorts-kit/engine/worlds.ts` or copy `$STUDIO/studio/cartoon-shorts-kit/examples/pirate_ship/` and consult `$STUDIO/studio/cartoon-shorts-kit/references/` (read only the reference for the step you are in).

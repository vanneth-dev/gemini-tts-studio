# Blender 3D Cinema & Hybrid 3D Production (`blender-3d-production.md`)

Use Blender **only when true 3D lighting, PBR materials, depth-of-field, or cinematic camera motion genuinely makes the video better** than 2D/Cocoa/ModernGL. For everything else, **keep the existing skill engines** (Cocoa `scene.m` for crisp code tutorials, `render_stickman.py` for 2D stories, Gemini Omni for realistic human acting).

---

## 1. Decision Rule: When to Use Blender vs. Keep Existing Engines

| Use **Blender 3D** (When It Upgrades Quality) | **Keep Existing Skill Engines** (Faster / Sharper) |
| --- | --- |
| **3D Hardware / System Metaphors:** RAM sticks, CPU die, GPU, SSD, server racks, database cylinders, network nodes with metallic/glass PBR materials | **Coding Tutorials & Terminal Spotlights:** Keep Cocoa (`scene.m` / `render.py`) for pixel-sharp monospace code, syntax highlighting, and 15s renders |
| **3D Product / App / Device Showcases:** Phone/laptop hero reveals, floating UI cards in 3D space, studio cyclorama lighting | **2D Stickman / Chibi / Bold Vector / Paper Cutout:** Keep `render_stickman.py` and 2D engines |
| **Hybrid 3D Hero Hook (0–5s) + 2D Tutorial:** Cinematic 3D intro/metaphor clip spliced seamlessly before crisp Cocoa 2D code scenes | **UI/UX Comparisons & Data Tables:** Keep Bento/Cocoa 2D layouts |
| **Stylized 3D Shorts & Studio Title Cards:** Smooth camera orbits, soft shadows, rim lighting, depth-of-field without cloud video API credits | **Realistic Human Hands / Fluid Acting / Complex Physics:** Keep Gemini Omni / Veo (`khmer-omni-video.md`) |

> **Automatic Fallback Rule:** Always check `which blender` (or `/Applications/Blender.app/Contents/MacOS/Blender`). If Blender is not installed, or if a Blender render fails/exceeds time budget, **automatically fall back** to the existing engine (`pixar-keyframes-motion.md`, `moderngl-3d-cartoon.md`, or `scene.m`) without blocking delivery.

---

## 2. Two Supported Blender Workflows

1. **Live Blender MCP Session (Preferred inside Gemini macOS Client):**
   - When Blender is running with Blender MCP connected, inspect the live scene first (`blender_get_scene_info`), prefer structured tools (`blender_create_mesh`, `blender_apply_material`, `blender_setup_lighting`, `blender_frame_camera`, `blender_viewport_snapshot`), and use `blender_execute_python` for procedural 3D rigs, `timings.json`-locked keyframing, and EEVEE Next batch frame rendering. Never create scratch/probe test objects.
2. **Headless Batch Render (`blender -b --python render_blender.py`):**
   - When running in an unsandboxed shell with direct `/Applications/Blender.app` execution permission, run `blender -b --python render_blender.py` to render silent frames (`1080×1920 @ 30fps` or `1920×1080 @ 30fps`) with **EEVEE Next** (`BLENDER_EEVEE_NEXT` on Blender 4.2+ / `BLENDER_EEVEE` on 3.x–4.1), Metal GPU, `16–32` samples, studio 3-point lighting, and Principled BSDF materials.
   - If shell execution of `Blender.app` is blocked by sandbox permissions and Blender MCP is not connected, **automatically fall back** to the existing local engine (`pixar-keyframes-motion.md`, `moderngl-3d-cartoon.md`, or Cocoa `scene.m`).

---

## 3. Mandatory Sync, Khmer Typography & Composition Rules

1. **Same Locked Clock (`timings.json`):**
   - Lock `assets/audio/voice.wav` → run **Acoustic Clause-Locked** `align_captions.py` (`gemini-acoustic-clauses`) → verify `timings.json` with `verify_sync.py` **before** rendering Blender frames.
   - Set Blender scene `fps = timings["fps"]` (`30`), `frame_start = 0`, `frame_end = timings["totalFrames"] - 1` (or exact clip frame range for Hybrid hooks), `resolution_x = 1080`, `resolution_y = 1920` (`9:16`) or `1920 × 1080` (`16:9`).
2. **Voice-to-Object Focus ("Say A → Animate A"):**
   - Keyframe subtle 3D focus cues directly on `animations[].startSec * fps` in `timings.json`: gentle scale lift (`1.0 → 1.06`), emission rim highlight, or smooth camera push-in (`10–15` frames ease-out) while softly dimming non-focused objects.
3. **CRITICAL — NEVER Render Khmer Text Inside Blender 3D Text Objects:**
   - Blender's built-in 3D font engine does **not** perform proper HarfBuzz/CoreText Khmer shaping and will break `្` subscripts and vowels.
   - Use Blender **only** for 3D visuals, icons, and short ASCII/code props (`C++`, `RAM`, `0x1A`).
   - Composite **all Khmer titles and Live Active Captions (`Kantumruy Pro`)** in the final pass (Cocoa / CoreText or Pillow+HarfBuzz overlay over the silent Blender MP4) inside the `9:16` / `16:9` safe zones.
4. **Silent 3D Render + Studio Audio Mix + Mandatory QA:**
   - Export silent H.264 (`yuv420p`) video from Blender (or PNG sequence → FFmpeg).
   - Mix `assets/audio/voice.wav` + `mix.go` 12-SFX/BGM + Khmer captions into `output/reel.mp4` (or `output/video.mp4`).
   - Run mandatory post-render `verify_sync.py` and `qa_video.py` — **0 errors, 0 warnings** before delivery.

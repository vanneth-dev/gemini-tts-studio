---
name: 3d-ai-video
description: End-to-end 3D AI video workflow combining Google Veo 3.1, Blender 3D-Agent (MCP), ChatCut, and Remotion or FFmpeg assembly with voiceover and captions. Use whenever the user asks to create, plan, configure, or debug a 3D AI video, 3D animation pipeline, Veo 3.1 scene-to-scene clip generation, Blender 3D-Agent camera/scene automation, ChatCut timeline editing, or assembling silent 3D clips with Remotion, FFmpeg, and TTS narration—even if they just say "make a 3D video", "3D workflow", or mention any of these tools.
---

# 3D AI Video Workflow

Build real 3D and cinematic AI videos using a clean, modular stack instead of fighting one tool to do everything. Lock the audio clock first, generate **silent, text-free 3D clips** with the right engine, then assemble, caption, and mix in code or a timeline editor.

## 1. Choose the Right Engine (Routing Table)

Pick the generator based on the host environment and the visual need:

| Need / Host | Primary Engine | Why |
| ----------- | -------------- | --- |
| **Gemini / Antigravity host** — expressive characters, cinematic 3D stories, fast b-roll | **Google Veo 3.1** | Best native motion, lighting, and stylized 3D acting without local GPU setup. |
| **Claude Code / local Blender** — exact camera moves, CAD/UI geometry, repeatable 3D dev stories | **Blender + 3D-Agent (MCP)** | Deterministic camera paths, exact framing, reusable rigs/props, zero AI text distortion. |
| **macOS without Blender** — simple 3D orbits, USDZ objects, product turntables | **SceneKit / Metal (Swift)** | Native fast local 3D renders on Apple Silicon with no heavy installs. |
| **Tech explainer / SaaS / Code** | **Hybrid (Veo 3.1 or Blender Hook + Remotion/FFmpeg 2D)** | 3D hook grabs attention (0–6s); crisp 2D/Remotion handles code, charts, and UI. |
| **Fast rough cut / script-based timeline editing** | **ChatCut** | Rapidly trim, reorder, and audition clip timing before final code/FFmpeg polish. |

> **Do not** fake 3D video with flat 2D slides or Ken Burns zoom on still images.
> **Do not** install heavy local AI video models (ComfyUI, WanGP, Phosphene) unless the user explicitly asks and approves.

## 2. Five-Stage Pipeline

Follow this order so visuals never drift out of sync with speech:

### Stage 1 — Lock Script & Audio Clock First
1. Write the short spoken script and beat list before generating any 3D clips.
2. Generate one continuous `1.0x` voiceover (e.g., Gemini TTS `Charon` or user recording) and normalize to `48 kHz`, `-16 LUFS`, true peak `<= -1.5 dBTP`.
3. Extract word-level timestamps (`timings.json`) and map each scene's exact start/end duration. Never generate video blindly and stretch/loop it later.

### Stage 2 — Write a Continuity Bible
Define a short, verbatim **Continuity Bible** once per project and reuse it across every Veo 3.1 prompt or Blender scene:
- **Subject:** Exact character/product silhouette, outfit, colors, and proportions. *(Default for Khmer 3D stories: orange-hoodie Chibi lead in a matching cartoon world; keep realistic human avatars out unless requested.)*
- **World & Light:** Fixed setting, key light direction, rim light color, and lens feel.
- **Framing:** For `9:16` vertical (`1080x1920`), keep focal action and gestures inside the **upper 62%** (`x: 72..930`, `y: 220..1560`) so lower-third captions never cover faces or hands.

### Stage 3 — Generate Silent, Text-Free 3D Clips
- **Always generate silent clips with no burned-in text or watermarks.** Voiceover, SFX, and captions belong in Stage 4.
- **Single-shot first:** If total duration fits in one model pass (e.g., `<= 8s` on Veo 3.1), generate one continuous clip.
- **Chained multi-clip:** For longer videos (`20–60s`), split along speech beats, match exit-to-entry poses, and chain clips using last-frame anchors (Veo 3.1) or shared `.blend` camera keyframes (Blender 3D-Agent).
- See [references/stack-recipes.md](references/stack-recipes.md) for Veo 3.1 prompt templates, last-frame anchor extraction, and Blender 3D-Agent MCP setup.

### Stage 4 — Timeline Edit & Programmatic Assembly
Choose the cleanest finisher for the job:
- **ChatCut:** Use when iterating visually on pacing, trimming dead frames, or testing alternate clip orders. Export clean silent video tracks or an edit list.
- **Remotion:** Use when adding reactive typography, animated callouts, hybrid 2D code/diagram scenes, or karaoke word-by-word captions synced to `timings.json`.
- **FFmpeg (or Go + FFmpeg):** Use for deterministic fast stitching (`xfade` or hard beat cuts), audio ducking (BGM `-22` to `-24 dB` under speech, SFX `-18` to `-14 dB`), and final H.264 encoding.

### Stage 5 — Final Export & Verification
- **Master spec:** `1080x1920` (9:16) or `1920x1080` (16:9), `30 fps`, H.264 (`yuv420p`), AAC `48 kHz`, final loudness `<= -1.0 dBTP`.
- **Frame 0 check:** Never start on a black frame; hook visually in `0–3s` with a beat shift every `2.0–3.5s`.
- **Verify with `ffprobe`:** Confirm resolution, fps, duration match against voiceover, and zero clipped audio before delivering.

## 3. When to Read References

Read [references/stack-recipes.md](references/stack-recipes.md) when you need:
- Copy-ready **Veo 3.1** prompt templates and FFmpeg last-frame anchor commands.
- **Blender + 3D-Agent MCP** configuration and headless render flags.
- **ChatCut** handoff checklist.
- **Remotion + FFmpeg** stitching, audio ducking, and export commands.

## 4. Safety & Workspace Rules
- Never print or commit API keys (`.env`, Gemini/Veo keys, MCP tokens). Reference variable names only.
- Ask before installing packages (`remotion`, Blender add-ons, Python deps) or running destructive commands.
- Respect project-specific style sheets (e.g., `style-sheet.md` or `khmer-reel-video-studio`) when working inside a repo that defines them.

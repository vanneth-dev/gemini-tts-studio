# Engines, Visual Modes, AI Models & Audio Palettes

Load this reference when recommending the best format for the user's topic, choosing a video engine, selecting AI models, or customizing music/SFX.

---

## 1. Smart Topic → Best-Choice Recommendation Matrix

Always match the user's topic to the **single best-fit package** below and explain *why* in 1 short Khmer line before offering `យកតាមការណែនាំ` or `កែជម្រើស`.

| User's Topic Type | #1 Recommended Engine & Visuals | Best BGM | Best Tone / Delivery |
| --- | --- | --- | --- |
| **Funny Dev Skit / What-If / Real-Life / Folktale 2D Animation** | **2D Lively Animation Engine** ([2d-story-video.md](2d-story-video.md)) — Style E (Khmer Stick Cartoon) for general stories and skits, A for What-If (10s chained clips), B for illustrated parallax, C for tech overlays, D for paper cutout | `Playful Comedy Pluck` (dev) / `Khmer Modern Acoustic` or ambient pad (life/folktale) | Playful Senior Bro (`Charon`) or Warm Storyteller (`Sreymom`) |
| **3D Animated Story / Character Short** | **Pixar-style 3D with character-locked keyframes** ([pixar-keyframes-motion.md](pixar-keyframes-motion.md)) — consistent characters and camera direction | `Playful Comedy Pluck` | Playful Senior Bro + subtle chuckle (`សើចតិចៗ`) |
| **Coding Tutorial / System Design / Bug Trace / API / Data Race** | **Go + FFmpeg + Cocoa** (`RENDER.md`) or **Remotion 2D** — Tech Terminal / Whiteboard + downloaded Devicon/3D icons (pixel-sharp code) | `Lo-Fi Tech Chill` or `Upbeat Reels Tech Beat` | Clear Practical Explainer (warm, crisp) |
| **UI/UX Design / SaaS / Web App / Tool Comparison** | **Real UI/UX Screenshots + Bento / Remotion 2D** (or **Hybrid**: AI Hook + Real UI) — authentic visual proof | `Corporate Clean / Apple Minimal` | Calm Pro or Peer Reviewer |
| **AI / Cybersecurity / Tech News / Myth-Busting ("90% ធ្វើខុស!")** | **Hybrid (Lively AI / Pixar Hook + Neon / Bento Diagrams)** — scroll-stopping hook + sharp facts | `Cyber Synthwave` or `Suspense Pulse` | Punchy Myth-Buster (witty, direct) |
| **Documentary / Tech History / Startup Story / Khmer Business & Culture** | **Cinematic AI Video** ([veo-3d-scene-to-scene.md](veo-3d-scene-to-scene.md)) if video tool is active, else **Pixar 3D / Documentary Kit** | `Cinematic Documentary` or `Khmer Modern Acoustic` | Storytelling / Calm Pro (no chuckle) |
| **Product Ad / App Launch / 3D Product Showcase** | **Promo Preset** ([pro-editing-presets.md](pro-editing-presets.md) #4) + Real UI/Product or **3D Product** (`camera-production.md`) — show product in first 2s | `Upbeat Reels Tech Beat` | Crisp High-Converting Promo |
| **Personal Vlog / Direct Advice / Hands-On Demo (User Footage)** | **Camera-Style Presenter** ([camera-production.md](camera-production.md)) — keep original voice & natural cuts | `Lo-Fi Tech Chill` or `No BGM` | Natural Conversational |

> **Rule:** Honor any explicit user override first. If the topic spans two categories (e.g., *funny bug story with real code*), recommend **Hybrid** (Pixar 3D or AI hook + crisp Terminal/Bento diagram) and state why in Khmer.

---

## 2. 3D Video Engine Routing

Apply the [quality criteria](../SKILL.md) before choosing a renderer. Treat rankings as style suggestions. Preserve approved footage.

| Priority | Engine | Best For | Reference / Script |
| --- | --- | --- | --- |
| **1** | **Blender 3D Cinema / Hybrid 3D Hook (Blender MCP / EEVEE Next)** | Use **only when true 3D makes the video noticeably better** (3D hardware/RAM/server metaphors, 3D product showcases, PBR studio lighting, depth-of-field, or a cinematic 3D opening hook spliced into a Cocoa 2D tutorial). Composite Khmer captions outside Blender (never Blender 3D Khmer text). If Blender isn't needed or unavailable, keep existing engines below. | [blender-3d-production.md](blender-3d-production.md) · Blender MCP / `blender -b` |
| **2** | **Pixar 3D Character-Locked Keyframes + Cinematic Cocoa Motion** | For shots that require a consistent approved character and controlled camera movement without video generation credits. | [pixar-keyframes-motion.md](pixar-keyframes-motion.md) · `scripts/render_pixar.m` |
| **3** | **Code-Driven 3D Motion Graphics** | Precision camera moves, procedural 3D, or developer stories without AI video APIs (Swift SceneKit `Chibi.swift` / `CartoonLead.swift` / `AnimeLead.swift`, or Remotion + Three.js). | [camera-production.md](camera-production.md) · `references/Chibi.swift` |
| **4** | **3D Gen Lively Video (Veo 3.1 / Gemini Omni / Kling 4.0 / MiniMax H3 / Seedance 2.6)** | Real moving cloud AI-generated 3D/cinematic video clips when requested or best for the shot (see [video-models-reference.md](video-models-reference.md) for verified Dec 2026 specs, pricing, and Cambodia API access; do NOT install local AI video servers like Phosphene, WanGP, or ComfyUI, and NEVER recommend discontinued OpenAI Sora). Never silently substitute stills/2D when the user chooses this mode. | [video-models-reference.md](video-models-reference.md) · [veo-3d-scene-to-scene.md](veo-3d-scene-to-scene.md) · `scripts/generate_ai_video.py` |

### Guided Mode Khmer Prompt for 3D Customization

Choose automatically. Show these options only if the user asks to customize the renderer.
1. **Pixar 3D Character-Locked Keyframes + Cinematic Motion** — exact `thumbnail.png` Pixar character in every scene, fast local Cocoa render, zero video API key.
2. **Code-Driven 3D Motion Graphics** — Swift SceneKit or Remotion + Three.js locked to `timings.json`.
3. **3D Gen Lively Video (Veo 3.1 / MiniMax H3 / Kling 4.0 / Gemini Omni)** — full-motion cloud AI video clips (or Hybrid 3D hook + 2D/3D motion). See [video-models-reference.md](video-models-reference.md) for current pricing & specs.

### Rules for AI Lively Video (Option 3)

- **Full One-Shot First, Clip-by-Clip Only When Needed:** If the active video model can generate the entire target duration in one pass, generate one full video directly (`assets/raw/full.mp4`). Split into chained clips (`01.mp4 .. NN.mp4`) and merge seamlessly only when duration exceeds the single-shot limit.
- **Zero-Manual-Shell Execution:** For local production with shell access, execute every step end-to-end automatically (`generate_ai_video.py` → strip AI audio → sync voice + captions → `output/reel.mp4`). Never install or run local AI video servers (Phosphene, WanGP, ComfyUI). Never ask the user to manually run shell scripts unless the host blocks shell execution.
- **Silent Video Handoff:** Always lock narration first, request silent 9:16/16:9/1:1 video (no dialogue, music, SFX, or text), strip any returned audio (`ffmpeg -i raw.mp4 -map 0:v:0 -c:v copy -an shot.mp4`), and composite locked voice + captions + SFX once at target resolution @ 30fps.
- **Character Continuity:** Lock the Character Bible verbatim ([prompt-engineering-templates.md](prompt-engineering-templates.md)) + Hero Reference Keyframe (`assets/thumb_bg.jpg` or FLUX.2 `[pro]` turnaround sheet). Default Chibi lead (`references/Chibi.swift` — orange hoodie, big expressive eyes, red sneakers) with expressive upper-62% gestures and pose-to-pose continuity.

---

## 3. 2D, Hybrid, Camera & External Editor Options

| Mode | When to Recommend |
| --- | --- |
| **Go + FFmpeg (+ macOS Cocoa)** | Daily tech reels, diagrams, code tracing, and data charts (`RENDER.md`, `scripts/render.py`, `scripts/scene.m`). |
| **Remotion 2D Pro Motion Graphics** | Rich React/SVG spring choreography, animated charts, bar races, and interactive UI mockups. |
| **Hybrid (AI Hook + 2D/UI)** | Viral tech reels: lively AI video opening hook/metaphor + crisp 2D diagrams or real UI captures. |
| **Camera-Style Video** | Short film (`ភាពយន្តខ្លី`), tutorial (`វីដេអូបង្រៀន`), YouTuber presenter (`និយាយមុខកាមេរ៉ា`), or 3D product (`បង្ហាញផលិតផល 3D`). Follow [camera-production.md](camera-production.md). |
| **CapCut Desktop Prep** | Trimmed clips, mastered voiceover, `.srt`, and B-roll ready for CapCut Desktop. |

### Imagery Sourcing Modes

1. **Real UI/UX & Live Screenshots** — dashboards, official docs, web apps inside animated browser/phone frames (auto-recommend for UI/UX, SaaS, tools, tutorials).
2. **AI Gen Images (`image-generator`)** — custom focal art and narrative scenes (auto-recommend for stories and metaphors).
3. **User Photos / Folder** — stage user-provided images in `assets/images/` with Ken Burns framing.
4. **Hybrid (Real UI/Photo + AI Gen)** — real UI/photos for key beats + custom AI focal art & `thumbnail.png`.
5. **Pure Diagrams & Charts** — clean animated diagrams/UI mockups without photos.

---

## 4. Google AI Pro Model Recommendations

In Gemini and Antigravity, use Gemini reasoning models for recommendations, execution, fallbacks, and Orchestrator roles (exclude Claude models to conserve quota). State the recommended model and one concrete reason before generation; say *"Using [model]"* only when actually selected and accessible.

| App | Choice | Best For |
| --- | --- | --- |
| Gemini | Auto | Quick questions, titles, caption variants |
| Gemini | Helium | Khmer script drafts, caption translation, shot prompt edits |
| Gemini | Neon | Multi-scene planning, continuity, camera direction, timing |
| Antigravity | Gemini Helium / Hydrogen | Focused code/test loops (Helium) or routine project work (Hydrogen) |
| Antigravity | Gemini Neon / Carbon | Multi-step production planning (Neon) or complex renderer debugging (Carbon) |
| Antigravity | Orchestrator | Pair Neon (planner) + Hydrogen (executor) for end-to-end builds |

For media tools (image, video, TTS, music), name the actual model offered by the tool and confirm API access before proposing paid API workflows. Refresh availability against official Gemini / Antigravity docs when needed.

---

## 5. Audio Palettes (BGM & 12-SFX Studio Mixer)

### Background Music (Sidechain Voice-Ducked, `-24 dB` Voice-Safe)

| Preset | Best Fit |
| --- | --- |
| `Lo-Fi Tech Chill` | Coding tutorials, architecture diagrams, study tips |
| `Upbeat Reels Tech Beat` | Fast tips, speed races, viral hooks |
| `Playful Comedy Pluck` | Funny dev mistakes, Bro jokes & memes |
| `Cyber Synthwave / Future` | AI, security, hacking, Neon kit |
| `Cinematic Documentary` | Stories, history, startup deep dives |
| `Corporate Clean / Apple Minimal` | Business, SaaS, Bento comparisons |
| `Suspense / Investigation Pulse` | Security warnings, myth-busting (`"90% ធ្វើខុស!"`) |
| `Khmer Modern Acoustic / Fusion` | Cambodian culture, local business, warm stories |
| `No BGM (Voice + SFX Only)` | Clean podcast/voice punch (`--no-bgm`) |
| `Custom BGM` | Place at `assets/audio/bgm.mp3` or `.wav` (auto-ducked with 1s fades) |

### 12-SFX Palette (`scripts/mixer/mix.go` — `<50ms`, `-1 dBFS`, `48 kHz`)

- **Sounds:** `pop` (hook/card), `whoosh` (scene cut), `click` (UI/terminal), `boom` (warning), `boing` (comedy), `chime` (outro/success), `coin` (win/100x), `riser` (suspense), `ding` (step reveal), `glitch` (bug/crash), `thud` (stamp `❌`/`✅`), `camera` (flash snap).
- **Intensity presets:** `Creator Reels Punchy (Recommended)`, `Clean Minimal`, `Comedy Arcade`, or `No SFX` (`--no-sfx`).
- **Tactile Mouse Click Rule:** When SFX are enabled, every animated mouse click on a button/menu/card MUST have `"sfx": "click"` logged at the exact click frame in `timings.json` (`0.90–0.92` gain, bypassing cooldown)—never animate a silent mouse click.
- **Mix hygiene:** 3-frame micro-fades, `0.33s` cooldown (except clicks), subtle `0.80` voice ducking on heavy hits.

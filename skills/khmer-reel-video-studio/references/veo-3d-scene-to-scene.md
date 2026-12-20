# Veo 3.1 / Local AI Lively Video Scene-to-Scene Workflow

Use this workflow when the user explicitly selects **3D Gen Lively Video (Local AI / Veo 3.1 / Gemini Omni)** or **Cinematic AI Video** (`1080x1920`, `30 fps`, or `16:9` when requested) with **Gemini TTS** (`Charon`) and **FFmpeg or Remotion** assembly. *(For the default fast 3D workflow with zero video API key, use [pixar-keyframes-motion.md](pixar-keyframes-motion.md).)*

**Core Rule — Real 3D / Cinematic Video, NOT Motion Graphics:** Never fake a 3D or AI video using 2D motion-graphics cards, flat diagram slides, or Ken Burns zoom/pan on still images. Every scene must be **real moving 3D/cinematic video** (generated clip-by-clip with Veo 3.1 and merged into one seamless film, with clean full-bleed visuals and no 2D top header banners cluttering the frame—only the live bottom captions and optional confirmed creator signature).

## 1. Smart Routing: When to Use AI Video vs. Hybrid vs. Pure 2D

Choose the best visual engine for the topic instead of forcing one mode on every video:

| Video Case | Recommended Mode | Why |
| ---------- | ---------------- | --- |
| **Chibi 3D Dev Story / Comedy** (Default for 3D) | **Full Veo 3.1 Scene-to-Scene** | Continuous Chibi character acting, props, and expressive camera beats across 6-8 chained shots. |
| **Cinematic Documentary / Short Film / Storytelling** | **Full Veo 3.1 Scene-to-Scene** | Real motion, motivated camera pushes, and atmosphere—far stronger retention than static AI stills + Ken Burns. |
| **3D Product / Tech Commercial** | **Full Veo 3.1 Scene-to-Scene** (or Blender/SceneKit for CAD-exact geometry) | Glossy hero silhouettes, macro orbits, and smooth feature reveals. |
| **Tech Explainer / SaaS / UI Comparison** | **Hybrid (Veo 3.1 Hook & B-Roll + 2D Diagrams/Real UI)** | Use Veo 3.1 for a scroll-stopping 4-6s opening hook and visual metaphors, then transition smoothly into crisp Remotion or Go/FFmpeg diagrams and real UI captures. |
| **Pure Code Tracing / Terminal / Data Race** | **Pure 2D (Go+FFmpeg or Remotion)** | Pixel-exact code, terminal output, and animated charts where AI video would distort text. |

## 2. Lock Narration & Clip-by-Clip Generation Plan

Never generate AI video clips before locking the voiceover.

1. Generate one continuous dry voiceover in the project's target language with Gemini TTS (`gemini-3.8-flash-tts`, default voice `Charon`, speed `1.0`) or stage the user's supplied recording at `assets/audio/voice.wav`.
2. Extract and review word-level timestamps into `timings.json` (`fps: 30`, `durationSec`, `totalFrames`, `captions[]`, `scenes[]`).
3. **Full One-Shot First vs. Clip-by-Clip Fallback:**
   - **Rule 1 (Single Full Video First):** Whenever the active AI video model or local tool can generate the **entire target video duration in one single completed pass** (e.g., `<= 15s` on Gemini Omni 1.2 Flash, `<= 8s` on Veo 3.1, or full-length local/long-context video models), generate **one complete full video (`assets/raw/full.mp4`)** in a single shot—do **NOT** split it clip by clip!
   - **Rule 2 (Clip-by-Clip Only When Exceeding Model Limit):** Only when the total video duration exceeds the active model's single-shot maximum (e.g., a 45–60s reel on an 8s or 15s model), automatically break the story into **chained clip-by-clip parts** (`assets/raw/01.mp4 .. NN.mp4`) with lively gestures and pose-to-pose handoff, then merge seamlessly (`stitch_veo.sh` / FFmpeg `xfade` or Remotion `<TransitionSeries>`) locked to the narration clock. Never loop or freeze-frame a short clip to fill a gap.

## 3. Style-Adaptive Continuity Bible (Pick One & Lock Verbatim)

Write a compact **Continuity Bible** once per project and repeat it verbatim at the top of every Veo 3.1 prompt so the subject, wardrobe, lighting, lens, and color palette never drift between scenes.

1. **Chibi 3D Story (Default for 3D):**
   - *Lead:* Stylized 3D cartoon Chibi character with oversized head, big expressive eyes, short dark hair, bright orange hoodie, navy pants, and chunky red sneakers; bouncy expressive cartoon motion.
   - *Secondary (Optional):* Taller 3D cartoon Chibi supporting character with distinct wardrobe/accessories to contrast with the lead.
   - *World & Light:* Match the story's setting (e.g., stylized modern office at dusk with warm key light from the left window and cool cyan rim light from the right, or a topic-matched environment) and lock the exact props and light direction across all shots.
2. **Cinematic Live-Action / Short Film:**
   - *Subject:* Lock exact age, hair, outfit, and key prop matching the story.
   - *Look & Light:* 35mm cinematic lens, shallow depth of field, motivated soft daylight from camera left, consistent warm-teal grade, natural human posture without lip-syncing to off-screen narration.
3. **3D Product / Tech Commercial:**
   - *Subject:* Exact product silhouette, finish, and accent colors on a clean studio cyclorama or dark matte slate pedestal.
   - *Look & Light:* Crisp studio rim highlights, controlled reflections, slow gimbal orbits and macro push-ins.
4. **Cinematic AI Documentary / History:**
   - *World & Palette:* Consistent location era, atmospheric haze/lighting direction, 24fps filmic texture, smooth dolly/aerial parallax across real-world landmarks or historical reconstructions.
5. **Stylized Anime / Editorial 3D-2D Illustration:**
   - *Look:* Locked cel-shading weight, outline thickness, and 3-color palette script carried identically across every shot.

**Portrait 9:16 Safe Framing (All Styles):** Compose the main subject and focal action inside the **upper 62% of the frame** so the lower third stays clean for live word-by-word captions and any optional confirmed creator signature.

## 4. Seven-Beat Scene-to-Scene Camera Arc

Model full-story videos on this 7-beat narrative and camera progression (applicable to any style above):

| Beat | Shot Role | Camera Movement | Purpose & Transition Handoff |
| ---- | --------- | --------------- | ---------------------------- |
| 1 | Wide Establishing | Slow push-in from front-left | Introduce subject, setting, and hook; end looking or moving toward the trigger. |
| 2 | Action / Trigger Boom | Dynamic front-right push & recoil | Subject acts and triggers a clear visual shift (alarm light, breakthrough, or reveal). |
| 3 | Dilemma / Choice Orbit | Smooth horizontal front orbit | Subject weighs options or examines floating 3D/environmental elements. |
| 4 | Counter-Shot / Reaction | Slow push-in across space | Cut to secondary character, obstacle, or consequence while preserving screen direction. |
| 5 | Tight Emotional Close-Up | Gentle push-in on face/detail | Expressive reaction, sweat drop, or macro detail; hold clear eyeline. |
| 6 | Elevated 3/4 Payoff Action | Wide lateral pan across action | Show the decisive fix, solution, or transformation in clear spatial motion. |
| 7 | Pull-Back Ending Beat | Smooth pull-back to wide frame | Visual punchline or calm resolution that reads even without captions. |

For **Hybrid AI + 2D** reels, use Beats 1-2 (and optionally Beat 7) as Veo 3.1 AI clips, and insert crisp Remotion or Go/FFmpeg 2D diagrams/UI scenes for the technical breakdown in the middle beats.

## 5. Scene-to-Scene Continuity and Transition Rules

To make separate Veo 3.1 clips play like one continuous animated film:

1. **Repeat the Continuity Block Verbatim:** Start every prompt with the identical Style + Subject Bible + World & Lighting block. Change only Camera Angle, Opening Pose, Mid-Shot Action, and Ending Pose.
2. **Match Exit-to-Entry Poses:** Describe the exact opening pose (matching the prior shot's exit state) and ending pose (setting up the next shot's entry state) so cuts land on motivated movement.
3. **Last-Frame Anchor Chaining (When Supported):** In Veo 3.1 reference-image or image-to-video mode (`8s` duration), extract the last clean frame of Shot `N` and pass it as a visual continuity reference for Shot `N+1`:
   ```sh
   mkdir -p assets/anchors
   ffmpeg -nostdin -v error -sseof -0.10 -i assets/shots/01.mp4 -frames:v 1 -y assets/anchors/01_end.png
   ```
4. **Always Request Silent, Text-Free Clips:** End every Veo 3.1 prompt with:
   `No dialogue, no lip movement, no music, no sound effects, no on-screen text, no captions, no watermark.`

### Universal Veo 3.1 Prompt Template (Per Shot)

```text
Vertical 9:16, <4|6|8> seconds, silent <chosen style: stylized 3D Chibi cartoon | cinematic live-action | 3D product commercial | cinematic documentary | stylized anime>.
[Subject Bible]: <exact character/product description, wardrobe, proportions>.
[World & Lighting]: <exact location, props, key/rim lighting direction, color palette, subject framed in upper 62%>.
[Camera]: <shot type, lens feel, continuous camera motion>.
[Gesture & Body Language]: <1-2 clear expressive gestures synced to the spoken beat—e.g. open-palm "wait", pointing at monitor, two-hand shrug, hands-up shock recoil, lean-in tip, or thumbs-up—moving cleanly at chest/shoulder height inside upper 62%>.
[Action Continuity]: Start from <opening pose & hand position matching previous shot>. <Main physical action and visual beat>. End on <clear ending pose & hand position ready for next cut>.
No dialogue, no lip movement, no music, no sound effects, no on-screen text, no captions, no watermark.
```

## 5B. Expressive 3D Character Gestures & Body Language

Give 3D characters lively, natural body language in every shot instead of stiff static poses. Pair each spoken narrative beat with **1–2 clear, readable gestures** and keep all hand motion inside the **upper 62% frame** so gestures never collide with the bottom caption card.

| Spoken Beat / Mood | Gesture & Posture | Veo 3.1 Gesture Phrase (Copy-Ready) |
| ------------------ | ----------------- | ----------------------------------- |
| **Hook / Stop & Listen** | Open palm forward + slight lean toward camera | `raises one open hand forward in a friendly "wait a second" gesture while leaning slightly toward the camera with raised eyebrows` |
| **Explaining / Listing** | Finger count / rhythmic open-hand beat | `gestures naturally with both rounded hands, counting a point on fingers with relaxed arm swings` |
| **Pointing to Evidence** | Index point toward monitor or 3D prop | `turns torso slightly and points clearly with the right hand toward the glowing prop or screen, eyes glancing from the prop back to camera` |
| **Shock / Problem Hit** | Hands-up recoil or dramatic facepalm | `recoils backward with both hands flying up beside the head, eyes wide in comic shock` |
| **Confusion / Weighing Options** | Two-hand shrug + left-right head turn | `lifts both shoulders in an exaggerated shrug with palms up, glancing left then right between the floating options` |
| **Key Tip / Lean-In** | Forward lean + temple tap or index finger point | `leans forward conspiratorially and taps one finger near the temple with a confident smirk` |
| **Payoff / Success** | Crisp thumbs-up, fist pump, or relaxed nod | `gives a crisp thumbs-up and a relaxed satisfied nod while leaning back` |

**Lively Acting & Clean-Hand Rules for Veo 3.1:**
- **Never Static / Always Alive:** Every shot must include subtle living micro-motion—gentle shoulder/breathing bounce, natural eye blinks, slight head tilts or nods, and torso weight shifts—so characters feel expressive and human rather than frozen.
- **Anticipation & Settle:** Lead into big reactions (lean slightly before pointing, pause half a beat before a shock recoil) and let hands settle naturally at the end of the shot.
- **Max 1–2 Clear Gestures per 4–6s Shot:** Avoid cramming rapid multi-gesture sequences into one short clip so hands, fingers, and silhouettes stay crisp and natural.
- **Carry Hand Position Across Cuts:** End Shot `N` on a clear resting or peak hand pose (e.g., *right hand pointing at prop*) and open Shot `N+1` from that exact hand pose.
- **Silent Acting Only:** Express emotion through hands, shoulders, posture shifts, head tilts, and eye blinks—never mouth/lip movement (`no lip movement`).

### Example 2-Shot Continuity Chain (Chibi 3D)

- **Shot 01 (`0.0s - 6.0s`, 6s Veo 3.1):**
  `Vertical 9:16, 6 seconds, silent stylized 3D cartoon animation. Chibi developer with big expressive eyes, short dark hair, orange hoodie, navy pants, and chunky red sneakers seated at a walnut desk in a dusk Phnom Penh office, warm sunset light from the left window, cool cyan rim light from the right, angled ultrawide monitor and coffee mug on the desk, subject framed in the upper 62%. Slow front-left establishing push-in. Start slumped with a tired sigh looking at the calm green monitor, then lean forward placing both hands on the glowing keyboard. End leaning in ready to type. No dialogue, no lip movement, no music, no sound effects, no on-screen text, no captions, no watermark.`
- **Shot 02 (`6.0s - 13.8s`, 8s Veo 3.1):**
  `Vertical 9:16, 8 seconds, silent stylized 3D cartoon animation. Same Chibi developer in orange hoodie, short dark hair, big expressive eyes at the same walnut desk and dusk office with warm left sunset light and cool cyan right rim light, subject framed in upper 62%. Dynamic front-right medium shot pushing in slightly then recoiling. Start leaning forward happily typing on the keyboard, press Enter firmly, then the monitor flashes bright crimson red illuminating the room as the Chibi developer recoils backward with both hands raised in shock. End wide-eyed staring at the red glow. No dialogue, no lip movement, no music, no sound effects, no on-screen text, no captions, no watermark.`

## 6. Agent-Driven Full Auto Pipeline (Zero Manual Shell Commands for the User)

**Agent Execution Rule:** Whenever the user invokes this skill on macOS or Linux inside any AI agent with shell access, **the agent executes Steps 0A → 0B → A → B → C automatically from start to finish**—never ask the user to manually copy-paste `.sh` or `python3` commands in their terminal (only report commands if the host environment has no shell/GPU access).

### Step 0A: Hardware-Aware Zero-API-Key Local Setup (`scripts/setup_local_video.py`)

When the user wants **$0 offline AI video with NO API key**, **always detect the user's PC specs first** (OS, CPU, RAM, GPU/VRAM, free disk) instead of guessing one fixed tool:

```sh
# Detect OS (macOS / Linux), RAM, GPU/VRAM, and recommend the best zero-API-key engine
python3 "$SKILL/scripts/setup_local_video.py"

# Auto-install the recommended engine for this exact PC (creates isolated .venv + matching CUDA/ROCm/MLX deps)
python3 "$SKILL/scripts/setup_local_video.py" --install
```

**Automatic Hardware Routing Matrix (Built Into `setup_local_video.py`):**
- **macOS Apple Silicon (8 GB RAM):** Installs **Phosphene (8 GB MLX mode)** running quantized **LTX-2.5** (`720p`, `4–6s`).
- **macOS Apple Silicon (16–24 GB RAM):** Installs **Phosphene (MLX High)** running **LTX-2.5 q4** or **Wan 2.2 TI2V-5B** (`720p–1080p`).
- **macOS Apple Silicon (32 GB+ RAM):** Installs **Phosphene Pro / ComfyUI MLX** running **LTX-2.5 q8** or **Wan 2.2 14B** (`1080p`).
- **Linux + NVIDIA CUDA (`>= 12 GB VRAM`):** Installs **ComfyUI (CUDA 12.4)** running **LTX-2.5 FP8** or **Wan 2.2 14B/5B**.
- **Linux + NVIDIA CUDA (`6–10 GB VRAM` + `16 GB RAM`) or AMD ROCm:** Installs **WanGP** (low-VRAM RAM offloading) running **Wan 2.2 TI2V-5B** / **LTX-2.5** without OOM.
- **Linux CPU-only (`16 GB+ RAM`):** Recommends **WanGP** (quantized Wan 2.2 5B, slow) or **Blender 3D** (fast zero-API-key real 3D).

### Step 0B: Auto-Generate All Missing Clips (`scripts/generate_ai_video.py`)

Do **not** force the user to copy-paste prompts manually. Run `scripts/generate_ai_video.py` directly from the reel directory (or invoke it automatically at the top of `stitch_veo.sh`):

```sh
# Auto-detects running local server (ComfyUI / Phosphene / WanGP) first, then Vertex AI, then Gemini API
python3 "$SKILL/scripts/generate_ai_video.py" --prompts assets/veo_prompts.md

# Force zero-API-key local server (ComfyUI on port 8188 or LOCAL_VIDEO_URL)
python3 "$SKILL/scripts/generate_ai_video.py" --prompts assets/veo_prompts.md --provider local

# Preview plan & estimated cost without running
python3 "$SKILL/scripts/generate_ai_video.py" --prompts assets/veo_prompts.md --dry-run

# Fast/low-cost draft test at 360p, or high-res 1080p final (cloud)
python3 "$SKILL/scripts/generate_ai_video.py" --prompts assets/veo_prompts.md --resolution 360p
python3 "$SKILL/scripts/generate_ai_video.py" --prompts assets/veo_prompts.md --resolution 1080p

# Regenerate only specific shots (e.g. 04 and 08)
python3 "$SKILL/scripts/generate_ai_video.py" --prompts assets/veo_prompts.md --only 04,08 --force
```

**Supported Backends (Auto-Detected in Priority Order):**
1. **Local Zero-API-Key Server (`--provider local` / `comfyui`):** Auto-detected first if `LOCAL_VIDEO_URL` (Phosphene / WanGP / local MLX server) or `COMFYUI_URL` (default local port `8188`) is running — **$0, no API key**, with automatic last-frame anchor chaining.
2. **Vertex AI — Veo 3.1 GA (`veo-3.1-fast-generate-001` / `veo-3.1-generate-001`):** Auto-selected when `GOOGLE_CLOUD_PROJECT` and `gcloud auth application-default print-access-token` (or `VERTEX_ACCESS_TOKEN`) are configured.
3. **Gemini API — Gemini Omni 1.2 Flash (`gemini-omni-1.2-flash`):** Auto-selected when `GEMINI_API_KEY` (paid tier) is present in `.env` (with automatic failover to `GEMINI_API_KEY_2` on rate limits).

### Step A: Strip Audio and Conform Every Clip to 1080x1920 @ 30 fps

Keep raw downloads in `assets/raw/01.mp4 .. 07.mp4` and write clean silent master shots to `assets/shots/`:

```sh
mkdir -p assets/shots
for f in assets/raw/*.mp4; do
  base="$(basename "$f")"
  ffmpeg -nostdin -v error -y -i "$f" \
    -map 0:v:0 -an \
    -vf "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30,setsar=1" \
    -c:v libx264 -pix_fmt yuv420p -crf 18 -preset medium \
    "assets/shots/$base"
done
```

### Step B: Match Transition Style to Video Genre

- **Chibi 3D / Fast Comedy / Dev Stories:** Action match-cuts or crisp `0.20s` `smoothleft` / `smoothright` whip-pans paired with a subtle `whoosh` SFX.
- **Documentary / Dramatic / Emotional:** `0.25s - 0.35s` `dissolve` or `fade` on natural breath pauses.
- **Hybrid (Veo 3.1 Hook -> 2D Diagram/UI):** `0.20s` `wipeup` / `slide` transition timed to the exact spoken trigger word (`timings.json` `word.startSec`).

### Step C: Assemble on One Locked Narration Clock

1. **Path 1 — Bundled macOS Compositor (`render.py`, Direct Cut on Word Beats):**
   Reference each silent shot directly in `timings.json` `scenes[]` (`{"file":"assets/shots/01.mp4","inSec":0,"fit":"cover"}`), pair with `assets/audio/voice.wav` and `assets/cues`, and run `python3 "$SKILL/scripts/render.py"`. Captions, SFX, and BGM ducking are added in one synchronized pass.
2. **Path 2 — FFmpeg Smooth Scene-to-Scene Transitions (`xfade`):**
   Trim each clip to `sceneDuration + transitionSec` (except the final clip) so the `xfade` overlap lands on the exact `timings.json` scene boundary without shifting the narration clock:
   ```sh
   # Example: 2-clip xfade with 0.25s smoothleft transition at offset = 6.00s
   ffmpeg -nostdin -v error -y \
     -i assets/shots/01.mp4 -i assets/shots/02.mp4 \
     -filter_complex "[0:v]trim=0:6.25,setpts=PTS-STARTPTS[v0]; \
                      [1:v]trim=0:7.80,setpts=PTS-STARTPTS[v1]; \
                      [v0][v1]xfade=transition=smoothleft:duration=0.25:offset=6.00,format=yuv420p[vout]" \
     -map "[vout]" -r 30 -c:v libx264 -crf 18 assets/shots/stitched_silent.mp4
   ```
   Feed `assets/shots/stitched_silent.mp4` into the bundled compositor or Remotion to burn live word-by-word captions, optional confirmed creator signature, SFX, and voice-ducked BGM once.
3. **Path 3 — Remotion (`<TransitionSeries>` + `<OffthreadVideo muted>`):**
   Stage silent clips in `public/shots/`, sequence them (and any 2D diagram/UI scenes in Hybrid mode) with `<TransitionSeries>` (`slide`, `wipe`, or `fade` over `6-9` frames at `30 fps`, compensating clip durations so cuts hit exact `Math.ceil(startSec * 30)` frames), and layer live word-by-word captions (matching the project's script font, multi-line wrap inside a dark rounded glass card) plus any optional confirmed creator signature above the bottom safe zone.

## 7. Mandatory Sync and Visual QA

- Run `verify_sync.py` before and after final rendering against `assets/audio/voice.wav` and `output/reel.mp4`.
- Inspect rendered frames at every scene boundary (frame before cut, mid-transition frame, and frame after cut) to verify character/style consistency, zero baked-in AI gibberish text or watermarks, zero caption overflow, and clean 9:16 safe-zone margins.
- Generate a dedicated `output/thumbnail.png` matching the video's visual style and story hook (never a raw Frame-0 screenshot).

# Veo 3.1 AI Video Scene-to-Scene Workflow (All Video Styles)

Use this unified workflow whenever generating **any AI-driven video** (`1080x1920`, `30 fps`, or `16:9` when requested) with **Veo 3.1** (default AI video model), **Gemini TTS** (`Charon`), and **FFmpeg or Remotion** assembly. It brings the continuous multi-camera story pacing of `merge-conflict-3d` to **all AI video formats**—Chibi 3D stories, cinematic documentaries, short films, 3D product commercials, and hybrid AI + 2D tech reels—so every cut feels like one cohesive film rather than disconnected clips.

## 1. Smart Routing: When to Use AI Video vs. Hybrid vs. Pure 2D

Choose the best visual engine for the topic instead of forcing one mode on every video:

| Video Case | Recommended Mode | Why |
| ---------- | ---------------- | --- |
| **Chibi 3D Dev Story / Comedy** (Default for 3D) | **Full Veo 3.1 Scene-to-Scene** | Continuous Chibi character acting, props, and expressive camera beats across 6-8 chained shots. |
| **Cinematic Documentary / Short Film / Storytelling** | **Full Veo 3.1 Scene-to-Scene** | Real motion, motivated camera pushes, and atmosphere—far stronger retention than static AI stills + Ken Burns. |
| **3D Product / Tech Commercial** | **Full Veo 3.1 Scene-to-Scene** (or Blender/SceneKit for CAD-exact geometry) | Glossy hero silhouettes, macro orbits, and smooth feature reveals. |
| **Tech Explainer / SaaS / UI Comparison** | **Hybrid (Veo 3.1 Hook & B-Roll + 2D Diagrams/Real UI)** | Use Veo 3.1 for a scroll-stopping 4-6s opening hook and visual metaphors, then transition smoothly into crisp Remotion or Go/FFmpeg diagrams and real UI captures. |
| **Pure Code Tracing / Terminal / Data Race** | **Pure 2D (Go+FFmpeg or Remotion)** | Pixel-exact code, terminal output, and animated charts where AI video would distort text. |

## 2. Lock Narration and Scene Clock First

Never generate AI video clips before locking the voiceover.

1. Generate one continuous dry Khmer voiceover with Gemini TTS (`gemini-3.8-flash-tts`, voice `Charon`, speed `1.0`) and stage it at `assets/audio/voice.wav`.
2. Extract and review word-level timestamps into `timings.json` (`fps: 30`, `durationSec`, `totalFrames`, `captions[]`, `scenes[]`).
3. Partition the story into **continuous scene beats** (`4s`, `6s`, or `8s` each to match Veo 3.1 supported clip lengths). Split any beat longer than `8s` at a natural action cut so every generated shot covers its exact spoken window without looping or freeze-framing.

## 3. Style-Adaptive Continuity Bible (Pick One & Lock Verbatim)

Write a compact **Continuity Bible** once per project and repeat it verbatim at the top of every Veo 3.1 prompt so the subject, wardrobe, lighting, lens, and color palette never drift between scenes.

1. **Chibi 3D Story (Default for 3D):**
   - *Lead:* Stylized 3D cartoon Chibi developer with oversized head, big expressive eyes, short dark hair, bright orange hoodie, navy pants, and chunky red sneakers; bouncy expressive cartoon motion.
   - *Secondary (Optional):* Taller 3D cartoon Chibi senior developer in silver-navy hoodie with over-ear orange-accent headphones.
   - *World & Light:* Dusk Phnom Penh dev office, warm sunset light from left window, cool cyan rim light from right, walnut desk, mechanical keyboard, angled ultrawide monitor, coffee mug, background server rack.
2. **Cinematic Live-Action / Short Film:**
   - *Subject:* Lock exact age, hair, outfit, and key prop (e.g., young Cambodian developer in olive overshirt at a cafe desk with silver laptop).
   - *Look & Light:* 35mm cinematic lens, shallow depth of field, motivated soft daylight from camera left, consistent warm-teal grade, natural human posture without lip-syncing to off-screen narration.
3. **3D Product / Tech Commercial:**
   - *Subject:* Exact product silhouette, finish, and accent colors on a clean studio cyclorama or dark matte slate pedestal.
   - *Look & Light:* Crisp studio rim highlights, controlled reflections, slow gimbal orbits and macro push-ins.
4. **Cinematic AI Documentary / History:**
   - *World & Palette:* Consistent location era, atmospheric haze/lighting direction, 24fps filmic texture, smooth dolly/aerial parallax across real-world landmarks or historical reconstructions.
5. **Stylized Anime / Editorial 3D-2D Illustration:**
   - *Look:* Locked cel-shading weight, outline thickness, and 3-color palette script carried identically across every shot.

**Portrait 9:16 Safe Framing (All Styles):** Compose the main subject and focal action inside the **upper 62% of the frame** so the lower third stays clean for live Khmer karaoke captions and the `@vannethtak · Full-Stack Developer` signature.

## 4. Seven-Beat Scene-to-Scene Camera Arc

Model full-story videos on this 7-beat narrative and camera progression (adapted from `merge-conflict-3d`, applicable to any style above):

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

Give 3D characters lively, natural "older brother" body language in every shot instead of stiff static poses. Pair each spoken Khmer beat with **1–2 clear, readable gestures** and keep all hand motion inside the **upper 62% frame** so gestures never collide with the bottom caption card.

| Spoken Beat / Mood | Gesture & Posture | Veo 3.1 Gesture Phrase (Copy-Ready) |
| ------------------ | ----------------- | ----------------------------------- |
| **Hook / Stop & Listen** (`ឈប់សិន Bro!`) | Open palm forward + slight lean toward camera | `raises one open hand forward in a friendly "wait a second" gesture while leaning slightly toward the camera with raised eyebrows` |
| **Explaining / Listing** (`ទី១... ទី២...`) | Finger count / rhythmic open-hand beat | `gestures naturally with both rounded hands, counting a point on fingers with relaxed arm swings` |
| **Pointing to Evidence** (`មើលនេះសិន!`) | Index point toward monitor or 3D prop | `turns torso slightly and points clearly with the right hand toward the glowing monitor, eyes glancing from the screen back to camera` |
| **Shock / Bug Disaster** (`ផ្ទុះលើ Server!`) | Hands-up recoil or dramatic facepalm | `recoils backward in the chair with both hands flying up beside the head, eyes wide in comic shock` |
| **Confusion / Weighing Options** (`អត់ដឹងមួយណា`) | Two-hand shrug + left-right head turn | `lifts both shoulders in an exaggerated shrug with palms up, glancing left then right between the floating options` |
| **Secret Tip / Lean-In** (`តែចាំច្បាប់ដែកមួយ!`) | Forward lean + temple tap or index finger point | `leans forward conspiratorially over the desk and taps one finger near the temple with a confident smirk` |
| **Payoff / Success** (`រលូនហ្មង!`) | Crisp thumbs-up, fist pump, or relaxed nod | `gives a crisp thumbs-up and a relaxed satisfied nod while leaning back in the chair` |

**Clean-Hand & Continuity Rules for Veo 3.1:**
- **Max 1–2 Gestures per 4–6s Shot:** Avoid packing rapid multi-gesture sequences into one short clip so hands, fingers, and silhouettes stay crisp and natural.
- **Carry Hand Position Across Cuts:** End Shot `N` on a clear resting or peak hand pose (e.g., *right hand pointing at monitor*) and open Shot `N+1` from that exact hand pose.
- **Silent Acting Only:** Express emotion through hands, shoulders, posture shifts, head tilts, and eye blinks—never mouth/lip movement (`no lip movement`).

### Example 2-Shot Continuity Chain (Chibi 3D)

- **Shot 01 (`0.0s - 6.0s`, 6s Veo 3.1):**
  `Vertical 9:16, 6 seconds, silent stylized 3D cartoon animation. Chibi developer with big expressive eyes, short dark hair, orange hoodie, navy pants, and chunky red sneakers seated at a walnut desk in a dusk Phnom Penh office, warm sunset light from the left window, cool cyan rim light from the right, angled ultrawide monitor and coffee mug on the desk, subject framed in the upper 62%. Slow front-left establishing push-in. Start slumped with a tired sigh looking at the calm green monitor, then lean forward placing both hands on the glowing keyboard. End leaning in ready to type. No dialogue, no lip movement, no music, no sound effects, no on-screen text, no captions, no watermark.`
- **Shot 02 (`6.0s - 13.8s`, 8s Veo 3.1):**
  `Vertical 9:16, 8 seconds, silent stylized 3D cartoon animation. Same Chibi developer in orange hoodie, short dark hair, big expressive eyes at the same walnut desk and dusk office with warm left sunset light and cool cyan right rim light, subject framed in upper 62%. Dynamic front-right medium shot pushing in slightly then recoiling. Start leaning forward happily typing on the keyboard, press Enter firmly, then the monitor flashes bright crimson red illuminating the room as the Chibi developer recoils backward with both hands raised in shock. End wide-eyed staring at the red glow. No dialogue, no lip movement, no music, no sound effects, no on-screen text, no captions, no watermark.`

## 6. Normalize, Stitch Transitions, and Assemble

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
   Feed `assets/shots/stitched_silent.mp4` into the bundled compositor or Remotion to burn live Khmer karaoke captions, `@vannethtak` signature, SFX, and voice-ducked BGM once.
3. **Path 3 — Remotion (`<TransitionSeries>` + `<OffthreadVideo muted>`):**
   Stage silent clips in `public/shots/`, sequence them (and any 2D diagram/UI scenes in Hybrid mode) with `<TransitionSeries>` (`slide`, `wipe`, or `fade` over `6-9` frames at `30 fps`, compensating clip durations so cuts hit exact `Math.ceil(startSec * 30)` frames), and layer live word-by-word Khmer karaoke captions (`Noto Sans Khmer` / `KhmerMN-Bold`, multi-line wrap inside dark rounded glass card) plus `@vannethtak · Full-Stack Developer` above the bottom safe zone.

## 7. Mandatory Sync and Visual QA

- Run `verify_sync.py` before and after final rendering against `assets/audio/voice.wav` and `output/reel.mp4`.
- Inspect rendered frames at every scene boundary (frame before cut, mid-transition frame, and frame after cut) to verify character/style consistency, zero baked-in AI gibberish text or watermarks, zero caption overflow, and clean 9:16 safe-zone margins.
- Generate a dedicated `output/thumbnail.png` matching the video's visual style and story hook (never a raw Frame-0 screenshot).

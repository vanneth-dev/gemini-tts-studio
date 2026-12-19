# Camera-led shorts

Use this path when the viewer should feel present at a shoot. Match the requested subject and length. Keep one continuous audio clock for the cut, captions and highlights.

## Choose a shot plan

- **Short film** — Start with a consequential action or revealing detail. Establish the location, show a decision in a medium shot, cut on action to a close detail, then hold the reaction. Keep screen direction, hand position, wardrobe, props, lighting direction and background sound continuous. Let a locked shot carry dialogue. Motivate movement by following an actor or revealing information.
- **Tutorial** — Show the finished result first. Alternate an eye-level introduction with an overhead demonstration or readable screen capture. Keep the object in the same orientation. Show the finger, tool or cursor reaching its target as the instruction is spoken. Hold the result before the next step. Frame a landscape screen with `contain` or record a deliberate close crop.
- **YouTuber** — Start with a direct address at eye level. Use a natural medium close-up, window light or a large soft key, subtle fill, clear eyes and background separation. Keep room tone and the original synchronized voice. Cut away to a relevant demonstration, then return to the same take at its current time. Avoid replacing visible speech with unrelated narration.
- **3D product** — Use a textured, correctly proportioned model. Open on a recognizable silhouette, move around it to show depth and ease toward the feature being explained. Use a physically staged environment and baked animation for interactions. For complex action or real people, supply a finished moving shot from a suitable renderer, camera or authorized video generator.

## 3D renderer selection and handoff

Apply this to new 3D shots only. Use the active host, not the voice model, to select a renderer. An explicit user choice takes precedence. Keep approved takes and the same character, palette, props and screen direction across cuts.

- **Gemini, Gemini CLI and Antigravity** — Select Veo 3.1 for 3D scenes, including developer stories. Check the host's actual video tools and model selector. Use a connected Veo 3.1 action or an authorized [Google Cloud Veo 3.1](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/veo/3-1-generate) integration (`veo-3.1-generate-001`). The [Gemini API preview models were retired](https://aistudio.google.com/docs/video). Do not use a Studio TTS key as proof of video access. If only manual generation is available, give the user one English prompt per shot and exact destination filenames. Resume with the downloaded clips.
- **Claude Code** — For precision moves and 3D developer stories, check the [3D-Agent MCP connection](https://3d-agent.com/docs/external-agents) and open Blender project. Work on a project-local copy. Give the agent the shot list, world scale, named cameras, focal lengths, start and end transforms, look targets, interpolation, character action and exact frame ranges. Set 1080×1920 at 30 fps. For a timeline starting at Blender frame 1, render frames `1 + ceil(startSec * 30)` through `ceil(endSec * 30)` inclusive. Save the editable scene and render silent shots. Inspect first, middle and last frames against the requested camera path.
- **Other hosts** — Use the bundled SceneKit workflow below when supported. If a preferred renderer is unavailable, preserve the plan and offer SceneKit as a local alternative. Never claim an exact camera path from a generative clip.

**Veo shot recipe.** For full Chibi 3D character continuity, 7-beat camera arcs, last-frame anchor chaining, and FFmpeg `xfade` / Remotion `<TransitionSeries>` scene-to-scene assembly, follow [Veo 3.1 3D scene-to-scene workflow](veo-3d-scene-to-scene.md). Lock the narration and measure each aligned shot before generation. Request one 9:16 MP4, preferably 1080p, using the shortest supported 4, 6 or 8 second duration that covers the shot. Use 8 seconds for supported reference-image generation. Split longer scenes at action beats and keep continuity across pieces. Disable audio when supported. Check authorization for credits and any uploaded reference. Poll the same job until complete or failed, then download it under `assets/raw/`. Check the actual duration, framing and character consistency before accepting a take.

> Vertical 9:16, four seconds, silent 3D cartoon. Original chibi developer with big expressive eyes, short dark hair, orange hoodie, navy pants and chunky red sneakers in a colorful cartoon office. Start with both hands on the keyboard. Slowly dolly toward the monitor as two red code branches collide. End on a surprised blink. No lip movement, dialogue, soundtrack, effects, lettering or captions.

**Silent handoff.** Keep the original file. For example, from the reel directory with an approved first take, run

```sh
mkdir -p assets/shots
ffmpeg -nostdin -v error -n -i assets/raw/01.mp4 -map 0:v:0 -c:v copy -an assets/shots/01.mp4
ffprobe -v error -show_entries stream=codec_type,width,height,avg_frame_rate,duration -of json assets/shots/01.mp4
```

Verify a single video stream and no audio. Preserve 24 fps source timing. Convert once on the 30 fps composition clock without changing playback speed. For the bundled compositor, set each `timings.json` scene's `shot` to `{"file":"assets/shots/01.mp4","inSec":0,"fit":"cover"}`, adjusting filename and trim per shot. Use the matching cues and render steps below. For an existing Remotion project, stage clips in its public media directory, mute each video and use absolute cue frames for sequencing. If routing Remotion through the bundled mixer, render a silent visual pass without captions and use that pass as the shot source with `inSec` equal to each scene start. Add voice, captions, music and SFX only in the final pass. Run both sync checks.

## Obtain the footage

Use selected local media first. For a new synthetic shot, check the available video tools and authorization before spending credits or sending source media. For 3D use the host selection above. For other shots use an authorized generator that fits the request. Use a talking-video tool with the approved voice track for visible speech. Confirm its actual inputs and download the rendered video into `assets/` before editing. Do not invent a successful generation.

Write one prompt per shot using the subject, setting, action, camera height, lens feel, movement, light, opening pose, ending pose and duration. Carry continuity details forward. Request clean frames without captions or watermarks baked into the action. Example for a tutorial:

> Vertical live-action workshop, 4 seconds. Same presenter in olive overshirt at a pale oak desk, soft daylight from camera left. Locked overhead view. The right hand slides a battery into the open camera body until it clicks. Keep the orange strap on the left edge. Hold on the closed latch for the final second.

For an original hard-surface 3D subject without a model, build the parts at consistent scale in a project-local Swift script using SceneKit geometry, bevels, distinct materials and real depth. Group the parts under one root, place the front toward positive Z, and export with `scene.write(to: URL(fileURLWithPath: "assets/detail.usdz"), options: nil, delegate: nil, progressHandler: nil)`. Check the return value and inspect a moving preview. Use a textured asset for photoreal work.

If a generator is unavailable, deliver the prompts and exact shot list for missing footage. Never describe a still with a zoom, a sprite or synthetic actor as a recorded person.

## Assemble on macOS

Use the [standard timing format](../RENDER.md) and replace the relevant entries in `scenes`. Example for ten seconds of narration with matching word boundaries at 2, 5 and 8 seconds:

```json
[
  {
    "startSec": 0,
    "endSec": 2,
    "shot": { "file": "assets/host.mov", "fit": "cover" }
  },
  {
    "startSec": 2,
    "endSec": 5,
    "shot": { "file": "assets/detail.usdz", "camera": "orbit" }
  },
  {
    "startSec": 5,
    "endSec": 8,
    "shot": { "file": "assets/tutorial.mp4", "inSec": 1.5, "fit": "contain" }
  },
  {
    "startSec": 8,
    "endSec": 10,
    "shot": { "file": "assets/host.mov", "inSec": 8 }
  }
]
```

- Supply local MP4, MOV, M4V or WebM clips. `inSec` is the source trim point in seconds. `cover` fills the portrait frame by center cropping. `contain` keeps all edges. Check sufficient source duration at 30 fps. Never loop or freeze a short speaking clip to fill a gap.
- Use a trusted self-contained USDZ model for Metal/SceneKit. Choose `orbit`, `push` or `locked`. The built-in camera frames the whole model on a dark studio background. Use a project-specific 3D render for more advanced sets, focus pulls or choreography.
- For each shot write one matching `assets/cues` row such as `2|Battery detail|ថ្មកាមេរ៉ា`. No tilde cards on camera shots. The scene start controls the cut. Keep card animations only for diagram scenes. Captions remain independent of cuts.
- The renderer uses one locked WAV and discards clip audio. For a synchronized continuous presenter take starting at zero, extract the original before alignment. Check audio and video start timestamps first. Preserve any original offset when preparing the master. For multiple speaking takes, edit picture and dialogue together first, then lock and align the resulting soundtrack.

```sh
mkdir -p assets/audio
ffmpeg -n -i assets/host.mov -map 0:a:0 -vn -ar 48000 -c:a pcm_s16le assets/audio/voice.wav
# Complete timings.json and assets/cues before rendering.
python3 "$SKILL/scripts/render.py" --draft --no-sfx --no-bgm
python3 "$SKILL/scripts/render.py" --no-sfx --no-bgm
```

Review the final MP4 at normal speed and step across every cut. Check focus, anatomy, hand contacts, screen readability, shadows, continuity, mouth closure and audio alignment. Verify both listening passes in SKILL.md. Report which shots were filmed, synthesized, rendered in 3D or still missing.

## Cinematic 3D story

Default to a fully cartoon scene. Build the lead with [Chibi.swift](Chibi.swift), including the oversized head, expressive eyes, compact hoodie, rounded hands and chunky sneakers. Use the cartoon rig’s own stride and bounce. Keep realistic human bodies, motion scans, personal portraits and photographic backdrops out of this style. Use location photos as references for original scenery. Check the silhouette at full length, then judge the face and hands from the actual shot cameras, including a three-quarter pose and the widest arm swing. Move the camera back and narrow its field of view if a hand dominates the frame. See [Blender Studio’s model sheet guidance](https://studio.blender.org/blog/automatic-model-sheets/). Leave personal avatars out unless explicitly requested. Use robots only on request. Match the cover to the cast.

When the creator explicitly requests photorealistic people, research a licensed, fully clothed rigged model with coherent skin, hair, hands, clothing and motion. Check the license, textures, joint weights and walking cycle before rendering. For example, [Grab3D’s CC0 walking man](https://grab3d.com/models/characters/man-in-t-shirt/) uses Draco compression. Check the closest pose for near-plane clipping and verify motion across cuts. Identify photographic backdrops separately from modeled environments.

Ground each cinematic story in a real place unless the creator requests a fictional setting. Choose a location that fits the story. Research real photographs before modeling, preferably a wide view and another angle or detail. Use supplied photos or licensed sources, record provenance and usage terms in `assets/research.md`, and keep personal images local. Check landmark silhouettes, scale, street layout, materials and lighting against the photos. Build foreground, midground and background geometry with camera parallax. Describe estimated geometry as a stylized reconstruction. Claim a scan only after reconstructing and checking a mesh from suitable overlapping views. Review the finished shots against the references.

First Light models Independence Monument in Phnom Penh using the [daytime architecture by PsamatheM](https://commons.wikimedia.org/wiki/File:02-Independence_Monument_Phnom_Penh-nX-3.jpg) (CC BY-SA 4.0) and [night lighting by MoonsMoon](https://commons.wikimedia.org/wiki/File:Phnom_Penh_night.jpg) (CC BY 4.0) as visual references. The plaza layout is approximate.

For an original animated short, create a project-specific scene using the [First Light Swift example](first-light.swift) as a starting point. Change the subject, set, materials, action and shots to suit the story. Use a consistent character silhouette, proportions, palette and prop placement across cuts. **Keep characters lively on every frame:** never leave characters standing or sitting stiffly like mannequins—layer subtle breathing bounce, periodic eye blinks, head nods/tilts, torso weight shifts, and expressive beat-matched gestures (`wave`, `point`, `explain`, `shrug`, `shock`, `think`, `cheer` via `Chibi.gesture(...)` in SceneKit, keyed poses in Blender, or explicit gesture phrases in Veo 3.1). Use intentional poses, anticipation, weight, contact and follow-through. Keep dialogue and on-screen text out of the geometry so the shared caption layer stays editable.

1. Plan a clear desire, obstacle, decisive action and consequence. Establish where the viewer is, move close for the important detail, then reveal the outcome. Use a single motivated light direction and a contrasting rim. Leave breathing room around the subject and a clear caption area.
2. Lock the narration. Place movement, contact, expression changes, light and sound cues on absolute seconds. For a keyframe at a spoken trigger, use that exact word start divided by the full animation duration as the normalized key time. Stage anticipation before it and settle afterward.
3. Build and save a trusted local SceneKit scene under `assets/`. Name each camera uniquely. Set `usesSceneTimeBase = true` for animations. Author the lighting, background and lenses in the scene. Only load locally authored or reviewed SCN archives.
4. Set `shot.file` to the same scene for each cut and `shot.camera` to the chosen camera name. Each camera sees the world at the current absolute video frame. A cut does not restart character motion. Match `assets/cues` starts and omit diagram cards. For natural cinematic sound use `--no-sfx` and stage the score separately from the locked voice.
5. Review the frame on both sides of each cut, then play the full sequence with sound. Check continuity of action, light, screen direction, gaze and shadows. Confirm the ending reads without relying on the captions.

**First Light example**. For the default solo cartoon lead, run this in a fresh project. For frame-by-frame rendering call `pose(t)` with absolute scene time. The example bakes those poses into SceneKit.

```sh
mkdir -p assets
cat "$SKILL/references/CartoonLead.swift" "$SKILL/references/Chibi.swift" "$SKILL/references/first-light.swift" | swift -D CARTOON -D CHIBI - --solo
```

For a taller cartoon on request omit `-D CHIBI`. For anime use `AnimeLead.swift` and `-D ANIME` instead of both cartoon sources and flags. For the alternate two-person cartoon example use `swift "$SKILL/references/first-light.swift"`. Check the jaw, collar, wrists and fingertips together at each camera cut. The script creates the world only. Use these `scenes` for a six-second test with narration “Alone” at 0.5 s, “A spark” at 2 s and “Together” at 4 s. Supply the actual voice track and reviewed word times as in [RENDER.md](../RENDER.md).

```json
[
  {
    "startSec": 0,
    "endSec": 2,
    "shot": { "file": "assets/first-light.scn", "camera": "wide" }
  },
  {
    "startSec": 2,
    "endSec": 3.4,
    "shot": { "file": "assets/first-light.scn", "camera": "spark" }
  },
  {
    "startSec": 3.4,
    "endSec": 6,
    "shot": { "file": "assets/first-light.scn", "camera": "pair" }
  }
]
```

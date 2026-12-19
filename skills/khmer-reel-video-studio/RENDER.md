# Reusing the reel source

Invoke `$khmer-reel-video-studio` for the guided conversation. The agent performs the steps below. The renderer alone does not generate speech or pick artwork.

## New vertical video on macOS

For cinematic 3D stories, movies, tutorials, presenter videos and 3D shots, see [camera production](references/camera-production.md). Use the bundled renderer without `--scene` when any scene has a `shot`. The custom scene instructions below apply to diagram-only projects.

Requires Python 3 with NumPy, Go, FFmpeg with libx264, ffprobe, Apple clang and Cocoa. Work in a fresh Reel project folder under `reels/<slug>/` (or `reel/<slug>/`). Set STUDIO to the studio project root and SKILL to its skill directory. Keep source recordings separate. Place the chosen WAV at assets/audio/voice.wav.

For final renders, save `timings.json` beside `assets/`. Use the locked WAV and reviewed word boundaries (see SKILL.md). Example for exactly one second at the bundled renderer’s 30 fps:

```json
{
  "fps": 30,
  "durationSec": 1,
  "totalFrames": 30,
  "scenes": [{ "startSec": 0, "endSec": 1 }],
  "animations": [
    {
      "target": "scene:1/card:1",
      "triggerWord": "Hello",
      "startSec": 0.1,
      "endSec": 0.4
    },
    {
      "target": "scene:1/card:2",
      "triggerWord": "world",
      "startSec": 0.6,
      "endSec": 0.9
    }
  ],
  "captions": [
    {
      "text": "Hello world",
      "startSec": 0.1,
      "endSec": 0.9,
      "words": [
        { "text": "Hello", "startSec": 0.1, "endSec": 0.4 },
        { "text": "world", "startSec": 0.6, "endSec": 0.9 }
      ]
    }
  ]
}
```

For this example use `0|Greeting~Hello~World|Hello world` in `assets/cues`. The bundled renderer numbers scenes and cards from 1. The title appears at the scene start. Give each item after a tilde one animation with the exact spoken token and its start time. Each card is visible from its start up to, but excluding, its end. To hold the card after the highlight, extend only the animation end, at most to the scene end. A title-only scene needs no card events. When migrating an earlier card layout add these events before final rendering. Custom scenes must implement their own targets and honor the same word timing.

Match every scene start in assets/cues to scenes[]. The timed renderer uses captions[] for the SRT and live text, including neutral gaps. Keep each cue to one short line. The older cue text fields remain for sound selection and untimed drafts. Refresh custom scenes from the current template so they draw live captions. Only the reference replay and a draft can run without timings.json.

Listen to the recording. Write assets/cues in UTF-8, one phrase per line. Use seconds, a scene title with up to four short items separated by ~, then one or two Khmer caption lines separated by |. Start at zero. Times increase and each cue ends at the next start. Example only:

```text
0|HTTP~GET /products|ពេលបងបើកហាងអនឡាញ
2.5|REQUEST~Browser~Server|តើអ្នកណាផ្ញើសំណើទៅ Server?
```

Copy scripts/scene.m to the new project. Replace its sample card loop with the recommended animation. Keep liveCaption, the timing-file argument, frame loop and stdout stream. Generate the cover separately. Variables t and p are elapsed seconds and time within this cue. `scripts/mixer/mix.go` automatically synthesizes full, clearly audible, peak-normalized Sound Effects (Hook Pop, Scene Transition Whoosh, Command Click, Warning Boom, Comedy Boing, and Outro Sparkle Chime) synced to `assets/cues` and mixed at `volume=0.55` under `-16 LUFS` voiceover; adapt a project copy of `mix.go` if you want extra custom SFX cues.

```sh
STUDIO="$(git rev-parse --show-toplevel)"  # run inside the Studio checkout
SKILL="$STUDIO/skills/khmer-reel-video-studio"
cp "$SKILL/scripts/scene.m" scene.m
# Customize scene.m and prepare assets/cues before rendering
python3 "$SKILL/scripts/render.py" --scene scene.m
```

For an approved talking avatar, add `--avatar-pack "$STUDIO/.video-template/avatar-pack"` or the project pack path. This optional overlay requires Pillow. Keep the lower-left area above captions clear for the 320-pixel presenter. See [avatar poses and checks](references/visual-production.md).

Use `--no-sfx` for no effects and `--no-bgm` to ignore staged music. Use `--draft` to preview `draft.mp4` and `draft.srt`. Only final renders with a reviewed timeline qualify for delivery. Normal renders stage the new video and SRT until validation succeeds and leave the dedicated thumbnail untouched.

Output includes `reel.mp4` and `captions.srt`. For `output/thumbnail.png`, **do NOT use a plain screenshot of Frame 0**—generate a dedicated, high-CTR cover poster (custom focal artwork via `image-generator` + giant 2–4 word Khmer curiosity headline + accent badge) designed to make viewers want to click and watch. Inspect frame zero, midpoint, transitions and ending. Check every cue by ear, then write `output/post.txt` for the new subject. Horizontal layouts and other platforms need a separate renderer.

## Exact Database Index example

Start in an empty folder with SKILL set as above. Supply the 47.59-second second take locally. Audio is intentionally excluded from the repository.

```sh
mkdir -p assets/audio
cp "${REFERENCE_WAV:?Set REFERENCE_WAV to the original second take}" assets/audio/voice.wav
cp "$SKILL/references/database-index/assets/cues" assets/cues
python3 "$SKILL/scripts/render.py" --reference
```

The reference uses the fixed 48-second scene and sound timeline. Its script, cues, post text, Cocoa drawing code and Go mixer live in references/database-index. Never use reference mode for a fresh recording.

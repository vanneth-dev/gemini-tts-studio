# Reusing the reel source

Invoke `$khmer-reel-video-studio` for the guided conversation. The agent performs the steps below. The renderer alone does not generate speech or pick artwork.

## New vertical video on macOS

Requires Python 3, Go, FFmpeg with libx264, ffprobe, Apple clang and Cocoa. Work in a fresh Reel project folder under `reels/<slug>/` (or `reel/<slug>/`). Set SKILL to the installed directory. Keep source recordings separate. Place the chosen WAV at assets/audio/voice.wav.

Listen to the recording. Write assets/cues in UTF-8, one phrase per line. Use seconds, a scene title with up to four short items separated by ~, then one or two Khmer caption lines separated by |. Start at zero. Times increase and each cue ends at the next start. Example only:

```text
0|HTTP~GET /products|ពេលបងបើកហាងអនឡាញ
2.5|REQUEST~Browser~Server|តើអ្នកណាផ្ញើសំណើទៅ Server?
```

Copy scripts/scene.m to the new project. Replace its sample card loop with the recommended animation. Keep the caption drawing, frame loop, thumbnail and stdout stream. Variables t and p are elapsed seconds and time within this cue. `scripts/mixer/mix.go` automatically synthesizes full, clearly audible, peak-normalized Sound Effects (Hook Pop, Scene Transition Whoosh, Command Click, Warning Boom, Comedy Boing, and Outro Sparkle Chime) synced to `assets/cues` and mixed at `volume=0.55` under `-16 LUFS` voiceover; adapt a project copy of `mix.go` if you want extra custom SFX cues.

```sh
SKILL="$HOME/Development/gemini-tts-studio/skills/khmer-reel-video-studio"
cp "$SKILL/scripts/scene.m" scene.m
# Customize scene.m and prepare assets/cues before rendering
python3 "$SKILL/scripts/render.py" --scene scene.m
```

Output includes `reel.mp4` and `captions.srt`. For `output/thumbnail.png`, **do NOT use a plain screenshot of Frame 0**—generate a dedicated, high-CTR cover poster (custom focal artwork via `image-generator` + giant 2–4 word Khmer curiosity headline + accent badge) designed to make viewers want to click and watch. Inspect frame zero, midpoint, transitions and ending. Check every cue by ear, then write `output/post.txt` for the new subject. Horizontal layouts and other platforms need a separate renderer.

## Exact Database Index example

Start in an empty folder with SKILL set as above. Supply the 47.59-second second take locally. Audio is intentionally excluded from the repository.

```sh
mkdir -p assets/audio
cp "$HOME/TeleDrive/*/assets/audio/voice.wav" assets/audio/voice.wav
cp "$SKILL/references/*/assets/cues" assets/cues
python3 "$SKILL/scripts/render.py" --reference
```

The reference uses the fixed 48-second scene and sound timeline. Its script, cues, post text, Cocoa drawing code and Go mixer live in references/database-index. Never use reference mode for a fresh recording.

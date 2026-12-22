# Khmer Gemini Omni Video Guide (Hands, Physics & Fluid Action)

Use this style whenever a video needs **natural motion that local code cannot draw cleanly**: realistic hands, finger gestures, fluid body acting, crowds, vehicles, water/fire/wind physics, or cinematic 3D/live-action.

## Auto-All Pipeline (Inside `khmer-reel-video-studio`)
1. **Script & Locked Voiceover:** Write Phnom Penh spoken Khmer (`assets/script.txt`), generate single-take dry voiceover (`assets/audio/voice.wav`), build `timings.json`, and run pre-render `verify_sync.py`.
2. **Generate Silent Omni Clips (`assets/raw/01.mp4 .. NN.mp4`):**
   - Write continuity-locked shot prompts (`assets/veo_prompts.md`) matching each voice beat (`5–8s` per shot, always ending with: `Silent video only. NO spoken dialogue, NO music, NO subtitles, NO text, NO watermarks.`).
   - **Automated API route** (confirm paid API usage once at start):
     ```bash
     python3 "$SKILL/scripts/generate_ai_video.py" --prompts assets/veo_prompts.md --out assets/raw
     ```
     Automatically chains end-frames (`assets/anchors/NN_end.png`) across clips.
   - **Gemini App (`gemini.google.com`) route** (no AI Studio needed): output copy-ready multi-turn conversational prompts for the Gemini App; once clips land in `assets/raw/`, auto-run Steps 3–4.
3. **Strip AI Audio & Composite:** Strip any Omni audio (`-an`), match clip durations to `timings.json`, mix locked Khmer voice (`-16 LUFS`) + SFX (`scripts/mixer/mix.go`) + ducked BGM (`-24 dB`), burn crisp outlined Khmer captions (`Kantumruy Pro`), and generate `output/thumbnail.png`.
4. **Mandatory Sync & Visual QA:** Run post-render `verify_sync.py` (`<= 60ms` voice/video/CC alignment) + `ffprobe` + inspect peak frames via `read_file`. Fix and re-render on any drift before delivery.

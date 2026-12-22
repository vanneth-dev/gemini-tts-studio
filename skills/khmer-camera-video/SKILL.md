---
name: khmer-camera-video
description: Produce and edit Khmer camera-style videos — YouTuber/presenter talking-head videos, editing existing recorded footage/audio, live-action short films (ភាពយន្តខ្លី), hands-on demos, and 3D product showcases — with preserved original audio, pro editing presets, J/L cuts, synced Khmer captions, and thumbnails. Use whenever the user asks to edit a recorded video, make a YouTuber/camera video, short film, or product promo ad.
---

# Khmer Camera, Presenter & Footage Editing (`khmer-camera-video`)

Focused production and editing workflow for camera-style videos, presenter footage, short films, and product promos using the shared Gemini TTS Studio core (`$CORE = $STUDIO/skills/khmer-reel-video-studio`).

## 1. Camera & Editing Modes
| Mode | Use For | Reference |
| --- | --- | --- |
| **Existing Recording / Footage Edit** | Trim pauses carefully, keep approved original voice intact, add B-roll, zoom punch-ins, SFX, and synced Khmer captions | `$CORE/references/pro-editing-presets.md` |
| **YouTuber / Presenter / Hands-On Demo** | Shot list, framing, lighting, clean screen/product cutaways, natural conversational pacing | `$CORE/references/camera-production.md` |
| **Short Film (`ភាពយន្តខ្លី`)** | Lens choices, blocking, lighting, scene continuity, and transitions | `$CORE/references/camera-production.md` |
| **Product Ad / 3D Product Showcase** | Show product in first 2s, crisp promo cuts, benefit callouts, clean CTA | `$CORE/references/pro-editing-presets.md` · `$CORE/references/camera-production.md` |

## 2. Ask Once at Start → Then Auto-All (Skip When Footage & Instructions Are Provided)
- **If user supplies a recording:** Inspect file with `ffprobe`, preserve original audio/speech (never replace approved voice with synthetic TTS unless explicitly requested), stage audio at `assets/audio/voice.wav`, and run Step 3 automatically end-to-end.
- **If starting from scratch:** Ask one short Khmer question for missing details (mode, duration, aspect `9:16` or `16:9`, voice/presenter, signature `@vannethtak · Full-Stack Developer`), then **run Step 3 automatically end-to-end with zero extra stops**.

## 3. Production & Editing Pipeline
1. **Audio & Transcript Lock:**
   - For recorded footage: extract clean PCM audio (`48 kHz`, `-16 LUFS` loudness leveling), run word-level alignment (`timings.json`) preserving natural Khmer speech.
   - For narrated camera/product promos: generate single-take dry voiceover via Gemini TTS Studio (`gemini-3.8-flash-tts`, `Charon`, `speed: 1.0`, `enableSfx: false`, direction in `$CORE/references/khmer-voice-and-script.md`).
2. **Pre-Render Sync Gate:**
   ```sh
   python3 "$CORE/scripts/verify_sync.py" --audio assets/audio/voice.wav --timings timings.json --write-srt assets/subtitles/captions.srt
   ```
3. **Edit & Composite:**
   - Apply pro pacing from `$CORE/references/pro-editing-presets.md` (clean straight cuts `~85%`, subtle zoom punch-ins on key points, subtle SFX + voice-ducked BGM `-24 dB` or no BGM for raw vlog).
   - Render crisp Khmer captions (`Kantumruy Pro`, intact subscripts, bottom safe zone).
   - Never expose private footage or upload user faces/recordings without explicit permission.
4. **Mandatory Sync QA & Deliver:**
   - **Agentic Sync Verification (Required Before Delivery):** Run post-render `python3 "$CORE/scripts/verify_sync.py" --audio assets/audio/voice.wav --timings timings.json --video output/video.mp4 --srt output/captions.srt` + `ffprobe` to verify voiceover/original audio, video, and CC align within `<= 60ms`. If audio runs faster or slower than CC or video, **stop, fix `timings.json`, re-render, and re-verify** until it passes.
   - Visually inspect (`read_file`) peak frames + dedicated `output/thumbnail.png` and deliver `output/video.mp4`, `output/captions.srt`, `output/thumbnail.png`, and `output/post.txt`.

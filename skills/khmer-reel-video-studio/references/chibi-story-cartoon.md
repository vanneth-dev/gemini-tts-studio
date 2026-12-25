# Dev Story Stick-Cartoon (`chibi-story-cartoon`)

Pure **Story Stick-Cartoon (`reel-2.mp4` sleek rigged engine)** preset inside `khmer-reel-video-studio` (Style **#7**) tailored for Khmer developer comedy and tech stories — using the proven full-body articulated `scripts/render_stickman.py` rig with a clean minimalist Dev character preset (`short` hair + `glasses` for the lead, `cap` accessory for the second character, `yellow`/`teal` outfits), clean full-bleed cozy 2D storybook backdrops, comic speech bubbles, and `text_card` callouts.

> **Why `render_stickman.py`?** Never paste a flat-vector laptop or floating torso over an illustrated room background. Keeping everything on the single articulated `render_stickman.py` rig guarantees natural standing proportions, elbows/knees, floor grounding, smooth camera zoom/pan, procedural comic SFX, and zero visual style clash.

## 1. Dev Character Preset (`storyboard.json`)

- **Primary Dev (`Me Now`):** `"outfit": "yellow"`, `"hair": "short"`, `"hair_color": "black"`, `"accessory": "glasses"`, `"scale": 1.38`
- **Past Self / Intern / Teammate:** `"outfit": "teal"` (or `"blue"`), `"hair": null`, `"accessory": "cap"`, `"accent": "navy"`, `"scale": 1.32`
- **Framing & Props:** Full-bleed cozy 2D storybook backdrops (`bg_dim: 0.18–0.22`, `ground_y: 0.67`), floating `text_card` badges (`y: 0.18`), comic speech bubbles, and lightweight animated props (`bug`, `question_mark`, `exclamation`, `lightbulb`, `explosion`) — no floating desk/laptop overlays.
- **Audio & Lip-Sync:** Locked `assets/audio/voice.wav` + `timings.json` (`<= 60ms` drift, `0.0ms` target), `180–2400 Hz` Khmer vowel-band lip-sync, bold outlined Khmer + English captions (`NotoSansKhmer-Bold` + `NotoSans-Bold`).

## 2. Render & Verify Commands

```bash
python3 "$SKILL/scripts/render_stickman.py" \
  --storyboard storyboard.json \
  --timings timings.json \
  --voice assets/audio/voice.wav \
  --audio assets/audio/mixed_audio.wav \
  --out output/video.mp4 \
  --previews output/previews/

python3 "$SKILL/scripts/qa_video.py" \
  --video output/video.mp4 \
  --audio assets/audio/voice.wav \
  --timings timings.json \
  --srt output/captions.srt
```

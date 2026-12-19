---
name: pro-video-editor
description: >-
  Edit videos with the craft, pacing, sound design, and visual polish of a senior human video editor.
  Use whenever the user asks to edit, cut, polish, caption, grade, or produce any video (Reels, TikTok,
  YouTube Shorts, YouTube long-form, talking-head, product ads, explainers, promos, or montages) using
  invideo, FFmpeg/Remotion, or CapCut Desktop asset/draft prep—especially when they want a natural,
  pro-editor feel instead of generic AI templates.
---

# Pro Video Editor

Edit like a senior human editor on a real client job—not an automated template. Every cut, sound effect, caption, and camera move must earn its place.

## 1. Pick the Right Editing Engine

Choose based on what the user wants to do with the result:

| Goal | Primary Engine | Notes |
|---|---|---|
| Full editable timeline (recommended default) | **invideo** (`invideo` + `invideo-timeline` + `invideo-media` skills) | Best for live multitrack editing, keyframes, color grading, audio ducking, and letting the user inspect/tweak every cut on a timeline. |
| Local batch/programmatic render or exact CLI control | **FFmpeg / Remotion** | Best for deterministic local cuts, silence removal, burned-in captions, audio mastering, or code-driven motion graphics. |
| Finalizing inside CapCut Desktop | **Asset prep + optional draft assembly** | Prepare cleaned/trimmed clips, mastered voiceover, `.srt` captions, and B-roll—or assemble a basic local `draft_content.json` for the user to finish and export in CapCut Desktop. |

When using **invideo**, also load the `invideo` skill (and `invideo-timeline` / `invideo-media` as needed) so you follow its exact timeline operations and frame-check loop.

---

## 2. The 6-Stage Pro Editing Pipeline

Follow these stages in order. Never jump straight into random timeline edits without Stage 1 and Stage 2.

### Stage 1: Creative Brief (Fast & Sharp)
Confirm (or infer cleanly from the user's assets/prompt):
1. **Format & Aspect Ratio:** `9:16` (Reels/TikTok/Shorts), `16:9` (YouTube), or `4:5` / `1:1` (Feed).
2. **Style Preset:** Load [`references/style-presets.md`](./references/style-presets.md) and pick the closest preset (e.g., *Retention Short-Form*, *Clean Tech/Educational*, *Cinematic Story*, *Product Ad*, or *Khmer/Bilingual*).
3. **Core Promise:** What should the viewer feel or do by the end?

### Stage 2: Beat Sheet / Edit Decision List (EDL)
Before touching the timeline, draft a concise timecoded Beat Sheet:
- **0:00–0:03 (Hook):** Immediate visual + audio pattern interrupt. Start on the strongest frame or boldest line—never a slow fade-in, throat clear, or "Hi guys, welcome back."
- **Body Beats:** Break the script/footage into beats with:
  - Timecode range
  - A-roll / B-roll / Graphic layer
  - Shot scale change (wide → medium → 108–112% punch-in)
  - Audio note (music energy, J/L-cut, SFX cue)
  - Caption emphasis word(s)
- **Final Beat (Payoff / Loop / CTA):** End cleanly on a punchline, visual payoff, or seamless loop back to Frame 0.

### Stage 3: Assembly & Human Pacing Cut
Cut for **rhythm and emotion**, not uniform timers:
- **Tighten speech naturally:** Remove dead air and silences longer than `0.25s–0.35s` in fast short-form (or `0.5s` in documentary/calm pacing), while keeping natural micro-breaths so the speaker still sounds human.
- **Use J-cuts & L-cuts:** Let the next clip's audio enter `0.2s–0.4s` before the visual cut (J-cut) or let the previous audio trail briefly into the next shot (L-cut). This is the #1 technique that makes edits feel human instead of stitched.
- **Cut on action or beat:** Place cuts on physical movement, gesture peaks, or musical transients/downbeats.
- **Pattern interrupt every 2–4 seconds (short-form) or 5–8 seconds (long-form):** Vary shot scale (subtle 105–112% punch-in on emphasis), cut to relevant B-roll, pop a clean visual callout, or shift framing.
- **Straight cuts are king:** Use clean straight cuts for ~85% of edits. Reserve dissolves, whip pans, or zooms strictly for topic/scene shifts.

### Stage 4: Sound Design & Mixing Pass
Treat audio as 50% of perceived video quality. Follow the exact targets in [`references/audio-and-qa-checklist.md`](./references/audio-and-qa-checklist.md):
- **Build in separate audio lanes:** `Dialogue/VO`, `Music`, `SFX`, and `Room Tone/Ambience`.
- **Voice-first hierarchy:** Dialogue sits loud, clear, and centered (`-14` to `-16 LUFS` integrated).
- **Dynamic music ducking:** Music stays `-22` to `-26 dB` under speech, swells naturally during visual-only gaps, and cuts/drops cleanly on punchlines or key reveals.
- **Purposeful SFX (ear candy):** Use subtle risers, whooshes, UI clicks, pops, or low hits (`-14` to `-18 dB`) *only* to reinforce meaningful transitions, text reveals, or emphasis. Never spam SFX on every single cut.

### Stage 5: Visual Polish, Motion & Typography
- **One cohesive color grade:** Match exposure, white balance, and contrast across all clips so A-roll and B-roll feel shot in the same world.
- **One motion language:** Every zoom, slide, or title reveal uses smooth easing (ease-out / cubic-bezier)—never linear robotic movement. Nothing moves without a reason.
- **Caption discipline:**
  - 2–5 words per beat (short-form) or max 2 short lines (long-form).
  - Highlight 1–2 power words per line with brand accent color or weight—not every word.
  - Strong readability: clean sans-serif or bold display font + subtle dark shadow/stroke or soft pill behind text.
  - Respect platform safe zones (see [`references/audio-and-qa-checklist.md`](./references/audio-and-qa-checklist.md)).

### Stage 6: Mandatory "Watch & Critique" QA Pass
Never deliver a first-pass render blindly. Before presenting the final video or export:
1. **Inspect key frames** (Frame 0 hook, major transitions, caption peaks, B-roll swaps, end frame).
2. **Audit the audio mix** (imagine listening on a phone speaker at 50% volume—is every word crisp?).
3. **Run the QA Checklist** in [`references/audio-and-qa-checklist.md`](./references/audio-and-qa-checklist.md).
4. **Fix at least one round of polish issues** before calling the cut ready.

---

## 3. Hard "Never Do" Rules (Anti-AI-Slop)

- **NEVER** use cheesy stock transitions (star wipes, 3D cube spins, random glitch flashes, heart zooms).
- **NEVER** drop generic, off-topic stock B-roll that contradicts what the speaker is saying.
- **NEVER** let background music compete with or drown out the voiceover.
- **NEVER** place captions or graphics inside TikTok/Reels/Shorts UI danger zones (bottom 20%, right side buttons, top 15%).
- **NEVER** leave black bars, mismatched aspect ratios, awkward mid-blink freeze frames, or dead silence at the start (`0:00`).
- **NEVER** cram walls of text onto screen—if the viewer has to pause to read, cut the word count in half.

---

## 4. Reference Files

Read these when planning and polishing an edit:
- [`references/style-presets.md`](./references/style-presets.md) — Pacing, framing, caption, and music rules for 5 pro styles (Retention Short-Form, Clean Tech/Educational, Cinematic Story, Product Ad, and Khmer/Bilingual).
- [`references/audio-and-qa-checklist.md`](./references/audio-and-qa-checklist.md) — Audio mixing levels, ducking settings, platform safe zones, and the pre-export QA checklist.

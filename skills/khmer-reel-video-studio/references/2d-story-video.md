# 2D Lively Animation Engine (Unique Khmer 2D Stories — Dev Skits, Real-Life, What-If & Folktales)

Production system for **original, truly lively 2D animated Khmer videos** (`1080×1920`, `30 fps`) — never static slideshows, and never pixel-copying another creator's characters or channel. Combines **end-frame chained 2D lively video clips** OR **local layered parallax 2D animation** with locked Khmer voiceover (`Piseth` default or user choice), live Khmer karaoke captions, and broadcast-level SFX/audio mix.

---

## 1. Original Visual Styles (Auto-Pick by Story Type — Never Copy External Creators)

Pick **one** signature 2D style per video and lock it for every scene/clip in that video:

| Style Preset | Best For | Signature Look (Original & Distinct) | Ambient & Motion Language |
| --- | --- | --- | --- |
| **A. Khmer 2D Cel-in-Depth (Hybrid — Khmer What-If Signature)** | **Fun Dev Skits, "What-If" Stories, Viral Twists, Modern City Life** | Expressive **strictly flat 2D illustrated characters** composited into **stylized 3D environments** — uniquely Khmer-styled (warm ivory/cream rounded faces, crisp charcoal outlines, graphic eyebrows/eyes/mouths, flat solid-color modern Cambodian/dev outfits like hoodie, polo, krama scarf, lanyard, iced-coffee cup, slim 2D limbs, zero 3D face shading or volume) inside richly lit 3D Phnom Penh cafes, dev desks, street markets, offices, or surreal what-if worlds with ground contact shadows. | Smooth 3D camera tracks/dollies/push-ins, snappy 2D puppet bounces, joint bends, head tilts, swapped expressions, clean cuts on punchlines. |
| **B. Khmer Storybook Parallax 2D** | **Real-Life Heartwarming Stories, Wholesome-Spooky Village Folktales, Family/Culture** | Charming **2D vector-cel characters** (soft cel shading, thick dark-brown outlines, expressive large eyes, authentic Cambodian outfits & settings) across **4 separated depth layers** (sky/BG, midground, characters, foreground leaves/props) with dusk-to-night or golden-hour lighting. | Continuous camera pans & slow push-ins (few hard cuts), breathing/blinking, drifting leaves, fireflies, lantern glow, coffee steam. |
| **C. Hybrid 2D Story + Tech Overlay** | **Story-Driven Coding / Beginner Tutorials** | Style A character reacts to clean dark-navy terminal/UI/diagram cards docked in the upper safe zone. | Voice-synced card pops (`click`/`pop`), red-error → green-fix reveals, subtle punch-ins. |
| **D. Khmer Paper Cutout 2D (`បែបក្រដាស`)** | **Fun Dev Skits, Storytelling, History, Explainers, Viral Shorts** | Handcrafted **layered paper-cutout / cardstock collage** look: textured matte paper characters & props with clean white die-cut borders, subtle real drop shadows onto a warm craft-paper or corkboard background, taped/pinned notes, and crisp colored paper layers. | Tactile stop-motion feel (`12–15 fps` stepped wiggle/boil on `30 fps` timeline), paper flip/unfold reveals, snappy pop-up entrances, hinged joint swings, paper-rustle/pop SFX. |

> **Originality Rule:** Always invent fresh characters, outfits, locations, and color palettes for each new story. Never copy another creator's cast, channel name, or exact scene frames.

---

## 2. Three Lively 2D Production Routes (All Inside One Unified Skill)

Pick the route that fits the user's goal (or recommend the best one in Step B):

| Route | How It Works | Best When |
| --- | --- | --- |
| **Route 1 — Pure Code-Drawn 2D Animation (SVG / HTML5 Canvas / Remotion — \$0 AI Credits)** | AI writes code to draw original Khmer 2D characters + animated props/objects frame-by-frame synced to `timings.json` (`useCurrentFrame()` / deterministic frame renderer → FFmpeg MP4). Zero warping, 100% character consistency, ultra-sharp `1080×1920` vectors. | Daily viral Reels, fun dev skits, explainer stories, fast local builds with **\$0 image/video API cost**. |
| **Route 2 — Local Layered Parallax 2D (Art Layers + Animated Objects)** | Separated BG, transparent character (`scripts/remove_bg.swift`), foreground props, and particle/light layers animated via Cocoa (`scripts/render_pixar.m`) or Remotion — smooth parallax pans, comic punch-ins (`1.0→1.14`), micro-shakes, breathing/blinking, and living props. | Rich illustrated **real-life stories**, **wholesome-spooky Khmer folktales**, or cozy dusk/night scenes. |
| **Route 3 — 10s End-Frame Chained Lively AI Clips (Khmer What-If 5-Stage Engine)** | Silent `9:16` **10-second animated clips** (`totalSeconds / 10` clips) in **Style A (Flat 2D Khmer Characters in Stylized 3D Worlds)**. Capture Clip N's clean final 0.5s frame as Clip N+1's exact starting image, then sync locked Khmer voiceover + SFX + live Khmer CC. | Full fluid **What-If** physical actions (pressing buttons, vanishing worlds, complex character gestures) via AI video tools. |

### Living Objects & Character Animation Rule (Mandatory Across All 3 Routes)
**Never render frozen dead objects or static slideshows.** Every scene must have **both** active character motion and at least **1–2 living animated objects** synced to `timings.json`:
- **Characters:** Subtle idle breathing (`1–2%` torso bob), natural eye blinks every `2.5–4s`, graphic eyebrow/mouth swaps on emotion changes, joint-rotated arm/hand gestures, head tilts on questions/punchlines.
- **Dev / Tech Objects:** Blinking terminal cursor, typing hand taps + `click` SFX, scrolling code lines, pulsing red error badge (`99+`), spinning loading wheel, rising iced-coffee steam, vibrating phone/Slack ping, glowing monitor rim light.
- **Real-Life / Folktale Objects:** Drifting leaves with motion streaks, floating fireflies, swaying lantern light cone, twinkling 4-point stars, gentle wind swirls, flickering candle, moving clouds/traffic lights.
- **Paper Cutout Objects (`បែបក្រដាស`):** Subtle `12 fps` stepped paper-boil wobble, hinged paper-arm/jaw swings, sticky-note peel/pop-ups, masking-tape corner snaps, sliding cardstock clouds/buildings with soft layered shadows, paper-fold/slide scene wipes.
- **Beat-Synced Camera & Prop Energy:** Slow push-in (`1.0 → 1.07`) on story beats, comic punch-in (`1.0 → 1.14`, `0.2s` ease-out + `boing`/`boom`) on twists, damped micro-shake (`3–5px`, `0.25s` + `glitch`/`thud`) on crashes or scares.

---

## 3. Character & Continuity Lock (`assets/character.md`)

Before generating Clip 1 or Scene 1, lock a concise **Continuity Bible** in `assets/character.md`:
1. **Cast (max 2–4 characters):** Unique hair silhouette, exact outfit hex colors, 1 unmistakable accessory (glasses, scarf, lanyard, iced coffee), proportions, and flat-2D linework rule.
2. **World & Lighting:** Starting location, color palette, light direction, key props, and spatial layout.
3. **Story Rule:** What triggers each consequence; missing/changed props or vanished items **stay changed** in all following clips unless the plot explicitly restores them.

### Mandatory Rules for Route 3 (10s End-Frame Chained Prompts)
- **Repeat the full visual style spec verbatim inside EVERY clip prompt** (never write *"same style as before"* — AI video models drift into 3D/photoreal otherwise).
- **2–4 timed visual beats per 10s clip** using local timing (`0–3s`, `3–6s`, `6–8s`, `8–10s`) while showing overall timeline (`00:10–00:20`) outside the prompt.
- **Clip 2..N opening line:** *"Use the attached final-frame screenshot from the previous clip as the starting image. Match its exact composition, character positions, outfits, lighting, and prop states, then continue the action before cutting."*
- **Clean final 0.5s hold:** End every non-final clip on a clear, unblurred, readable full composition (no dissolve, no flash) so the screenshot chains cleanly into the next clip.
- **100% Silent & Text-Free Clips:** Every clip prompt MUST end with: **`Silent output. No dialogue, lip-sync, narration, music, sound effects, captions, speech bubbles, logos, or text.`** Characters communicate through gestures, eyebrows, eyes, and posture; Khmer voiceover + live Khmer CC are layered after stitching.

### Khmer What-If 5-Stage Flow (When User Wants Copy-Ready 10s Video Prompts + Khmer Narration)
When the user asks for a **Khmer What-If / Mark-style 2D-in-3D prompt package** (manual generation in Veo/Kling/Runway/Sora/etc., zero credits spent until requested):
1. **Stage 1 — Duration (10s increments):** Ask `30s (3 clips)`, `60s (6 clips)`, `2m (12 clips)`, `3m (18 clips)`, `5m (30 clips)`, or custom multiple of 10s. Default `9:16` vertical.
2. **Stage 2 — Viral Khmer What-If Idea:** Ask if they have an idea or generate **10 numbered original Khmer What-If ideas** (short Khmer title + 1-line hook: strange everyday discoveries, dev/AI twists, Cambodian daily-life what-ifs, unexpected rules — never repeating the same cliché). Wait for their pick.
3. **Stage 3 — Continuity Bible + All 10s Clip Prompts:** Output compact cast/setting/rule continuity guide, then **separately copyable Clip 1..N prompts** (batch 6 clips at a time for long videos with `Type CONTINUE for Clips X–Y`), repeating the full **Style A (Flat 2D Khmer Cel + Stylized 3D World)** spec verbatim in every clip + `end-frame continuity` starting line on Clips `2..N` + `0.5s` clean final-frame hold + silent/no-text lock.
4. **Stage 4 — Khmer Narrator Script (`ភាសានិយាយ`):** Automatically output voice direction (`Piseth` default or user choice), clip-by-clip 10s alignment table (~20–25 spoken Khmer words per 10s clip), and clean copy-ready narration script.
5. **Stage 5 — Upload Package:** On `NEXT`, output a matching Style A **thumbnail prompt** (text-free + 2–4 word Khmer hook suggestion), **5 curiosity-driven Khmer titles** (1 recommended), and copy-ready **Facebook/TikTok/YouTube Shorts Khmer description** (`@vannethtak · Full-Stack Developer`, 3 hashtags, short AI-animation disclosure).

### Reusable 10s Lively 2D Clip Prompt Skeleton (Style A — Cel-in-Depth)
```text
Create a 10-second vertical 9:16 silent animated clip with 3 connected shots.

MANDATORY VISUAL STYLE:
Hybrid 2D-in-3D animation: characters are STRICTLY FLAT 2D illustrated cels (clean dark-charcoal
outlines, flat solid-color hair and clothing, expressive graphic eyebrows/eyes/mouths, readable
2D hands, zero 3D face shading, zero cylindrical limbs, zero photoreal textures). Characters
move via lively 2D puppet bounces, joint bends, head tilts, and swapped expressions while casting
soft contact shadows onto a STYLIZED DIMENSIONAL ENVIRONMENT (rich perspective, warm directional
lighting, textured everyday props, crisp foreground/background depth).

CAST: [Paste exact character lines from assets/character.md]
SETTING & PROPS: [Location, light direction, current prop states]

0–3s — [BEAT 1]: [Camera framing, clear physical action, facial expression]
3–7s — [BEAT 2]: [Cut or dolly move, escalating action, reaction]
7–10s — [BEAT 3]: [Reveal or visual twist]

FINAL FRAME: [Exact character positions, poses, expressions, and prop states held cleanly for 0.5s]

Silent output. No speech, lip-sync, narration, music, sound effects, captions, speech bubbles, logos, or text.
```

---

## 4. High-Retention Story Formulas (30s – 3.5 min)

Choose the formula that fits the user's topic:

1. **Fun Dev / "What-If" Viral Twist (30s–90s, 3–9 clips):**
   - `0–3s` Cold-open visual hook (relatable dev pain or bizarre what-if discovery)
   - `3–20s` Curiosity / temptation / first attempt (clear cause & effect)
   - `20–40s` Escalating unintended consequences (funny or suspenseful)
   - `40–55s` Unexpected twist / punchline + clean 1-line Khmer takeaway
2. **Wholesome-Spooky / Real-Life Khmer Story (60s–3.5 min):**
   - Warm everyday hook → rumor/problem/dare → tense walk or escalation → **false scare / comic twist** → real scare / peak moment → **harmless, funny reveal** → warm laugh → cozy ending + **1 tiny final gag** (with a deliberate `1.0–1.2s` silent pause before the final pop/startle).

---

## 5. Narration, Sound Design & Broadcast QC

- **Khmer Voiceover:** Use locked single-take **Khmer spoken narration (`ភាសានិយាយ`)** via `gemini-3.8-flash-tts` with the user's chosen voice (`Charon` proven Phnom Penh default, `Piseth`, `Sreymom`, etc.) and the **mandatory 100% native non-tonal Phnom Penh Khmer style direction (ZERO Thai accent/cadence)** from [khmer-voice-and-script.md](khmer-voice-and-script.md). Estimate ~20–25 spoken Khmer words per 10s clip (or ~3.5–4 syllables/sec for dense folktale narration) and always lock visuals to the real measured `timings.json`.
- **Sound Mix Targets:**
  - Voice on top (`-14` to `-16 LUFS` integrated, true peak `<= -1.0 dBFS`, `48 kHz` AAC).
  - Subtle sidechain-ducked BGM or low ambient pad (`~14–24 dB` under voice — drop cleanly on punchlines or before a final startle).
  - Purposeful SFX (`boing`, `glitch`, `click`, `whoosh`, `pop`, `chime`, or low sub-boom stinger on scares/twists).
- **Live Khmer Captions:** Render crisp word-by-word Khmer karaoke captions (`Noto Sans Khmer` / `Kantumruy Pro`) safely in the bottom 24% zone — never covering faces or key prop actions.
- **Visual & Sync QA:** Run `scripts/verify_sync.py` (pre-render + post-render), inspect a contact sheet / peak frames (`read_file`) to confirm zero 3D-character drift, zero extra fingers, zero stray AI text, and clean audio loudness (`ebur128` / `ffprobe`).

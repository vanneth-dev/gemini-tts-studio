# 2D Story Styles, Living Objects & Layered Parallax Hub

Shared visual styles, living-object rules, and **Layered Parallax 2D** workflow for `khmer-reel-video-studio`.

- For **Pure Code-Drawn 2D (`$0` video credits → local MP4)**, load [khmer-code-2d-engine.md](khmer-code-2d-engine.md).
- For **5-Stage What-If 2D-in-3D (10s end-frame chained prompts)**, load [khmer-what-if-2d-engine.md](khmer-what-if-2d-engine.md).
- For **Voiceover & strict zero-Thai Phnom Penh Khmer rules**, load [khmer-voice-and-script.md](khmer-voice-and-script.md).

---

## 1. Four Original Khmer 2D Visual Styles (Lock 1 Per Video)

| Style | Best For | Signature Look (Original — Never Copy Other Creators) |
| --- | --- | --- |
| **A. Khmer 2D Cel-in-Depth** | Fun dev skits, What-If twists, modern city life | Flat 2D characters (warm ivory faces, dark-charcoal outlines, solid-color Cambodian/dev outfits, slim 2D limbs, zero 3D shading) inside stylized 3D environments with ground shadows. |
| **B. Khmer Storybook Parallax 2D** | Real-life Cambodian stories, wholesome-spooky folktales | Soft-cel 2D vector characters across **4 separated depth layers** (BG, midground, characters, foreground props) with dusk/night or golden-hour lighting. |
| **C. Hybrid 2D + Tech Overlay** | Story-driven coding / beginner tutorials | Expressive 2D character reacting to clean dark-navy terminal/code/diagram cards in the upper safe zone. |
| **D. Khmer Paper Cutout 2D (`បែបក្រដាស`)** | Dev comedy, explainers, storytelling, viral Shorts | Matte cardstock cutouts with white die-cut borders, soft drop shadows, craft-paper/collage backgrounds, and tactile `12 fps` stepped paper-boil wobble on a `30 fps` timeline. |

---

## 2. Mandatory Living Objects & Character Motion Rules

**Never render static slides or frozen background props.** Every 2D scene must animate both the character AND `1–2` living objects synced to `timings.json`:
- **Characters:** Subtle breathing torso bob, eye blinks every `2.5–4s`, graphic eyebrow/mouth swaps on mood changes, hinged arm/hand gestures, head tilts on punchlines.
- **Dev / Tech Props:** Blinking terminal cursor, typing hand taps (`click` SFX), scrolling code, pulsing `99+` error badge, spinning loader, rising iced-coffee steam, vibrating phone ping.
- **Real-Life / Folktale Props:** Drifting leaves with motion streaks, fireflies, swaying lantern light cone, twinkling 4-point stars, wind swirls, flickering candle.
- **Paper Cutout (`បែបក្រដាស`) Props:** Quantized `12 fps` subtle wobble (`±1.2°`), hinged paper-arm/jaw swings, sticky-note peel/pop-ups, sliding cardstock clouds/buildings, paper-fold wipes.
- **Camera Energy:** Slow push-in (`1.0→1.07`) on story beats, comic punch-in (`1.0→1.14`, `0.2s` + `boing`/`boom`) on punchlines, damped micro-shake (`3–5px`, `0.25s` + `glitch`/`thud`) on crashes/scares. Keep `~85%` clean straight cuts.

---

## 3. Layered Parallax 2D Workflow (Real-Life & Wholesome-Spooky Stories)

Use this route when building illustrated multi-layer stories locally (zero video API credits):
1. **Lock Character Sheet (`assets/character.md`):** Fix hair, outfit hex colors, 1 signature prop, and art style; pass Scene 1 as visual reference into `image-generator` for `scene_02..NN` (always prompt **`NO text, NO letters, NO numbers, NO watermarks`**).
2. **Separate Layers:** Cut characters cleanly with `swift "$SKILL/scripts/remove_bg.swift" <in> <out.png>` and layer BG + character + foreground leaves/props + light/particles in Cocoa (`scripts/render_pixar.m`) or Remotion.
3. **Wholesome-Spooky / Real-Life Arc (60s–3.5m):** Warm hook → rumor/problem → escalation → false scare/twist → harmless funny reveal → warm laugh → cozy ending + **1 tiny final gag** (with a `1.0–1.2s` silent pause before the final hit).
4. **Sync & QA:** Lock to `assets/audio/voice.wav` + `timings.json`, mix `-14` to `-16 LUFS` (`<= -1.0 dBFS` true peak), run `scripts/verify_sync.py`, and inspect peak frames (`read_file`).

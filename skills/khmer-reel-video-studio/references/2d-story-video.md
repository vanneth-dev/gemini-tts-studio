# 2D Story Styles, Living Objects & Layered Parallax Hub

Shared visual styles, living-object rules, and **Layered Parallax 2D** workflow for `khmer-reel-video-studio`.

- For **Pure Code-Drawn 2D (`$0` video credits → local MP4)**, load [khmer-code-2d-engine.md](khmer-code-2d-engine.md).
- For **5-Stage What-If 2D-in-3D (10s end-frame chained prompts)**, load [khmer-what-if-2d-engine.md](khmer-what-if-2d-engine.md).
- For **Voiceover & strict native non-tonal Phnom Penh Khmer rules**, load [khmer-voice-and-script.md](khmer-voice-and-script.md).

---

## 1. Five Original Khmer 2D Visual Styles (Lock 1 Per Video)

| Style | Best For | Signature Look (Original — Never Copy Other Creators) |
| --- | --- | --- |
| **A. Khmer 2D Cel-in-Depth** | Fun dev skits, What-If twists, modern city life | Flat 2D characters (warm ivory faces, dark-charcoal outlines, solid-color Cambodian/dev outfits, slim 2D limbs, zero 3D shading) inside stylized 3D environments with ground shadows. |
| **B. Khmer Storybook Parallax 2D** | Real-life Cambodian stories, wholesome-spooky folktales | Soft-cel 2D vector characters across **4 separated depth layers** (BG, midground, characters, foreground props) with dusk/night or golden-hour lighting. |
| **C. Hybrid 2D + Tech Overlay** | Story-driven coding / beginner tutorials | Expressive 2D character reacting to clean dark-navy terminal/code/diagram cards in the upper safe zone. |
| **D. Khmer Paper Cutout 2D (`បែបក្រដាស`)** | Dev comedy, explainers, storytelling, viral Shorts | Matte cardstock cutouts with white die-cut borders, soft drop shadows, craft-paper/collage backgrounds, and tactile `12 fps` stepped hinge motion on a `30 fps` timeline. |
| **E. Khmer Stick Cartoon** | Narrated comedy, history explainers, everyday mishaps | Simple expressive actors against colorful illustrated scenery. Apply the [quality criteria](../SKILL.md). |

### E — From a story to a short
- Before drawing, map each narration cue to a framing, actor verb, prop change and exit pose. Reuse the same set from multiple distances. Keep the horizon, screen direction and prop ownership consistent across cuts.
- Make the face about one third of standing height. Use a charcoal contour, small eyes, independent brows and a few drawn mouth shapes. Distinguish cast by silhouette and one accessory, such as a checked krama or a motorcycle helmet. Keep narration offscreen.
- Build depth with a pale sky, distant roofs or sugar palms, a saturated playing area and a cropped foreground edge. Leave quiet space behind faces. Use a flat contact ellipse at the feet. Animate a passing silhouette or fluttering awning only when it supports the action.
- Use a locked wide shot for physical comedy. Cut closer on a realization, hold the expression for 8–12 frames at 30 fps, then cut wide to expose the consequence. Move the camera only when it reveals information.
- **Original 30s example:** 0–3s a market vendor spots a loose receipt. 3–9s a fan blows it along the counter. 9–16s two vendors chase it past stacked baskets. 16–20s close on a puzzled eyebrow as the fan stops. 20–27s wide reveal of the receipt stuck to the first vendor’s back. 27–30s the fan restarts and both duck. Adjust cuts to the recorded Khmer take.
- Review the silent sequence at phone size. The viewer should recognize who acted, what moved and why the ending is funny. If unclear, restage the silhouettes before adding captions.

---

## 2. Mandatory Living Objects & Character Motion Rules

**Never render static slides or frozen background props.** Outside deliberate holds, every 2D scene must animate both the character AND `1–2` living objects synced to `timings.json`:
- **Characters:** Subtle breathing torso bob, eye blinks every `2.5–4s`, graphic eyebrow/mouth swaps on mood changes, hinged arm/hand gestures, head tilts on punchlines.
- **Voice-Synced Lip-Sync (2D & 2D-in-3D Mandatory):** Never animate a talking mouth with a fixed fast loop timer (`sin`/`modulo`). Always drive mouth open/close from `scripts/lipsync_curve.py` (`assets/audio/voice.wav` → `lipsync.json` `openness` & `wideness`): mouth opens smoothly on Khmer vowels (`180–2400 Hz`, round on back vowels `ូ/ោ/ុ`, wider on front vowels `ា/េ/ែ/ី`) and stays **closed** during pauses, breaths, and silence.
- **Dev / Tech Props:** Blinking terminal cursor, typing hand taps (`click` SFX), scrolling code, pulsing `99+` error badge, spinning loader, rising iced-coffee steam, vibrating phone ping.
- **Real-Life / Folktale Props:** Drifting leaves with motion streaks, fireflies, swaying lantern light cone, twinkling 4-point stars, wind swirls, flickering candle.
- **Cause and response:** Assign each prop a trigger, pivot, contact and ending pose. A bumped table rocks the straw first, ice follows, then ripples fade. Offset ambient loops and reduce their amplitude during the punchline.
- **Paper Cutout (បែបក្រដាស):** Sample rigid artwork at `floor(frame * 12 / 30) / 12` (alternating 3/2 frame holds). Keep camera, captions and audio on the master clock. Key contact on the nearest exposure and keep the hand and prop on that same exposure.
- Pin arm and jaw at hidden overlaps. Ease a sticky note around its glued edge, overshoot once by ≤1.2°, settle flat. Anchor grain and white trim to the piece. Increase shadow offset only as paper lifts. Keep light direction fixed. For paper boil cycle two edge drawings during movement only, never jitter the entire frame. Slide cardstock clouds or use a fold wipe between scenes.
- **Camera Energy:** Slow push-in (`1.0→1.07`) on story beats, comic punch-in (`1.0→1.14`, `0.2s` + `boing`/`boom`) on punchlines, damped micro-shake (`3–5px`, `0.25s` + `glitch`/`thud`) on crashes/scares. Keep `~85%` clean straight cuts.

---

## 3. Layered Parallax 2D Workflow (Real-Life & Wholesome-Spooky Stories)

Use this route when building illustrated multi-layer stories locally (zero video API credits):
1. **Lock Character Sheet (`assets/character.md`):** Fix hair, outfit hex colors, 1 signature prop, and art style; pass Scene 1 as visual reference into `image-generator` for `scene_02..NN` (always prompt **`NO text, NO letters, NO numbers, NO watermarks`**).
2. **Separate Layers:** Cut characters cleanly with `swift "$SKILL/scripts/remove_bg.swift" <in> <out.png>` and layer BG + character + foreground leaves/props + light/particles in Cocoa (`scripts/render_pixar.m`) or Remotion.
3. **Wholesome-Spooky / Real-Life Arc (60s–3.5m):** Warm hook → rumor/problem → escalation → false scare/twist → harmless funny reveal → warm laugh → cozy ending + **1 tiny final gag** (with a `1.0–1.2s` silent pause before the final hit).
4. **Sync & QA:** Lock to `assets/audio/voice.wav` + `timings.json`, mix `-14` to `-16 LUFS` (`<= -1.0 dBFS` true peak), run `scripts/verify_sync.py`, and inspect peak frames (`read_file`).

---
trigger: always_on
description: Workspace 9:16 Reels video style rules mirrored from style-sheet.md
---

# 9:16 Reels Video Style Rules (Mirrored from `style-sheet.md`)

Always follow `style-sheet.md` at the workspace root for every video generation, edit, caption pass, and render. Keep `style-sheet.md` and this rule file in sync when updating style defaults.

## 1. Format & Canvas
- **Resolution:** `1080×1920` (`9:16` vertical), `30 fps`, H.264 `yuv420p` MP4.
- **Safe Zones:** Top `220 px`, Bottom `360 px`, Left `72 px`, Right `150 px`. Keep all focal elements and text inside `x: 72..930`, `y: 220..1560`.
- **Folders:** `studio/raw-videos/`, `studio/style-reference/`, `studio/audio/`, `studio/projects/`, `studio/export/`.

## 2. Color Palette & Typography
- **Aesthetic:** Clean, minimal, soft neutrals, subtle shadow, `2–4 px` border radius on UI cards/badges.
- **Colors:** Dark bg `#0F1115` / light bg `#F7F7F5`; primary accent `#3B82F6`; karaoke highlight `#FACC15` or `#22C55E`; text `#F5F7FA` (dark) / `#14171F` (light).
- **Fonts:** Khmer `Kantumruy Pro` (Bold `700` headings/captions, Medium `500` body); Latin `Inter`; Code `JetBrains Mono`.
- **Khmer Safety:** Shape full Khmer lines together; never split mid-cluster (`្` subscripts/vowels); never use negative stroke width on Khmer text.

## 3. Motion & Transitions
- **Easing:** Enter `cubic-bezier(0.22, 1, 0.36, 1)`, Exit `cubic-bezier(0.4, 0, 1, 1)`, Pop `cubic-bezier(0.34, 1.56, 0.64, 1)`.
- **Pacing:** Hook in `0–3 s` (never black Frame 0), visual beat shift every `2.0–3.5 s`, scene boundaries locked to measured voiceover timestamps.
- **Minimal Voice-to-Object Focus ("Say A → Animate A"):** When voiceover names an on-screen object (`A`, `B`, `C`, icon, card, step, code line), subtly highlight it on its `triggerWord` (`1.0 → 1.03–1.05×` scale, thin accent border/tint, or soft dim on siblings `0.55–0.65` — no heavy glow/bounce/clutter); settle `A` when voice moves to `B`.
- **Transitions:** Hard cuts on speech beats or fast `180–260 ms` slide/fade transitions.

## 4. Captions & Overlays
- **Karaoke Highlight:** Word-level timestamps (`#FFFFFF` base, `#FACC15` active word, `1.05×` subtle scale), cleared during pauses.
- **Placement:** Centered at `y: 1320–1480 px` (inside safe zone), `1–2` short lines, `24×12 px` padding, `4 px` radius, `rgba(15, 17, 21, 0.72)` pill.

## 5. Audio & SFX
- **Voiceover:** `48 kHz`, `-16 LUFS`, true peak `<= -1.5 dBTP`, continuous `1.0×` take.
- **BGM:** Duck `-22 dB` to `-24 dB` under speech.
- **SFX:** Frame-locked whoosh/click/pop at `-18 dB` to `-14 dB`; final master `<= -1.0 dBTP`.

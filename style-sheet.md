# 9:16 Reels Video Style Sheet

Default production spec for all local `9:16` animated Reels created in this workspace with HyperFrames, FFmpeg, OpenAI Whisper, and Edge TTS.

## 1. Format & Canvas
- **Resolution:** `1080×1920` (`9:16` vertical)
- **Frame Rate:** `30 fps` (`yuv420p`, H.264 MP4)
- **Safe Zones (Reels / TikTok / Shorts UI):**
  - Top margin: `220 px` (status bar, header, tabs)
  - Bottom margin: `360 px` (caption block, account name, action bar)
  - Left margin: `72 px`
  - Right margin: `150 px` (like/comment/share icons)
- **Active Focal Area:** `x: 72..930`, `y: 220..1560`
- **Export Target:** `studio/export/<project-slug>.mp4`

## 2. Color Palette & Typography
- **Aesthetic:** Clean, minimal, high-contrast on mobile screens; low shadow and tight radius (`2–4 px` for UI cards/badges, `8–12 px` max for hero containers).
- **Palette (Soft Neutrals + Crisp Accent):**
  - Background Primary: `#0F1115` (dark mode) or `#F7F7F5` (light mode)
  - Surface / Card: `#181B22` (dark) or `#FFFFFF` (light), `1 px` subtle border (`rgba(255,255,255,0.08)` / `rgba(15,17,21,0.08)`)
  - Text Primary: `#F5F7FA` (dark) or `#14171F` (light)
  - Text Muted: `#9CA3AF` (dark) or `#525866` (light)
  - Primary Accent: `#3B82F6` (clean tech blue)
  - Highlight / Karaoke Accent: `#FACC15` (warm yellow) or `#22C55E` (emerald)
  - Alert / Contrast Accent: `#EF4444`
- **Typography:**
  - Khmer (Headings, Body, Captions): `Kantumruy Pro` (Bold `700` for headings/captions, Medium `500` for body)
  - Latin / UI / Code: `Inter` (headings/body), `JetBrains Mono` (code blocks)
  - Minimum readable mobile sizes: Heading `56–72 px`, Body `34–42 px`, Captions `48–56 px`
  - **Khmer Rendering Rule:** Shape full Khmer lines together; never split mid-cluster (`្` subscripts/vowels) and never use negative stroke width on Khmer text.

## 3. Motion & Transitions
- **Easing Curves:**
  - Enter / Reveal: `cubic-bezier(0.22, 1, 0.36, 1)` (fast out, smooth settle)
  - Exit: `cubic-bezier(0.4, 0, 1, 1)`
  - Micro-pop / Emphasis: `cubic-bezier(0.34, 1.56, 0.64, 1)` (subtle overshoot)
- **Scene Pacing & Cut Frequency:**
  - Cold-open hook within first `0.0–3.0 s` (immediate visual motion on Frame 0; never black Frame 0).
  - Visual change or beat shift every `2.0–3.5 s` to hold retention.
  - Lock scene boundaries to measured voiceover timestamps (never guessed fixed durations).
- **Minimal Voice-to-Object Focus ("Say A → Animate A"):**
  - When voiceover names an on-screen object (`A`, `B`, `C`, icon, card, step, code line), subtly highlight that exact object on its `triggerWord` timestamp (`word.startSec .. word.endSec`) so viewers easily follow the voice.
  - Keep it clean and minimal (pick 1–2): gentle scale (`1.0 → 1.03–1.05×`), thin `1–2 px` accent border/tint, or soft dim on siblings (`opacity: 0.55–0.65`). No heavy glow, big bounce, or clutter; settle `A` smoothly when voice moves to `B`.
- **Transitions:**
  - Prefer clean hard cuts on speech beats (`0 ms`) or fast directional slides / opacity fades (`180–260 ms`).
  - Avoid slow or repetitive spin/zoom transitions.

## 4. Captions & Overlays
- **Style:** Word-by-word karaoke highlight driven by Whisper / measured timestamps.
- **Colors:** Unspoken text `#FFFFFF` (with clean dark pill or `3 px` soft shadow), active spoken word `#FACC15` (or accent pill) with subtle `1.05×` scale emphasis.
- **Placement:** Centered horizontally in safe zone (`y: 1320–1480 px`, above bottom UI margin).
- **Layout & Padding:** Max `1–2` short lines (`4–6` words per cue), horizontal padding `24 px`, vertical padding `12 px`, container radius `4 px`, background `rgba(15, 17, 21, 0.72)`.
- **Pauses:** Clear active-word highlight during silent pauses.

## 5. Audio & SFX
- **Voiceover:**
  - Sample rate `48 kHz`, mono/stereo WAV source in `studio/audio/`.
  - Target integrated loudness: `-16 LUFS` (true peak `<= -1.5 dBTP`).
  - Continuous `1.0×` natural pacing; never chop speech with aggressive silence removal.
- **Background Music (BGM):**
  - Duck `-22 dB` to `-24 dB` under active voiceover; lift smoothly (`250 ms` release) during pauses or hook intro.
- **Transition & UI SFX:**
  - Subtle whoosh / pop / click SFX at `-18 dB` to `-14 dB`, frame-locked to visual cuts and UI clicks.
  - Never clip final master mix (`<= -1.0 dBTP`).

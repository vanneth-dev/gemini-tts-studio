# 2D Story Video Mode (Fun Dev Skits & Real-Life Stories)

End-to-end guide for generating **fun, expressive 2D animated story reels** (`1080×1920`, `30 fps`) in Khmer — great for relatable developer comedy, everyday Cambodian real-life stories, and story-driven tutorials. Uses the same locked voiceover, `timings.json`, live Khmer karaoke CC, and 12-SFX mixer as the rest of `khmer-reel-video-studio`.

---

## 1. Smart 2D Style Selector (Auto-Pick by Topic)

Analyze the topic first and automatically pick **one** 2D visual style:

| Story Type | Best 2D Style | Palette & Vibe | Best BGM & SFX |
| --- | --- | --- | --- |
| **Fun Dev / IT Comedy Skit** (bugs, Friday deploy, deadlines, AI jokes, client requests) | **Clean 2D Flat Comic Cartoon** — crisp dark outlines, expressive faces, cozy desk/monitor props | Dark navy `#0D1520` / `#151F2E` or warm studio room + sky `#38BDF8`, mint `#34D399`, amber `#FBBF24` | `Playful Comedy Pluck` + `click`, `glitch`, `boing`, `thud`, `pop` |
| **Real-Life Relatable Story** (coffee shop, freelance client, commute, family, money, student life) | **Warm 2D Slice-of-Life Editorial** — soft pastel daylight, cozy Cambodian settings, natural poses | Warm cream `#FAF7F2`, soft teal `#1F6E6C`, terracotta `#D97757`, soft dusk/morning light | `Khmer Modern Acoustic` or `Lo-Fi Tech Chill` + `pop`, `whoosh`, `chime`, `ding` |
| **Story + Concept Lesson** (character gets confused, then learns the concept visually) | **2D Hybrid Story + Explainer Overlays** — expressive character scenes + clean whiteboard/terminal cards | Match topic (Dark Tech for coding, Light Neutral for general life/business) | `Lo-Fi Tech Chill` + `ding`, `whoosh`, `click`, `chime` |

---

## 2. Character & World Consistency Lock

Keep the same character looking identical from Scene 1 to the final scene:

1. **Create `assets/character.md` first** (short 5-line spec):
   - Name/role (e.g. `Junior Dev Bro`, `Cafe Freelancer`)
   - Exact hair, glasses/accessories, skin tone, and outfit colors (hex)
   - Art style line (e.g. `clean 2D flat vector cartoon, smooth cel shading, bold expressive eyes, crisp dark-charcoal outlines`)
   - Recurring setting (e.g. `small Phnom Penh desk with dual monitor, iced coffee, plant`)
2. **Anchor on Scene 1:** Generate `assets/images/scene_01.png` first and inspect it (`read_file`) to confirm clean anatomy (5 natural fingers if visible, symmetric eyes, clean proportions) and zero stray text.
3. **Lock Reference for All Following Scenes:** Pass `scene_01.png` as the visual reference into `image-generator` for `scene_02.png .. scene_NN.png`, changing **only** the pose, facial expression, camera angle, and prop action.
4. **Zero-Text Rule Inside AI Art:** Prompt every frame with **`NO text, NO letters, NO numbers, NO speech bubble words, NO watermarks`**. Draw all Khmer captions, speech bubbles, code lines, error badges, and stamps in Cocoa / FFmpeg / Remotion using `Kantumruy Pro` / `Noto Sans Khmer` so every Khmer subscript (`ជើងអក្សរ`) stays razor-sharp.

### Reusable 2D Keyframe Prompt Template
```text
Vertical 9:16 2D [flat modern comic cartoon / warm slice-of-life editorial illustration],
featuring [EXACT CHARACTER FROM character.md] [ACTION & BIG CLEAR FACIAL EXPRESSION],
in [SETTING WITH 1-2 SIMPLE PROPS], [LIGHTING & PALETTE], clean composition with extra
breathing room at the bottom 25% for captions, crisp readable shapes, NO text, NO letters,
NO numbers, NO logos, NO watermarks.
```

---

## 3. Story Structure (35–60s High-Retention Arc)

Keep every story tight, funny, and easy to follow in Khmer spoken style (`ភាសានិយាយ`):

1. **0–3s Cold-Open Hook:** Immediate funny/relatable pain point + big facial expression (`"កុំ Deploy ថ្ងៃសុក្រ..."` / `"ពេលអតិថិជនថាកែតិចៗ..."`).
2. **3–12s Setup:** Introduce character & situation in 1–2 crisp visual beats.
3. **12–30s Escalation (2–3 beats):** Each beat raises tension or humor (e.g., `1 bug → 10 errors → production down` or `tiny favor → full redesign`).
4. **30–42s Twist / Punchline:** Unexpected relatable truth or smart fix + punch-in zoom + comedic SFX (`boing` / `boom` / `glitch`).
5. **42–55s Takeaway & Loop/CTA:** 1 short friendly lesson + smiling character + subtle `Save • Comment • Follow`.

---

## 4. Smart 2D Motion Language (Never Static Slides)

Drive every motion directly from `timings.json` (`t = frame / fps` vs `word.startSec`):

| Story Beat | 2D Motion | SFX Cue |
| --- | --- | --- |
| **Calm narrative / setup** | Gentle Ken Burns push-in (`1.0 → 1.07`) or slow lateral pan | Soft `whoosh` on cut |
| **Joke / surprise / punchline** | Snappy comic punch-in (`1.0 → 1.14`, `0.2s` ease-out) | `boing` or `boom` |
| **Bug crash / panic / angry client** | Damped micro camera shake (`3–5px`, `0.25s`) + red vignette pulse | `glitch` or `thud` |
| **Aha moment / fix works** | Clean zoom-out settle + soft glow + checkmark/sparkle badge | `chime` or `ding` |
| **Code / chat / notification pop** | Crisp card pop-in (`scale 0.92 → 1.03 → 1.0`) in upper 62% safe zone | `click` or `pop` |

- **Pacing rule:** Aim for a **visual beat or expression change every 3–5 seconds** so the 2D story feels alive without chaotic jitter.
- **Cut rhythm:** Keep `~85%` clean straight cuts synced to speech pauses/trigger words; reserve quick slides or zooms for time jumps or punchlines.
- **Safe zones:** Keep faces and prop action in the upper 62% (`top 14%` and `right 12%` clear, `bottom 24%` reserved for live word-by-word Khmer CC).

---

## 5. Render Engine Routing

| Case | Engine |
| --- | --- |
| **Default (fastest, zero extra deps)** | **2D Character-Locked Keyframes + Cocoa Motion** (`scripts/render_pixar.m` works identically on 2D art frames — smooth Ken Burns, punch-ins, shakes, overlays, locked audio & live Khmer CC). |
| **Rich UI / speech bubbles / animated code overlays** | **Remotion 2D** — layer generated 2D character frames with animated SVG speech bubbles, terminal windows, and spring props driven by `useCurrentFrame()`. |
| **User explicitly requests full-motion AI video clips** | Route to [veo-3d-scene-to-scene.md](veo-3d-scene-to-scene.md) with a 2D animation style prompt. |

### Pre-Delivery 2D Story QA
- Inspect peak frames (`read_file`) for every scene (`1..N`) and `output/thumbnail.png`.
- Confirm consistent character outfit/hair/face across all scenes and zero extra fingers or stray AI text.
- Confirm Khmer captions stay crisp inside the bottom safe zone, synced 100% by `scripts/verify_sync.py`.

# Prompt Engineering, Storyboard & Technical Templates

> Reusable, production-ready templates for **short-form (`15–90s`)** and **long-form (`3–70m+`)** video across **`9:16`**, **`16:9`**, and **`1:1`** formats. Always pair with [creative-style-guide.md](creative-style-guide.md), [khmer-cultural-guidelines.md](khmer-cultural-guidelines.md), and [video-models-reference.md](video-models-reference.md).

---

## 1. Master Character Consistency Bible (Lock Once, Repeat Verbatim)

Use this block at the top of every keyframe and video prompt so characters never drift across shots.

```text
[CHARACTER BIBLE — LOCK VERBATIM]
- Name / Role: <e.g., "Dara — Cambodian Senior Software Developer">
- Visual Style: <e.g., "Stylized Pixar 3D animated film still" | "Photorealistic 35mm live-action" | "2D bold vector">
- Ethnicity & Face: Authentic Cambodian/Khmer young man, warm medium-brown skin, expressive dark brown eyes, clean short messy black hair, friendly natural smile, thin matte-black rectangular glasses.
- Wardrobe (Locked): Bright burnt-orange cotton hoodie (#F97316) with cream drawstrings, dark navy slim jeans, chunky white-and-red sneakers, silver watch on left wrist.
- Signature Prop: Clear plastic cup of Cambodian iced milk coffee (កាហ្វេទឹកដោះគោទឹកកក) with straw on desk.
- World & Lighting Lock: Modern Phnom Penh developer room at dusk, warm sunset key light from left slatted wooden window (#F59E0B), cool cyan rim light from right dual monitors (#38BDF8), walnut desk, clean uncluttered background.
```

### Multi-Angle Turnaround Sheet Prompt (For FLUX.2 `[pro]` / Nano Banana Pro / Kling 4.0 / Seedance 2.6)
```text
Character turnaround reference sheet of [PASTE CHARACTER BIBLE], clean neutral light-gray studio background, 4 consistent views side-by-side: front full-body, 3/4 view, side profile, and close-up facial expression set (neutral, laughing, shocked, focused). Identical proportions, exact wardrobe stitching, consistent lighting, ultra-crisp details, zero text, no labels, no watermarks.
```

---

## 2. Universal Scene-by-Scene Storyboard Template

Use this structure before generating any images or video clips:

```markdown
## Video Spec
- **Title:** <Khmer / English title>
- **Style:** <1 of 9 Creative Styles from creative-style-guide.md>
- **Format:** <9:16 (1080×1920) | 16:9 (1920×1080) | 1:1 (1080×1080)> · <24 | 30 | 60> fps
- **Target Length:** <e.g., 55s Reel | 6m YouTube Explainer>
- **Voiceover:** Gemini 3.8 Flash TTS (`Charon`, `km-KH`, Phnom Penh non-tonal, 1.0× single take — or 2-speaker `Charon` + `Puck`/`Kore` for dialogue skits)
- **Primary Visual Stack:** <e.g., FLUX.2 [pro] keyframes → MiniMax H3 2K I2V → Local Cocoa/HyperFrames Khmer captions>
- **Budget Tier:** <Tier 0 Local | Tier 1 Budget Cloud | Tier 2 Pro Studio | Tier 3 Flagship 4K>
- **Global Negative Prompt:** <Universal Cleanliness + Silent Suffix + Khmer Cultural Anti-Mixing if applicable>

| Scene | Time (`s`) | Spoken TTS Khmer (`assets/script.txt`) | Clean Display CC (`captions.srt`) | Visual Action & Composition | Camera & Motion | Model / Engine | Transition & SFX |
| :---: | :---: | :--- | :--- | :--- | :--- | :--- | :--- |
| 01 | `0.0–3.5` | `<Normalized spoken Khmer, e.g. A P I, ហាសិបភាគរយ>` | `<Clean display Khmer, e.g. API, 50%>` | `<Subject in upper 62%, focal action>` | `<Slow push-in / whip-pan>` | `<Model>` | `Hard cut` + `pop` |
| 02 | `3.5–10.0` | `<Setup / escalation>` | `<Clean display Khmer>` | `<Exact exit-to-entry pose continuity>` | `<Medium 3/4 orbit>` | `<Model>` | `0.20s smoothleft` + `whoosh` |
```

### 2-Speaker Khmer Dialogue Script Format (For Comedy Skits & Banter)
Use explicit speaker tags for Gemini App / `gemini-3.8-flash-tts` 2-speaker mode (single continuous take, zero Markdown bullets):
```text
Charon: អេ៎ Bro! ថ្ងៃសុក្រម៉ោងប្រាំហើយ តើឯងកំពុងធ្វើអីហ្នឹង?
Puck: កែ Bug តិចតួចទេបង តែមួយបន្ទាត់គត់!
Charon: <short pause> កុំប្រាប់ណាថាឯងចុច Deploy ឡើង Production ហ្មង! <laugh>
```

---

## 3. Model-Specific Video & Image Prompt Templates

### A. Keyframe Image Prompt (Hero Still + Parallel Scene Lock)
**Step 1 — Hero Keyframe (`assets/thumb_bg.jpg`):**
```text
[Aspect Ratio: 9:16 vertical | 16:9 widescreen | 1:1 square]. [Style from creative-style-guide.md].
[CHARACTER BIBLE].
[Scene Action]: <Exact pose, facial expression, and prop interaction for climax/hook moment>.
[Composition]: Subject framed cleanly in upper 62% (for 9:16) or golden-ratio third (for 16:9), darker uncluttered lower third reserved for captions, shallow depth of field, 35mm lens look.
[Lighting & Palette]: <Exact key light, rim light, hex color mood>.
[Constraints]: Zero text, no words, no numbers, no garbled signage, no watermarks. [Khmer Cultural Negative Prompt if Cambodian setting].
```
**Step 2 — Subsequent Scenes (Pass Hero Image as Reference on FLUX.2 `[pro]` / Nano Banana 2):**
```text
Keep the exact same character identity, face, hair, glasses, outfit, and room lighting from the reference image. Change ONLY the pose, facial expression, camera angle, and prop state: <new beat description>. Frame subject inside upper 62% (9:16) / safe title zone (16:9). Zero text, no watermarks.
```

### B. Text-to-Video (T2V) & Image-to-Video (I2V) Prompt (Veo 3.1 / MiniMax H3 / Kling 4.0 / Seedance 2.6 / Wan 3.0)
```text
[Format]: <Vertical 9:16 | Widescreen 16:9 | Square 1:1>, <4|5|6|8|10|15> seconds, <24|30> fps, <Style>.
[Subject & Continuity]: <CHARACTER BIBLE verbatim — or "Animate the exact character and environment from the input reference image without changing face, clothing, or lighting">.
[Camera]: <Shot size + lens feel + single motivated camera movement, e.g., "35mm medium close-up, slow steady dolly push-in">.
[Opening Pose]: Start from <exact pose matching previous shot's exit frame>.
[Action & Gesture]: <1–2 clear, physically grounded actions or gestures inside upper 62% frame; natural breathing, eye blinks, subtle anticipation and settle>.
[Ending Pose]: End cleanly on <held pose ready for next cut>.
[Audio & Cleanliness Directive]: Silent video only. No spoken dialogue, no lip movement, no music, no sound effects, no on-screen text, no captions, no watermark.
```
*(Tip: Only omit `"Silent video only"` when intentionally using native Veo 3.1 / MiniMax H3 ambient foley or English dialogue; for Khmer videos, ALWAYS lock narration in Gemini `Charon` TTS and strip AI clip audio via `ffmpeg -an`.)*

### C. Multi-Reference Character Lock Prompt (R2V — Kling 4.0 / MiniMax H3 / Seedance 2.6 / Wan 3.0)
```text
Use @Image1 (character front/3-4 reference) for exact facial identity and outfit, @Image2 (Phnom Penh café interior reference) for background architecture and warm dusk lighting, and @Image3 (prop reference: KHQR standee & iced milk coffee).
[Shot]: <Duration>s <aspect ratio>. @Image1 sits at the wooden table in @Image2, picks up the iced coffee from @Image3, glances at their laptop in comic shock, and raises one hand to their forehead. Smooth 35mm gimbal push-in from medium wide to medium close-up. Maintain exact face, glasses, and orange hoodie throughout. No on-screen text, no watermarks.
```

### D. Video-to-Video (V2V) Modification Prompt (Runway Aleph 2.0 / Luma Ray 3.2 Modify Video V2 / Pika `Pikaswaps`)
```text
Preserve the exact subject's face, body motion, camera path, and timing from the input video.
Modify ONLY: <e.g., "Replace the plain white office wall with a warm dusk Phnom Penh glass office overlooking Mekong sunset; add soft warm amber rim lighting from the left window and a subtle shallow depth-of-field blur">.
Keep hands, clothing folds, and foreground desk unchanged. No flicker, no extra limbs, no text.
```

### E. Talking Character / Lip-Sync Prompt (Hedra Character-3 / OmniHuman v2 / Kling Avatar v2 / Sync.so)
```text
Input Image/Video: <Locked hero portrait framed chest-up in upper 62%>.
Input Audio: <Locked 48 kHz dry Khmer voiceover clip `assets/audio/voice.wav`>.
Motion Prompt: Natural warm Phnom Penh older-brother speaking delivery; subtle head nods on emphasis, natural eye blinks every 3–4 seconds, gentle shoulder breathing, relaxed friendly eyebrows, slight smile at sentence endings. Keep head steady within safe framing; no exaggerated jaw distortion or sudden camera jumps.
```
*(Note: On MiniMax H3 Max Lip Sync, disable auto-transcription when driving with Khmer audio to prevent hallucinated mouth shapes.)*

### F. Hybrid Tech Explainer Prompt (4–6s AI Hook + Deterministic 2D Code/Diagram Middle)
```text
[AI Hook Clip — 5s, Veo 3.1 Lite or Gemini Omni]: Vertical 9:16, 5s stylized 3D Pixar-inspired scene of a Cambodian developer in an orange hoodie frantically juggling glowing blue floating server cubes that suddenly overheat and burst into harmless golden sparks. Crisp dusk office lighting, subject in upper 62%. Silent, no text, no watermark.
[Handoff Cut at 5.0s]: 0.20s wipe-up transition + `whoosh` SFX into deterministic 1080×1920 HyperFrames / Cocoa dark-mode (`#0F1115`) diagram comparing synchronous polling vs. webhooks with `JetBrains Mono` code and `Kantumruy Pro` live karaoke captions.
```

---

## 4. Cinematic Camera & Motion Language Cheat Sheet

| Technique | Prompt Phrase | Emotional / Storytelling Effect |
| :--- | :--- | :--- |
| **Slow Push-In** | `slow steady dolly push-in on 35mm lens` | Builds focus, intimacy, or rising tension |
| **Pull-Back Reveal** | `smooth crane pull-back revealing full Phnom Penh skyline` | Epic payoff, context reveal, calm resolution |
| **Front Orbit** | `gentle 30-degree horizontal gimbal orbit around subject` | Weighing options, 3D depth showcase, hero moment |
| **Whip-Pan Cut** | `fast energetic whip-pan right into next scene` | High-retention comedy / viral Shorts transition |
| **Rack Focus** | `shallow DOF rack focus from foreground iced coffee to smiling developer` | Cinematic polish, guiding viewer attention |
| **Handheld Intimacy** | `subtle organic handheld micro-motion, eye-level 50mm` | Documentary realism, everyday Cambodian life |
| **Macro Detail** | `macro close-up gliding across mechanical keyboard keys` | High-craft B-roll for tech & product videos |

---

## 5. Master Negative Prompt Library

Combine the blocks that apply to your shot:

- **Universal Cleanliness (Always Append for Khmer Post-Compositing):**
  `no text, no subtitles, no captions, no watermarks, no logos, no split-screen borders, no blurry smeared letters, no extra fingers, no deformed hands, no flickering background, no melting faces.`
- **Silent Video Suffix (For Locked Khmer Voiceover Pipeline):**
  `Silent video only. No spoken dialogue, no lip movement, no background music, no sound effects.`
- **Photorealistic Anti-AI-Slop:**
  `no waxy plastic skin, no oversaturated HDR neon glow, no uncanny glassy eyes, no morphing teeth, no floating detached objects.`
- **Khmer Cultural Anti-Mixing (Cambodian Settings):**
  `no Thai script, no Lao script, no Vietnamese conical hat (non la), no Vietnamese ao dai, no Bangkok blue three-wheel tuk-tuk, no pink Thai taxi, no generic jungle clichés.`

---

## 6. Aspect Ratio, Resolution, Frame Rate & Transition Matrix

| Format | Aspect Ratio | Resolution | Frame Rate | Safe Zones (Keep Faces, Cards & Captions Inside) | Recommended Transitions |
| :--- | :---: | :---: | :---: | :--- | :--- |
| **Reels / TikTok / Shorts** | **`9:16`** | `1080 × 1920` (4K: `2160 × 3840`) | `30 fps` (cinema: `24 fps`) | Top `220–250 px`, Bottom `360–400 px`, Left `72 px`, Right `150–170 px` (`x: 72..930`, `y: 220..1560`) | Hard cut (`0 ms`), `180–220 ms` `smoothleft`/`wipeup` + `whoosh` |
| **YouTube / Courses / Cinema** | **`16:9`** | `1920 × 1080` (4K: `3840 × 2160`) | `30 fps` (tutorials) / `24 fps` (cinema) / `60 fps` (UI/gaming) | `90%` title-safe box (`80–100 px` margin all sides; keep bottom-right `120 px` clear of player controls) | Hard cut (`0 ms`), `250–350 ms` `dissolve`/`fade` on breath pauses |
| **Square Feed / Telegram / LinkedIn** | **`1:1`** | `1080 × 1080` | `30 fps` | `80 px` margin all sides; captions at `y: 820–960 px` | Hard cut (`0 ms`), `200 ms` slide/fade |

- **Master Codec Standard:** H.264 (`libx264`), `-pix_fmt yuv420p`, `-crf 16–18`, `-movflags +faststart`, Stereo AAC `48 kHz` `192 kbps`, `-16 LUFS` voice / `<= -1.0 dBTP` master peak.

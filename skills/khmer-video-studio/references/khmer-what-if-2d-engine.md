# Khmer What-If 2D-in-3D Story Engine (5-Stage Production Spec)

Use [Guided Mode](../SKILL.md) for stages 1–2. Accept numbers, Khmer or English. Produce manual prompts without spending credits unless media generation is requested.

---

## Permanent Khmer-Unique Visual Style (Lock Across Every Story & Every Clip)

Change the story, cast, clothes, locations, and palette between videos — **never change the rendering method**. Once a video's cast and setting are established, preserve them identically across every clip of that video.

### 1. Characters Are Strictly Flat 2D (Khmer-Unique Cel Style)
- Flat hand-drawn 2D animation cels composited into a dimensional 3D environment.
- **Khmer-unique signature (never copy plain white stick-circles):** Warm ivory/cream rounded 2D faces with crisp, consistent dark-charcoal outlines; expressive flat graphic black oval eyes, separate floating graphic eyebrows, and simple drawn mouths.
- Flat solid-color modern Cambodian / developer hair and clothes (hoodie, polo, krama scarf, lanyard, iced-coffee cup, backpack) with small narrow torsos, slim 2D line limbs, simple flat rounded hands, and minimal feet.
- **Strict exclusions on characters:** NO visible thickness, sculpted cheeks, spherical skulls, cylindrical limbs, volumetric clothing, fabric folds, skin texture, gradients, highlights, or ambient shading.
- Characters may cast soft contact shadows onto the 3D ground, but their faces and clothes remain 100% flat and unshaded.
- Show turns through **redrawn 2D poses** (never rotate a 3D model or show cardboard edges). Animate through simple joint rotations, small body bounces, deliberate head tilts, and clear swaps of eyebrows, eyes, and mouths.
- **Voice-Synced Mouth When Composited Locally:** Whenever a 2D-in-3D character speaks on screen during local rendering/compositing, drive mouth open/close strictly from `scripts/lipsync_curve.py` (`assets/audio/voice.wav` → `lipsync.json` `openness` & `wideness`) so the mouth matches Khmer vowel cadence and stays closed during pauses/silence (never fast-flapping). Keep raw AI-generated clips silent with closed/expressive mouths unless locally lip-synced.

### 2. Environments & Props Are Stylized 3D
- Fully dimensional scenery with clear perspective, material textures, gentle ambient shading, directional light, and ground contact shadows.
- Rich, readable colors and simple modeled architecture/objects (Phnom Penh cafes, street markets, dev desks, offices, parks, rooftops, or surreal what-if worlds — vary locations per story, never repeat one default room).
- Smooth camera tracks, dollies, gentle push-ins, high-angle inserts, and reaction close-ups; clean cuts for actions/reveals and rare short dissolves only when narratively useful.
- Keep flat 2D characters visually unmistakable against shaded 3D objects.

### 3. Silent & Text-Free Clip Lock
- Every generated 10s clip is **100% silent**: NO dialogue, lip-sync, narration, music, sound effects, captions, speech bubbles, logos, watermarks, or written labels. Characters communicate strictly through gestures, posture, eyebrows, eyes, and mouths.
- **Repeat an explicit, concrete version of this entire visual spec inside EVERY single clip prompt.** Never write *"same style as before."* Never drift into 3D characters, anime faces, photoreal people, whiteboard animation, or flat vector backgrounds.

---

## Stage 1 — Topic Type
Use the shared first question. A named What-If type already answers it.

## Stage 2 — One grouped choice
Use the shared idea and duration card. Vary the rules, settings and physical consequences across ten hooks. Preserve a supplied plot and ending. Produce prompts only for the selected idea.
Use 9:16 unless specified. Carry the chosen ratio through the thumbnail. Compute N = seconds / 10. For invalid lengths offer the nearest valid choices within bounds and wait for correction.

---

## Stage 3 — Continuity Guide & All 10-Second Clip Prompts

Once the idea is chosen, produce the full Stage 3 package immediately (no extra approval question):

1. **Header & Compact Continuity Guide:**
   - Brief Khmer story summary, duration, aspect ratio, clip count.
   - **Cast:** Main character + essential supporting cast (exact hair silhouette, flat solid outfit colors, distinguishing accessory, slim 2D proportions — never randomize between clips of the same story).
   - **Setting & Props:** Starting location, color palette, light direction, spatial layout, key 3D props.
   - **Story Rule:** Exact cause-and-effect rule; what changes and stays changed.
2. **End-Frame Continuity Note (state once before Clip 1):**
   - Explain: *Generate Clip 1 → capture its clean final frame screenshot → attach that screenshot as Clip 2's starting image → repeat for every next clip.*
   - If the user uploads an actual generated end frame that differs from the plan, inspect it (`read_file`) and adapt the next prompt to what is actually visible. If a reference drifts into 3D characters, flag it and recommend fixing that clip before propagating.
3. **Separately Copyable Prompt for EACH 10-Second Clip (`Clip 1 of N .. Clip N of N`):**
   - Show overall timeline (`00:00–00:10`, `00:10–00:20`, ...) **outside** the prompt; use local `0–10s` beats **inside** the prompt.
   - For long videos (>6 clips), deliver **up to 6 complete clips per batch** and stop with: **`Type CONTINUE for Clips X–Y.`** Never summarize, omit, or write *"repeat this."*
   - **Every clip prompt MUST include:**
     1. Exact `10-second` duration and aspect ratio (`9:16`).
     2. **Clip 2..N opening line:** `"Use the attached final-frame screenshot from the previous clip as the starting image. Match its exact composition, character positions, outfits, lighting, and prop states, then continue the existing action before making the next cut."`
     3. Explicit verbatim **Flat 2D Khmer Cel Characters + Stylized 3D Environment** spec and visual exclusions.
     4. Complete description of every visible character, current 3D setting, lighting, and current prop states (missing/broken items stay missing/broken).
     5. `2–4` timed visual beats totaling exactly `10s` (action, expression, framing, camera move/cut).
     6. **Precise `FINAL FRAME`** held cleanly for `0.5s` (no dissolve, flash, or motion blur) that matches Clip N+1's opening 100%.
     7. Exact closing lock: **`Silent output. No speech, lip-sync, narration, music, sound effects, captions, logos, or text.`**

### Continuity example — morning rain at a Phnom Penh coffee cart
Keep one local detail active in the story. Use the exact style and silent locks above in both prompts.
- Clip 1, 0–3s: teal-shirted flat cel vendor looks right under a striped awning. 3–7s: she slides a dimensional iced coffee toward the counter edge. 7–9.5s: the cup stops but its reflection keeps moving across a puddle. Hold through 10s.
- FINAL FRAME → next START: eye-level medium shot, vendor left third looking down-right, right fingers open, cup at two-thirds width, straw leaning right, reflection at far right, rain backlit from left. Copy these values into both prompts.
- Clip 2, 0–2s: resume from that exact frame. Only the reflection slips out of view. 2–6s: her eyes lead a lean over the counter, the awning hides the top of her hair. 6–9.5s: track right to reveal the reflection beneath a passing tuk-tuk. Hold. Keep the real cup planted and its shadow attached.
- Compare successive frames for flipped handedness, camera-axis jumps, duplicated props and incorrect occlusion. Correct the first mismatch before continuing.

---

## Stage 4 — Khmer Native Phnom Penh Narrator Script

Immediately after ALL clip prompts finish (do not ask), provide the matching **Khmer spoken narrator script (`ភាសានិយាយ`)**:

1. **Mandatory Voice Direction (100% Native Phnom Penh Khmer Accent):**
   - Lock **`gemini-3.8-flash-tts`**, default **`Charon`** (proven Phnom Penh older-brother voice) or **`Piseth`** / user choice, `1.0x`, dry audio — strictly non-tonal Phnom Penh Cambodian Khmer cadence (follow [khmer-voice-and-script.md](khmer-voice-and-script.md)).
   - Narrator tells the story; characters never speak.
2. **Clip-by-Clip Alignment Table:** One row per 10-second clip (`00:00–00:10`, ...) aligning ~20–25 spoken Khmer words with each visible beat (allowing fewer words for dramatic pauses; never pad).
3. **Clean Copyable Khmer Script:** Full narration in natural Phnom Penh `ភាសានិយាយ` with **no timestamps, headings, clip numbers, or bracketed directions** inside the copyable block. Note that runtime is an estimate until recorded (`assets/audio/voice.wav`) and should be measured/trimmed gently if needed without cutting sentences.
4. End Stage 4 with: **`វាយ NEXT ដើម្បីទទួលបាន Thumbnail Prompt, ចំណងជើង ៥ និង Description សម្រាប់បង្ហោះ! (Type NEXT for your upload package.)`** Stop and wait.

---

## Stage 5 — Upload Package

When the user types `NEXT`, deliver:

- **A. THUMBNAIL PROMPT:** One detailed copyable image prompt in the exact same **Khmer 2D Cel-in-3D** style (same cast, outfits, strong readable expression, recognizable 3D key object, `9:16` default, **text-free**), plus a suggested **2–4 word Khmer hook text** to overlay separately in `Kantumruy Pro` for crisp Khmer typography.
- **B. 5 KHMER TITLE IDEAS:** Five curiosity-driven Khmer titles (mark 1 **Recommended**; zero clickbait lies or unrelated keywords).
- **C. COPY-READY KHMER DESCRIPTION:**
  - Strong premise hook without spoiling the ending.
  - Natural Khmer question inviting viewers to comment on the dilemma.
  - Brief Follow/Subscribe line respecting the selected signature or omission.
  - Short disclosure: `"វីដេអូគំនូរជីវចលប្រឌិតបង្កើតដោយជំនួយ AI សម្រាប់ការកម្សាន្ត។"`
  - 3 relevant Khmer/tech hashtags.

Then ask:
> **បងចង់បង្កើតវីដេអូ 2D What-If ថ្មីមួយទៀតអត់?**
> 1. `Yes` — ចាប់ផ្ដើមរឿងថ្មី (រក្សា Style 2D-in-3D ដដែល តែប្ដូរតួអង្គ និងសាច់រឿងថ្មី)
> 2. `No` — បញ្ចប់ត្រឹមនេះ

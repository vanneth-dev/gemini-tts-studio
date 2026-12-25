# Signature Creative Identity & 9 Production Styles

> **Creator Identity:** **Vanneth Tak (`@vannethtak · Full-Stack Developer`)** — Cambodian software engineer, educator, and digital creator based in Phnom Penh.
> **Core Promise:** Every video must look and feel like a **recognizable Cambodian creator studio**, never a generic AI template.

---

## 1. Signature Creative DNA (Applies Across All 9 Styles)

- **Persona & Voice:** Friendly older-brother (`បង` / `គ្នាយើង`) mentor and storyteller — warm, clever, practical, self-aware, and approachable. Never stiff, never preachy, never generic "AI narrator."
- **Narrative Signature:** **3-Second Relatable Hook → Visual Escalation / "Aha!" Contrast → Clean Payoff / Twist.** Whether teaching Go/C++/APIs or telling a Phnom Penh comedy story, show the human moment first, explain simply, and land a memorable punchline.
- **Visual Signature:**
  - **Clean Minimal Craft:** Intentional negative space, crisp hierarchy, subtle shadows, tight `2–4 px` UI card radii (`8–12 px` max on hero cards), zero cluttered stock-template overlays.
  - **Khmer-First Typography:** `Kantumruy Pro` (Bold `700` headings/captions, Medium `500` body) paired with `Inter` (Latin) and `JetBrains Mono` (code). Active karaoke highlight in warm gold `#FACC15` or emerald `#22C55E` over a clean dark glass pill `rgba(15, 17, 21, 0.72)`.
  - **Cambodian Grounding:** Authentic Phnom Penh light, architecture, café culture, daily life, and developer desk details (see [khmer-cultural-guidelines.md](khmer-cultural-guidelines.md)).
  - **Signature Sign-Off:** Subtle `@vannethtak · Full-Stack Developer` footer safely inside the platform safe zone.

---

## 2. The 9 Signature Creative Styles

### Style 1 — Khmer Comedy Animation
- **Visual Identity:** Expressive, snappy 2D bold-vector / Chibi / Story Stick-Cartoon comedy with exaggerated reactions, crisp outlines, and readable silhouettes on small phone screens.
- **Color Palette:** Warm Cream `#F7F7F5` or Slate Night `#0F1115` canvas; Sunset Orange `#F97316` (lead hoodie); Electric Blue `#3B82F6` (tech/accent); Gold `#FACC15` (punchline/highlight); Crimson `#EF4444` (bug/chaos alarm).
- **Character Design:** Recurring Cambodian dev cast — expressive oversized eyes, messy dark hair, casual Phnom Penh streetwear (orange hoodie or polo + jeans, glasses for senior dev, iced coffee cup prop). Clear silhouette readable at 25% scale.
- **Camera Language:** Snappy whip-pans (`0.20s`), sudden 1.15× punch-in on deadpan reactions, rule-of-thirds two-shots for Junior vs. Senior banter.
- **Animation Techniques:** Pose-to-pose snap holds (`cubic-bezier(0.34, 1.56, 0.64, 1)`), Khmer vowel-driven lip-sync (`lipsync_curve.py`), sweat drops, comic freeze-frames, subtle camera shake on disaster beats.
- **Lighting:** Clean flat cel-shading with crisp rim highlight; sudden red/amber screen-glow shifts for comic panic.
- **Scene Composition:** Subject framed in upper 62% (`9:16`) or golden-ratio left/right (`16:9`); clean uncluttered background props (Phnom Penh office desk, iced coffee, glowing monitor).
- **Sound Design:** `Charon` (or 2-speaker `Charon` + `Puck`) with subtle chuckle (`សើចតិចៗ`), `Playful Comedy Pluck` BGM (`-24 dB`), `boing`, `pop`, `glitch`, `thud`, `whoosh` SFX from `mix.go`.
- **Storytelling Approach:** Relatable Cambodian dev/life pain → absurd escalation → deadpan twist in the final 3 seconds.
- **Recommended AI Models:** **Primary (Zero-API):** Local `render_stickman.py` / `2d-story-video.md` / `cartoon-3d-world.md`. **Cloud Upgrade:** FLUX.2 `[pro]` keyframes + **Pika 2.5** (`Pikaffects`/`Pikaswaps`) or **MiniMax H3** (768p) + **Kling LipSync**.

---

### Style 2 — Cinematic Khmer Storytelling
- **Visual Identity:** Poetic, atmospheric Cambodian short-film aesthetic — rich golden-hour light, tactile textures, authentic Phnom Penh / provincial settings, emotionally resonant pacing.
- **Color Palette:** Golden Hour Amber `#D97706`, Mekong Dusk Teal `#0F4C5C`, Warm Wood Brown `#5C3A21`, Soft Cream `#FAF3E0`, Deep Shadow `#111827`.
- **Character Design:** Authentic Cambodian everyday characters (Khmer facial features, natural hair, realistic Cambodian attire — `ក្រមា`, modern Phnom Penh casuals, or traditional `សំពត់ហូល`/`អាវប៉ាក់` when culturally appropriate). Zero generic PAN-Asian blending.
- **Camera Language:** Slow motivated dolly push-ins, 35mm/50mm shallow depth-of-field, gentle handheld intimacy, wide establishing shots of Phnom Penh rooftops, Mekong riverfront, or rural stilted houses (`ផ្ទះឈើខ្មែរ`).
- **Animation Techniques:** Smooth continuous 24fps filmic motion, subtle wind/dust/lantern drift, `0.30–0.35s` cross-dissolves on natural breath pauses.
- **Lighting:** Motivated golden-hour sunlight through wooden shutters, warm tungsten street-stall glow, soft tropical rain reflections on asphalt.
- **Scene Composition:** Classical 3-layer depth (foreground bokeh → subject → atmospheric Cambodian backdrop); clean lower third for minimal `Kantumruy Pro` captions.
- **Sound Design:** `Charon` (warm calm storytelling, no chuckle) or `Kore` / `Orus`; `Khmer Modern Acoustic / Fusion` or `Cinematic Documentary` BGM (Lyria 3 / Stable Audio 3); subtle ambient rain, tuk-tuk hum, birds, or river breeze (`-32 dB`).
- **Storytelling Approach:** Quiet visual opening → human struggle or cultural memory → heartfelt realization → lingering final frame.
- **Recommended AI Models:** **Primary:** **Veo 3.1 Fast/Standard** or **MiniMax H3 (2K)** with FLUX.2 `[pro]` character anchors. **Flagship:** **Kling 4.0 (4K HDR)** or **Seedance 2.6**. **Budget:** **Wan 2.7** (1080p) or **Veo 3.1 Lite**.

---

### Style 3 — 3D Animated Characters
- **Visual Identity:** High-craft Pixar / stylized 3D studio look — soft subsurface skin shading, tactile fabric textures (knitted hoodie, glossy eyes, wooden desk grain), warm cinematic depth.
- **Color Palette:** Dusk Office Indigo `#1E293B`, Warm Desk Lamp `#F59E0B`, Signature Orange Hoodie `#FF6B2B`, Cyan Rim `#38BDF8`, Crisp White `#F8FAFC`.
- **Character Design:** Character-locked 3D lead (`assets/thumb_bg.jpg` hero keyframe or `Chibi.swift` / `CartoonLead.swift`): expressive oversized eyes, warm skin tone, consistent hairstyle and wardrobe across every single shot.
- **Camera Language:** 3/4 establishing push-in, gentle front orbit during dilemmas, tight emotional close-up on eyes, pull-back resolution shot (7-beat arc in `veo-3d-scene-to-scene.md`).
- **Animation Techniques:** 1–2 clear upper-body gestures per shot (point, shrug, recoil, lean-in, thumbs-up), anticipation & settle, breathing micro-motion; lip-sync via Hedra Character-3 / Kling Avatar v2 or silent acting + narration.
- **Lighting:** Classic 3-point studio lighting — warm left key light (sunset window/desk lamp), cool cyan right rim light, soft fill so faces never muddy.
- **Scene Composition:** Upper 62% focal framing (`9:16`), face-safe particle exclusion zone, darker clean lower scrim for high-contrast Khmer karaoke captions.
- **Sound Design:** `Charon` (warm older-brother), `Playful Comedy Pluck` or `Lo-Fi Tech Chill` BGM, crisp tactile SFX (`pop`, `whoosh`, `ding`, `chime`).
- **Storytelling Approach:** Character-driven mini-movie where a relatable problem becomes a visual 3D metaphor (e.g., server crashing as an overflowing coffee machine).
- **Recommended AI Models:** **Primary (Zero-API):** Nano Banana Pro / FLUX.2 `[pro]` locked keyframes + local `render_pixar.m` (Cocoa) or `blender-3d-production.md`. **Full-Motion Cloud:** **Veo 3.1** (R2V / First-Last frame) or **Kling 4.0** (15-ref Omni) + **Hedra Character-3** for talking close-ups.

---

### Style 4 — Realistic AI Cinematic Videos
- **Visual Identity:** Photorealistic live-action commercial / mini-documentary look — natural skin pores, real lens physics, subtle film grain, authentic color grading (zero plastic "AI sheen").
- **Color Palette:** Filmic Teal-Amber grade — Deep Charcoal `#121417`, Warm Skin/Tungsten `#E09F67`, Cool Shadow `#264653`, Clean Off-White `#EAEAEA`.
- **Character Design:** Consistent photorealistic subjects locked via multi-angle reference photos (3–8 angles on FLUX.2 `[pro]` / Seedance 2.6 / Kling 4.0); authentic wardrobe, natural imperfections, realistic posture.
- **Camera Language:** 24mm/35mm/85mm cinema primes, controlled gimbal tracking, rack focus, slow macro push-in, motivated camera movement (never floaty random AI drift).
- **Animation Techniques:** Physically grounded human motion, realistic fabric/hair/water physics, natural micro-expressions, zero over-animated "rubber" limbs.
- **Lighting:** Natural directional window light, practical café/street lamps, soft diffusion, realistic shadows and specular reflections.
- **Scene Composition:** Cinematic 16:9 widescreen (2.39:1 optional letterbox) or editorial 9:16 portrait; balanced headroom, intentional foreground framing.
- **Sound Design:** `Orus` (calm authority) or `Charon` (grounded narrator); realistic foley/room tone (`-32 dB`), `Cinematic Documentary` or `Corporate Clean` BGM; native Veo 3.1 / MiniMax H3 ambience stripped or blended carefully under Khmer voice.
- **Storytelling Approach:** High-trust visual storytelling — hook with a striking real-world scene, build evidence/emotion visually, close with a sharp human takeaway.
- **Recommended AI Models:** **Primary:** **Veo 3.1 Standard/Fast**, **Runway Gen-4.5** (camera craft) + **Aleph 2.0** (V2V relighting), **MiniMax H3 (2K)**. **Flagship:** **Seedance 2.6** / **Kling 4.0 (4K HDR)** / **Luma Ray 3.2** (16-bit EXR). **Lip-Sync:** **Sync.so (`sync-3`)** or **HeyGen Avatar 6**.

---

### Style 5 — Educational Technology Explainers
- **Visual Identity:** Ultra-clean Linear / Fireship / Apple-minimal technical design — razor-sharp code, live architecture diagrams, real UI captures, and zero AI-garbled text.
- **Color Palette:** Dark Mode `#0F1115` bg / `#181B22` card / `#F5F7FA` text (for 9:16 Reels) OR Light Mode `#F7F7F5` bg / `#FFFFFF` card / `#14171F` text (for 16:9 YouTube courses like Basic C++ & Go); Primary `#3B82F6`; Success `#22C55E`; Highlight `#FACC15`; Error `#EF4444`.
- **Character Design:** Optional small corner presenter (approved avatar or clean Chibi icon) + crisp Devicon/Simple Icons tech logos; code & diagrams are the true hero.
- **Camera Language:** Spotlight zoom onto active code lines, smooth horizontal diagram pans (`180–260 ms` slide/fade), clean split-screen Before/After or Old vs. New comparisons.
- **Animation Techniques:** Mandatory **"Say A → Animate A"** voice-to-object focus (`1.03–1.05×` scale + thin `#3B82F6`/`#FACC15` border + sibling dim `0.55–0.65` opacity), animated data packets, live terminal typing, `cubic-bezier(0.22, 1, 0.36, 1)` reveals.
- **Lighting:** Flat, high-contrast digital clarity with subtle `1 px` `rgba(255,255,255,0.08)` card borders (never heavy neon bloom).
- **Scene Composition:** Strict safe zones (`x: 72..930`, `y: 220..1560` for 9:16); 16:9 IDE window + terminal output panel (no burned-in captions on 16:9 courses — export `.srt` + chapters).
- **Sound Design:** `Charon` (clear practical older-brother), `Lo-Fi Tech Chill` (`-24 dB`), tactile `click` SFX on every animated click/keystroke, `ding` on step reveals, `pop`/`whoosh` on transitions.
- **Storytelling Approach:** **Why → How → Trace → Bug** (courses) or **Myth/Pain Hook → Visual Metaphor → 3-Step Fix → Practical Rule** (Reels).
- **Recommended AI Models:** **Primary (100% Deterministic):** Local **Go + FFmpeg + Cocoa** (`RENDER.md`), **HyperFrames** (Chromium HarfBuzz), or **Remotion** + real UI screenshots. **Hybrid Hook:** 4–6s **Veo 3.1 Lite / Gemini Omni** visual metaphor opening spliced before crisp 2D code scenes.

---

### Style 6 — Funny AI Situations & Short-Form Entertainment
- **Visual Identity:** Hyper-imaginative, surreal-yet-grounded comedy skits ("What if...", impossible AI scenarios, Cambodian office/street absurdity) with instant visual punchlines.
- **Color Palette:** High-energy Pop Contrast — Vivid Coral `#FF5A5F`, Electric Cyan `#06B6D4`, Warm Gold `#FACC15`, Rich Dark `#0F172A`, Crisp White `#FFFFFF`.
- **Character Design:** Exaggerated expressive characters (real-looking humans in absurd situations, talking pets/gadgets, or Cambodian dev avatars reacting to rogue AI/robots).
- **Camera Language:** Mockumentary crash-zooms, dramatic slow-mo reveals, POV handheld chaos, sudden cut-to-black punchlines.
- **Animation Techniques:** Fast 1.5–2.5s visual escalations, impossible physics gags, seamless object transformations (`Pikadditions`/`Pikaswaps`), expressive facial reactions.
- **Lighting:** Bright punchy daylight or dramatic over-the-top spotlighting that makes mundane comedy feel epic.
- **Scene Composition:** Instant visual gag readable in Frame 0 (even muted); big clear focal subject in upper 62%.
- **Sound Design:** `Charon` or `Puck` (punchy comedy rhythm + subtle `សើចតិចៗ`), `Playful Comedy Pluck` or `Upbeat Reels Tech Beat`, comic `boing`, `boom`, `glitch`, `record-scratch` beat pauses.
- **Storytelling Approach:** Absurd premise in 0–2s → 3 escalating beats (Rule of Three) → unexpected Cambodian cultural or developer punchline.
- **Recommended AI Models:** **Primary:** **Gemini Omni 1.2 Flash** (fluid acting & physics), **Pika 2.5** (`Pikaffects`/`Pikaswaps`, `$0.03–$0.06`), **Veo 3.1 Fast**. **Talking Objects/Pets:** **Hedra Character-3** or **Kling Avatar v2**.

---

### Style 7 — Cambodian Everyday Life Animation
- **Visual Identity:** Warm, nostalgic, Slice-of-Life 2D/2.5D animated illustration (inspired by modern indie animation & Studio Ghibli warmth, strictly grounded in real Cambodian visual details).
- **Color Palette:** Tropical Morning Gold `#FBBF24`, Mekong Sky `#60A5FA`, Terracotta Roof `#C2410C`, Palm Leaf Green `#15803D`, Warm Cream `#FEF3C7`, Cozy Evening Indigo `#1E3A5F`.
- **Character Design:** Warm, relatable Cambodian characters — students on Honda Dream bikes, street-food aunties (`មីង`), office devs grabbing `$1.25` iced milk coffee (`កាហ្វេទឹកដោះគោទឹកកក`), families sharing meals. Consistent clothing & warm expressions.
- **Camera Language:** Gentle horizontal parallax pans across Phnom Penh streets, cozy over-the-shoulder café framing, slow tilt up toward sunset skies and pagoda silhouettes.
- **Animation Techniques:** Layered 2.5D parallax, gentle cloth/leaf sway, steam rising from `គុយទាវ` bowls, passing PassApp tuk-tuks, subtle blink & breathing cycles.
- **Lighting:** Soft golden morning sunbeams, warm late-afternoon Phnom Penh glow, cozy yellow street-stall bulbs at dusk.
- **Scene Composition:** Rich lived-in Cambodian environmental details without crowding the center subject; clean safe zone for `Kantumruy Pro` captions.
- **Sound Design:** `Charon` or `Kore` (warm conversational), `Khmer Modern Acoustic / Fusion` BGM (`-24 dB`), soft street ambiance (distant moto hum, ice clinking in coffee cup, birds, rain on tin roof).
- **Storytelling Approach:** Familiar everyday Cambodian moment everyone instantly recognizes ("អាហ្នឹងពិតណាស់!") → gentle humor or heartwarming reflection.
- **Recommended AI Models:** **Primary (Budget/Local):** FLUX.2 `[pro]` / Nano Banana 2 illustrated keyframes + local `2d-story-video.md` / `cartoon-3d-world.md`. **Full-Motion Cloud:** **MiniMax H3** (768p/2K) or **Wan 2.7 / 3.0** or **Veo 3.1 Fast** (I2V from locked Khmer illustrations).

---

### Style 8 — Futuristic Technology & Sci-Fi
- **Visual Identity:** Sleek, optimistic Afro/Khmer-futuristic & Neo-Phnom Penh sci-fi — holographic interfaces, luminous Angkor-inspired geometric accents blended with high-tech robotics and AI worlds.
- **Color Palette:** Deep Space Obsidian `#090D16`, Hologram Cyan `#00E5FF`, Angkor Gold Accent `#F59E0B`, Neon Violet `#8B5CF6`, Metallic Silver `#CBD5E1`.
- **Character Design:** Futuristic Cambodian engineers, sleek AI companions/droids with subtle `ក្បាច់ខ្មែរ` geometric trim, clean modern techwear (avoid generic cyberpunk cliché clutter).
- **Camera Language:** Sweeping orbital drone shots over futuristic Phnom Penh / Mekong skybridges, macro circuit/hologram fly-throughs, dramatic low-angle hero reveals.
- **Animation Techniques:** Volumetric light beams, crisp holographic UI motion, smooth fluid camera fly-throughs, controlled particle energy trails.
- **Lighting:** High-contrast rim lighting (cyan + warm gold), volumetric fog/haze, clean glossy reflections on glass and metal.
- **Scene Composition:** Epic scale contrast (human silhouette vs. colossal AI architecture); clean center-top focal anchor so futuristic HUDs never clash with Khmer captions.
- **Sound Design:** `Orus` or `Charon` (confident, awe-inspired), `Cyber Synthwave / Future` BGM (Lyria 3 / Stable Audio 3), deep sub-bass `riser`, crisp digital `glitch`, airy sci-fi `whoosh`.
- **Storytelling Approach:** "Imagine Cambodia / Tech in 2035..." hook → visual world-building showcase → grounded real-world AI insight tying back to today.
- **Recommended AI Models:** **Primary:** **Veo 3.1 Standard/Fast**, **Kling 4.0 (4K HDR)**, **Runway Gen-4.5**. **Budget/High-FPS:** **LTX-2.5 hosted** (4K 50fps) or **Wan 3.0**. **3D Hardware/Hologram:** **Blender EEVEE Next** (`blender-3d-production.md`).

---

### Style 9 — Creative Viral Shorts & Reels
- **Visual Identity:** Scroll-stopping, ultra-kinetic vertical (`9:16`) creator format — fast visual pattern-interrupts every `2.0–3.0s`, bold curiosity thumbnails, hybrid live/AI/motion-graphics polish.
- **Color Palette:** High-Contrast Dark `#0F1115` base + Electric Blue `#3B82F6` + Karaoke Gold `#FACC15` + Viral Red `#EF4444` (for "STOP / DON'T DO THIS" hooks) + Emerald `#22C55E` (for the fix).
- **Character Design:** Dynamic mix — creator presenter/avatar reacting + instant visual cutaways (3D Pixar hook, real UI, funny AI B-roll, or Stickman cutaway).
- **Camera Language:** Frame-0 visual shock/question, micro punch-zooms on key words, whip-pan transitions (`180–220 ms`), split-screen Before/After reveals.
- **Animation Techniques:** High-retention pacing (visual change every `2.0–3.0s`), bold animated stat counters, kinetic `Kantumruy Pro` karaoke captions (`y: 1320–1480 px`), tactile SFX on every cut.
- **Lighting:** Punchy, high-contrast mobile-first exposure (always readable at 50% phone brightness outdoors).
- **Scene Composition:** Strict `9:16` safe zone (`x: 72..930`, `y: 220..1560`), dedicated `1080×1920` high-CTR `thumbnail.png` (never a Frame-0 screenshot).
- **Sound Design:** `Charon` or `Puck` (snappy Phnom Penh cadence, 140–150 wpm), `Upbeat Reels Tech Beat` or `Suspense Pulse` (`-24 dB`), `Creator Reels Punchy` 12-SFX palette (`mix.go`).
- **Storytelling Approach:** **0–3s Curiosity/Mistake Hook → Rapid Proof/Comparison → "Aha!" Payoff → Loopable Ending or 1-Line Save/Comment CTA.** Target Phnom Penh peak evening window (`7:00–9:00 PM` ICT general / `8:00–10:30 PM` students).
- **Recommended AI Models:** **Primary Hybrid:** **Veo 3.1 Lite / Gemini Omni 1.2 Flash** (3–5s scroll-stopping hook) + **HyperFrames / Remotion / Local Cocoa** (middle breakdown & pixel-sharp Khmer captions). **All-AI Viral:** **Pika 2.5** or **MiniMax H3 (768p)** or **Kling 4.0 Flash**.

# Visual kits, motion, live captions and optional avatars

Choose the kit that best explains the subject. Reuse an approved brand or series layout. Otherwise vary composition and motion where useful.

## Viral Clean Tech & Coding Tutorial Blueprint (Default for Style 4 — Linear / Vercel / Fireship Style)

Use this blueprint for **Coding Tutorials, System Design, Bug Fixes, UI/UX, and AI/Tech Explainers** (`9:16` Shorts/Reels & `16:9` YouTube) so every frame looks **clean, cool, and viral** — zero cluttered slides:

1. **0–3s Visual Pain Hook (Never Slow Intros!):**
   - Never open with *"សួស្តីអ្នកទាំងអស់គ្នា ថ្ងៃនេះខ្ញុំនឹងបង្រៀន..."*.
   - Open on Frame 0 with an instant **visual contrast** (e.g., red lagging `1,240ms` spinner vs snapping green `4ms` badge, or a red ❌ bug line morphing into a clean ✅ 1-line fix) + a punchy 1-line Khmer hook (*"កូដ ៣ បន្ទាត់នេះ កំពុងធ្វើឱ្យ App អ្នកដើរយឺត ១០ ដង!"*).
2. **Cool Minimal Aesthetic (Zero Visual Noise):**
   - **Palette:** Clean dark slate `#0B0F17` (default for coding) or crisp Apple light `#F8FAFC`, `1px` hairline borders (`rgba(255,255,255,0.10)`), subtle ambient glow behind **only** the active focal card (never noisy rainbow gradients or cheesy glows).
   - **Max 1 Focal Element Per Beat:** Keep `>= 30%` clean breathing space. Use real downloaded Devicon / Simple Icons tech logos (`assets/images/icons/`) instead of plain boxes.
3. **Spotlight Code Windows (Max 4–7 Lines — Never Walls of Tiny Code!):**
   - Render inside a sleek macOS code window (`● ● ● api.ts`) using crisp `JetBrains Mono` (`32–40px` on `9:16`, readable on a phone without squinting).
   - **Dim inactive lines to `30%` opacity** and spotlight only the **1–2 active lines** being explained with a crisp accent left-bar + smooth red `-` / green `+` diff morph synced to `timings.json`.
   - Follow code with an instant **live terminal result** (`✓ 200 OK · 4ms`) or **real UI preview**.
4. **ByteByteGo-Style Visual Mental Model:**
   - Explain the "why" in 1 second using **3–4 clean nodes** (`Client → Redis → DB`) with **moving packet dots** and live verified numbers (from `assets/research.md`).
5. **Viral Pacing & Tactile Audio:**
   - Trigger a clean visual change every `2.5–4.0s` (`9:16`) or `5–8s` (`16:9`) strictly on spoken trigger words (`timings.json`): **Pain Hook (`0–3s`) → Visual Why (`3–12s`) → 5-Line Spotlight Fix (`12–32s`) → Animated Before/After Proof (`32–45s`) → 1-Line Takeaway + `Save ទុកប្រើ!` (`45–55s`)**.
   - Pair every highlighted code line / button press with a crisp subtle `click` SFX, card swaps with a soft `whoosh`, and the final benchmark reveal with a clean `pop` / `ding`.
6. **Pro Motion Choreography (Smooth, Alive, Zero Robotic Cuts):**
   - **Spring Physics:** Use snappy damped springs (`damping: 18–22, stiffness: 220–280`, `0.22–0.32s` settle with `2–3%` overshoot) — never flat linear movement or hard pop-ins.
   - **Anticipation + Stagger:** Lead every UI action by `3–4` frames (cursor glides in → button compresses `0.94×` + expanding click ripple + `click` SFX → result card enters with `60–80ms` element stagger).
   - **Living Code & Data Morphs:** Glide the spotlight bar smoothly from line `N` to `N+1` as each line is spoken, animate rolling number counters (`1,240ms → 4ms`), and keep glowing data packet dots flowing continuously along diagram arrows (`stroke-dashoffset`).

---

| Visual Kit                         | Background & Texture                                  | Header Architecture                                       | Caption (CC) Design                                         | Motion & Transition Language                                    |
| ---------------------------------- | ----------------------------------------------------- | --------------------------------------------------------- | ----------------------------------------------------------- | --------------------------------------------------------------- |
| **1. Tech Terminal Dark**          | Deep Navy `#0F172A` + subtle scrolling grid           | macOS Terminal window bar (`● ● ● ~/topic`)               | Monospace terminal command bar with cyan cursor             | Live typing cursor, crisp 1px SVG circuit draw, slide-left cuts |
| **2. Apple Clean Bento Light**     | Crisp Off-White `#F8FAFC` + soft radial light         | Minimalist bold top-left editorial headline (NO pill box) | Frosted white floating card, dark ink text + blue highlight | Smooth Apple ease-out Bento grid morph, subtle elevation scale  |
| **3. Cyber Neon Pop**              | Deep Violet/Black `#0B061A` + diagonal light beams    | Angled neon slash ribbon + live `00:XX` timer             | Giant borderless kinetic stroke text + electric yellow pop  | Snappy punch-in zooms (`1.0->1.12`), 1-frame flash/glitch cuts  |
| **4. AI Illustrated Documentary**  | **Full-bleed 100% custom AI art** (`image-generator`) | Minimalist floating chapter tag + top dark vignette       | Cinema bottom gradient scrim + clean white/amber subtitle   | Slow cinematic Ken Burns pan/zoom + glowing callout pins        |
| **5. Editorial Whiteboard Sketch** | Warm Cream Paper `#FAF7F2` + subtle paper grain       | Notebook top rule + hand-drawn marker underline           | Yellow/cyan highlighter sweep behind dark charcoal ink      | SVG `stroke-dashoffset` pen-drawing animations + paper wipe     |

- **100% Text, Font, Background, Card & Animation Fit (ZERO Overflow & High-Quality Standard — MANDATORY):**
  - **ZERO Text Outside Cards/Boxes:** Every card, pill, badge, diagram node, and caption container MUST fit its text **100% inside** with generous inner padding (`>= 24–36px`) and clean wrapping. Measure real rendered text width/height (CoreText / HarfBuzz / DOM bounds) and automatically **shrink font size or expand the card height** whenever text approaches the border — NEVER allow Khmer or English text to spill outside a background box/card or collide with another element.
  - **Khmer Typography & Diacritic Safety:** Pair `Kantumruy Pro` (Bold/SemiBold, fallback `Noto Sans Khmer`) with crisp Latin/mono fonts (`Inter` / `JetBrains Mono`), enforce `lineHeight >= 1.35–1.55×`, and add extra top/bottom padding so Khmer coeng subscripts (`្`) and upper vowels/diacritics are never clipped by card edges or clip paths.
  - **100% Font + BG + Animation Cohesion:** Unify font hierarchy, high-contrast color tokens (WCAG `>= 7:1` for headlines/CC, `>= 4.5:1` for body — never dark text on dark BG or washed-out light text on light BG), subtle card borders/shadows, and smooth eased motion. Keep every animated element — even at peak spring overshoot (`1.03–1.08×` scale) or spotlight zoom — strictly inside safe margins (`>= 60px` horizontal; Top 14%, Right 12%, Bottom 24% Reels/TikTok safe zones) so nothing clips off-screen or overlaps headers/live CC.
  - **High-Quality (Broadcast-Grade) Visual Floor:** Render at full `1080×1920` (9:16) or `1920×1080` (16:9) with crisp retina/2× vector graphics, sharp fonts, and high-DPI screenshots (never blurry/upscaled images or low-res text), encoded at high bitrate (`-crf 16` `libx264` or `-b:v 10M` `h264_videotoolbox`, `yuv420p`, `48kHz 192kbps AAC`) with zero banding or jagged edges.

- **Pro Motion-Graphics Visual Arsenal (After Effects / Fireship / Vox Quality — NEVER Static Text Slides!):**
  - Match every 3–5s beat to the clearest **living visual explainer** so viewers grasp complex ideas in 1 second:
    - **Animated Flow & Architecture Diagrams:** Max 3–4 clean nodes connected by glowing curved arrows with **moving data packets** (`User → API → Cache → DB`) and active-node pulse glows.
    - **Animated Charts & Graphs:**
      - _Speed / Comparison Bar Race:_ e.g. `1,200ms` slow red bar crawling vs `2ms` instant green bar snapping + `600× Faster!` stamp pop.
      - _Animated Line / Area Graph:_ Smooth left-to-right curve draw (`stroke-dashoffset`) with glowing milestone pins.
      - _Radial / Donut Gauge:_ Smooth animated arc fill for percentages (`95% Cache Hit`, `80% Less RAM`).
      - _Before vs. After Split Wipe:_ Animated divider slider contrasting messy/slow vs clean/fast.
    - **Real UI/UX Web Page Showcases (Live Captured Screenshots in Motion):**
      - Frame real captured web pages (`assets/images/web_*.png`) inside a sleek **macOS Browser Window** (`● ● ● https://site.com`) or **iPhone/Mobile Mockup Frame** with soft drop shadow and subtle 3D perspective tilt.
      - Animate with **smooth auto-scroll** down a full-page capture, **spotlight zoom (`1.0 → 1.35`)** onto specific UI/UX details (hero CTA, spacing, typography, contrast, pricing table, form), **glowing callout boxes/arrows** with dimmed background focus, and an **animated cursor + synced `click` SFX** on real buttons/menus.
      - Use **Real Before vs. After UI/UX Split Wipe** (animated divider contrasting a real cluttered/bad UI web page vs. a clean/high-converting UI web page) with a small clean domain badge.
    - **Living UI & Code Mockups:** Syntax-highlighted terminal with live typing cursor, green `+` / red `-` code diff spotlight, or mini browser/app UI with an animated cursor click + ripple.
  - **Pro Editor Animation Polish (Content-Adaptive Pacing & Purposeful Motion — Auto-Fit to Your Content!):**
    - _Auto-Fit Motion to Content (NEVER Force Artificial/Chaotic Movement!):_ Automatically choose the pacing and visual energy that genuinely fits the topic instead of forcing artificial jumps every second:
      - **Clean Technical / UI / Code / Diagram Explainers:** Confident, readable Apple/Linear-style pacing — let viewers absorb the diagram, code, or real UI comfortably, triggering clean transitions/highlights strictly when the voiceover moves to the next point or element (no random bouncing, jitter, or unnecessary shakes).
      - **Fast Tips / Myth-Busting / Comedy / Speed Comparisons:** Snappier, punchier beats with crisp spring pops (`0.18–0.28s`), rolling stat counters, bar races, and playful reactions where the joke or stat actually calls for it.
      - **Storytelling / Documentary:** Smooth, unhurried cinematic breathing and gentle Ken Burns motion.
    - _Voiceover-Driven Timing (MANDATORY):_ Bind every visual reveal, highlight, chart fill, real UI spotlight zoom/auto-scroll, animated cursor click (`click` SFX), stamp slam (`❌`/`✅`), and scene cut directly to the **exact spoken trigger word (`word.startSec` → `cue.endSec`) in `timings.json`** so eyes and ears stay 100% locked together.
    - _Clean Multi-Layer Animated Background (`Background មានចលនាជាប់រហូត`):_ Keep a tasteful, kit-matched animated background (subtle drifting aurora orbs, smooth parallax grid/circuit pulses, daylight light-sheen, or soft paper grain) that adapts subtly to scene mood and stays cleanly subdued (`<= 20%` contrast behind cards/CC) so text and UI stay 100% crisp.
    - _Crisp Easing & Stagger:_ Use clean spring/cubic-bezier easing (subtle overshoot `0.94 → 1.03 → 1.0`, never flat linear) and tidy `60–100ms` element staggers so every entrance and scene cut feels polished and effortless.
  - **Pro Human-Editor Craft & Anti-AI-Slop Rules (Read [`references/pro-editing-presets.md`](pro-editing-presets.md) & [`references/audio-and-qa-checklist.md`](audio-and-qa-checklist.md)):**
    - _Beat Sheet (EDL) First:_ Before touching the timeline (especially in Remotion or clip-based edits), map every beat's timecode, shot scale change (`wide → medium → 108–112% punch-in`), B-roll/graphic layer, audio/SFX cue, and caption power word.
    - _Human Cutting Rhythm:_ Keep narration and captions fixed. For secondary audio only, use **J-cuts & L-cuts** (`0.2–0.4s` audio lead/trail across scene cuts) so cuts feel invisible and natural; cut on physical movement or musical downbeats; keep **~85% clean straight cuts** and reserve dissolves, zooms, or whip-pans strictly for real topic shifts.
    - _Style Presets:_ Match the edit to one of the 5 presets in [`references/pro-editing-presets.md`](pro-editing-presets.md) (**Retention Short-Form**, **Clean Tech/Educational**, **Cinematic/Documentary**, **Product/Promo Ad**, or **Bilingual Khmer + English**).
    - _Audio Hierarchy & Safe Zones:_ Follow [`references/audio-and-qa-checklist.md`](audio-and-qa-checklist.md) — voice `-14` to `-16 LUFS`, music ducked `-22` to `-26 dB` under speech (dropping cleanly on punchlines), purposeful SFX `-14` to `-18 dB`, true peak `-1.0 dBTP`, and strict platform UI safe zones.
    - _Hard Anti-AI-Slop Bans:_ **NEVER** use cheesy stock transitions (star wipes, 3D cube spins, unmotivated glitch flashes), off-topic stock B-roll, loud music drowning speech, dead silence at `0:00`, black bars, or walls of text.
  - **Fast Reusable Component Kit (`.video-template/`):** Reuse pre-built animated primitives (`FlowDiagram`, `BarRace`, `LineGraph`, `DonutGauge`, `SplitCompare`, `KaraokeCC`) + hardware GPU encoding (`h264_videotoolbox` / `h264_nvenc`) + `--draft` (`540×960 @ 15fps`) quick-preview mode so every Reel builds **3–5× faster** with consistent pro quality.
  - **Interactive Viewer Retention Hooks:** Include at least **1 quick interactive viewer moment** (e.g., a 2-second visual comparison/quiz `"គិតថាមួយណាលឿនជាង? A ឬ B?"` with an animated reveal bar) and close with a **pulsing interactive `Save • Comment • Follow` badge** so viewers stay to the end and engage!
- **For Remotion only:** NEVER use CSS `@keyframes` or `transition:`. Drive 100% of motion with `useCurrentFrame()`, `spring()`, `interpolate()`, and `@remotion/transitions`. Avoid heavy `backdrop-filter: blur()`.
- **Dedicated High-CTR Cover Thumbnail (`output/thumbnail.png` — NEVER a lazy Frame-0 video screenshot!):**
  - Design `output/thumbnail.png` (`1080x1920` for Reels/Shorts or `1280x720` for YouTube) as a **standalone, scroll-stopping poster** that makes viewers immediately want to click and watch—**NEVER** just dump a raw screenshot of Frame `0` of the video!
  - **Avatar-Powered Creator Thumbnail (When User Has an Avatar — 100% Natural Human Anatomy & Hand-QA!):**
    - Only if the user enabled an avatar for the cover and approved the image tool (`assets/images/avatar.*`, `AVATAR_IMAGE`, or `$STUDIO/.video-template/avatar.*`), **pass the user's avatar as the face/character reference to `image-generator`** to create a custom, expressive **upper-body / chest-up hero pose** tailored to the video topic while keeping their **exact face, hair, and likeness** (with cinematic rim lighting).
    - **Strict Human Anatomy & Safe-Hand Rules (ZERO AI Hand Mistakes!):** Explicitly require natural human proportions, **exact 5 natural fingers per hand**, natural wrist/arm angles, and realistic skin/eyes. Prefer clean, foolproof creator poses (**confident chest-up / shoulders-up portrait, relaxed arms crossed, or one simple open-palm/pointing gesture**) — NEVER prompt complex overlapping/interlaced finger gestures that cause extra or twisted fingers.
    - **Mandatory Thumbnail Visual Inspection (Reject & Regenerate Any Hand/Face Defect!):** ALWAYS inspect `output/thumbnail.png` visually (`read_file`) before delivering — check every visible hand (count 5 clean fingers, natural wrist), face likeness, and crisp Khmer text. **If ANY hand/finger mistake or uncanny distortion appears, immediately regenerate with a cleaner pose (or frame cleanly chest-up / composite the transparent avatar cutout) until it looks 100% human-clean!**
    - _Fallback (if `image-generator` is unavailable):_ Composite the user's transparent avatar cutout (`avatar_closed.png` / `avatar.png`) with crisp rim lighting onto a dramatic high-CTR background + topic visual.
  - Include: (1) one dramatic, clean focal visual (the user's avatar-powered hero scene when an avatar exists, or bold visual contrast like slow red crash vs glowing green rocket), (2) a **giant 2–4 word Khmer power headline** with crisp stroke/shadow readable even as a tiny feed thumbnail, and (3) a punchy curiosity badge (e.g., `"90% ធ្វើខុស!"`, `"100x លឿនជាង!"`, `"កុំរំលង!"`) — zero tiny code lines, zero bottom CC clutter.
  - **Standalone Poster Only (NEVER Inject `thumbnail.png` Into Video Frame `0`!):** Keep `output/thumbnail.png` strictly as a separate cover poster file (for Meta Business Suite / YouTube / TikTok cover upload) and **start `output/<name>.mp4` cleanly and directly on Scene 1** so video playback opens 100% smoothly with zero thumbnail flash or jarring cut.
- **Live Word-by-Word Karaoke CC (Default — Synced Live to Spoken Voiceover):**
  - **NEVER show a dead static subtitle line for the whole sentence!** Render short 1–2 line phrases (6–10 words max) inside the vertical safe zones (Top 14%, Center 62% with right 12% clear, Bottom 24%) and **highlight each word live on the exact millisecond it is spoken**:
    - **Active spoken word:** Bright high-contrast kit accent color (e.g., electric yellow `#FACC15` / mint `#50F2B2` / vibrant blue pill) with a crisp pop/emphasis.
    - **Already-spoken words:** Clean full-contrast white/ink so the line remains effortless to read.
    - **Upcoming words:** Softly dimmed (`~65–75%` opacity) until spoken, so the viewer's eye locks naturally onto the live voice.
  - **Engine Implementation (Zero Broken Khmer Shaping!):**
    - **Go + FFmpeg (`libass` HarfBuzz):** Emit `assets/subtitles/captions.ass` using ASS karaoke tags (`{\k<cs>}` / `{\kf<cs>}` or timed `{\1c...}` per-word spans) on the **intact full Khmer line** with `Noto Sans Khmer` so HarfBuzz shapes every Khmer ligature and coeng cleanly while highlighting word by word.
    - **macOS Cocoa (`scripts/scene.m`):** Build an `NSMutableAttributedString` for the intact caption line and apply the active-word highlight color/background attribute to the current spoken word range (`t >= word.startSec && t < word.endSec`) — never draw disconnected Khmer word substrings separately.
    - **Remotion:** Drive per-word active state strictly from `useCurrentFrame() / timings.fps` against `cue.words[]` with `Noto Sans Khmer` (`@remotion/google-fonts/NotoSansKhmer` or local `public/fonts/*.ttf` + `delayRender()`/`continueRender()`).
  - Highlight logical Khmer words/phrases + English tech keywords cleanly (never split Khmer characters mid-cluster).
- **Talking avatar**. Use only a selected source. Prefer a synchronized performance when the user supplies one. Keep original voice and mouth timing together. For a still avatar use the aligned pack below. Keep a static portrait only when requested.
  - Use the approved project pack in `$STUDIO/.video-template/avatar-pack/`. Never substitute an unrelated face. Keep the original pack intact.
  - Use equal-size transparent PNGs with matching head, lighting, neck, eyes and clothing. `avatar_closed.png` is a relaxed closed mouth. `avatar_talk_soft.png` has lightly parted lips with visible upper teeth. `avatar_talk_mid.png` is a natural open vowel with the lower lip visibly down, a shaded oral cavity and a relaxed jaw. Optional `avatar_blink.png` changes only the eyes.
  - Check the open pose at final display size. Aim for an opening around one quarter to one third of mouth width at a strong vowel. Keep the upper teeth still and the corners relaxed. Avoid a permanently open smile. If the mid pose duplicates the soft pose, use the bundled jaw animation below.
  - **Auto-Detect & Auto-Remove Background (MANDATORY If Image Has a Background):**
    - Before using any uploaded avatar or generated frame, check whether its corners already have transparency (alpha channel).
    - **If it has an opaque background (`.jpg` or solid-BG `.png`):** choose the cleanest matte with stable alignment. For local extraction, remove the background to a crisp transparent PNG cutout using `swift "$SKILL/scripts/remove_bg.swift" <input> <output.png> --keep-frame` on macOS (built-in Apple Vision `VNGenerateForegroundInstanceMaskRequest` — zero installs, hair-strand-accurate alpha, and `--keep-frame` keeps pixel-identical alignment across all 4 frames; on Linux/Windows fall back to `rembg` or edge-feathered background matte). Skip removal if the image is already transparent.
  - **Clean Cutout & PiP Framing:** Render the transparent alpha cutout directly or frame it inside a crisp circular / rounded-squircle Picture-in-Picture badge with a subtle **voice-reactive glow ring** matching the active Visual Kit accent color.
  - **Speech-driven animation**. Use the dry narration, before music and effects. For the bundled renderer add `--avatar-pack "$PACK"`. For other editors use `python3 "$SKILL/scripts/avatar.py" "$PACK" "$AUDIO" assets/avatar.mov --fps "$FPS"` with a fresh output path. This transparent video handles old packs with identical soft and mid poses. For a custom rig, `scripts/lipsync_curve.py` emits per-frame `openness`, `fromSprite`, `toSprite`, `blendAlpha`, blink and head movement. Do not add a second easing filter or stretch the whole face.
  - Inspect a strong vowel, a quiet syllable, a blink during speech and a pause at full and final size. Replay a phrase at normal speed. Check that the lips part visibly, close promptly, and never obscure CC. Energy controls opening and closing but cannot identify exact phonemes. For precise M/B/P closures and rounded vowels, use aligned visemes or a synchronized recording.
  - **Smart Zero-Overlap Layout & Thumbnail Option:**
    - _Hook (0–3s) & Outro:_ Show the avatar larger (`~300–400px`) as the friendly host introducing the topic and closing CTA.
    - _Explainer / Diagram / Real UI Scenes:_ Smoothly dock into a compact **bottom-left or top-left PiP bubble** (`~180–220px`, `>= 60px` margin, safely above live karaoke CC and clear of the right 12% Reels/TikTok icon column) — **NEVER cover cards, text, real UI screenshots, or captions**.
    - Optionally include the avatar cutout on `output/thumbnail.png` alongside the Khmer power headline for stronger personal-brand recognition.
- **Creator Signature Under Live CC (Optional Public-Safe Branding):**
  - Directly beneath the live word-by-word CC (centered, safely above the Reels/TikTok bottom UI bar — e.g. `y ≈ 1715` on `1080×1920`), support a clean, subtle creator signature in **`@handle · Role`** format (example: `@vannethtak · Full-Stack Developer`) in ~`26–30px` clean sans/mono at subtle contrast (`~60–75%` opacity or muted accent).
  - **Public-Skill & Profile-Based Recommendation Rule (No Hardcoded Default Name):** Never hardcode another person's name/handle as the default. When creating a video, check `CREATOR_TAG` (env var) and `$STUDIO/.video-template/learnings.json` (`creatorTag`):
    - **If unset** offer a custom public signature or no signature. Leave it blank unless approved. Save a preference only when confirmed.

    - **If ALREADY set:** display it in the settings summary and still let the user choose to **keep it, edit it, or skip signature** for this video. If skipped/empty, omit the watermark cleanly.

---

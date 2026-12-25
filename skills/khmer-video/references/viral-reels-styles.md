# Reels Styles (R1–R8): Viral AI Reels & Shorts Studio (9:16 — 8 Proven Styles: `R1`–`R8`)

High-retention **`9:16` (`1080×1920`, `30 fps`, `15–60s`)** vertical video presets built from top-performing viral AI & animation formats on YouTube Shorts, Facebook Reels, and TikTok — adapted for Cambodian/Khmer storytelling and compliant with `style-sheet.md`.

---

## 1. Choose a Reel / Short Style (`R1`–`R8`)

| Code   | Style Name                                                                | Tier / Engine                         | Visual Look & Signature Hooks                                                                                                                                                                                                                             | Ideal Length | Best Topics                                                                 |
| :----- | :------------------------------------------------------------------------ | :------------------------------------ | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------- | :-------------------------------------------------------------------------- |
| **R1** | **2D Character Sitcom + Vector UI Pop-Ins** _(San Tin / Khmer Dev Style)_ | **Tier 0** (Local 2D Rig + Vector UI) | Cozy illustrated 2D room + bold-outline cartoon character with fast expression swaps (tired red eyes, panic `!!`, `💢`, `💡`, cool `🕶️`), swarming `❌` error popups, code-line zoom, and cute flat-vector AI bot cards (`ChatGPT` / `Claude` / `Gemini`) | `35–60s`     | Dev comedy, AI vs human skits, office/student life, relatable Khmer stories |
| **R2** | **Ghibli / Anime Emotional Contrast**                                     | Tier 0/1 (Image + Ken Burns or I2V)   | Soft hand-drawn Studio Ghibli / Makoto Shinkai painterly lighting turning ordinary everyday problems into nostalgic cinema                                                                                                                                | `30–45s`     | Life advice, nostalgia, Phnom Penh moments, relatable struggles             |
| **R3** | **Claymation / Stop-Motion Micro-Story**                                  | Tier 1/2 (I2V / Clay Render)          | Physical stop-motion clay texture, visible thumbprints, soft studio lighting, subtle `24fps` frame stutter                                                                                                                                                | `25–45s`     | Funny skits, cute animal POV, wholesome twists, brand stories               |
| **R4** | **Pixar 3D Character Twist Mini-Movie**                                   | Tier 0 (`render_pixar.m`) or Tier 2   | Big-eyed expressive 3D characters (reference-locked), warm cinematic bounce light, strong 3-second twist ending                                                                                                                                           | `35–55s`     | Moral twists, family/friendship stories, heartwarming shorts                |
| **R5** | **Rapid-Fire Mind-Bending Facts & "What If" Sim**                         | Tier 1 (Image/I2V + Stat Pills)       | Instant 0–2s visual curiosity hook, surreal science/physics simulation shots, clean stat callouts, seamless loop                                                                                                                                          | `25–40s`     | Science facts, "What if..." scenarios, trivia, space/nature                 |
| **R6** | **Modern Stoic & Dark Psychology Micro-Lesson**                           | Tier 0/1 (Graphic Novel + Drift)      | Ink-heavy graphic novel / dark fantasy or noir visuals + authoritative calm voice addressing a specific 2 AM pain point                                                                                                                                   | `30–45s`     | Psychology, stoicism, discipline, toxic habits, mindset                     |
| **R7** | **30-Second AI Tool / Tech Bite**                                         | **Tier 0** (Local UI/HyperFrames)     | Crisp dark UI screen zoom, before/after split, animated cursor + `Say A → Highlight A` focus badges                                                                                                                                                       | `25–45s`     | New AI tools, hidden coding tricks, productivity hacks                      |
| **R8** | **Absurdist Hybrid Meme / Seamless Loop**                                 | Tier 1 (Short I2V + Snappy SFX)       | Surreal visual gag, snappy comedic timing, dramatic SFX, engineered to loop cleanly so viewers replay 2×                                                                                                                                                  | `15–30s`     | Viral comedy, meme skits, parody trends                                     |

---

## 2. Scene Prompt Starters (Per Style)

Always append: **`9:16 vertical, no text, no letters, no logos, no watermarks, no real human photographs`** to every image/video prompt.

- **R1 (2D Character Sitcom — San Tin Style):** `Cozy 2D flat cel-shaded cartoon bedroom at midnight, bold clean dark outlines, warm desk lamp, dual-monitor coding desk, steaming coffee mug, window with crescent moon and stars` _(render character swaps & UI overlays deterministically at Tier 0 — zero AI flicker)_
- **R2 (Ghibli / Anime Contrast):** `Painterly Studio Ghibli inspired anime scene, warm golden-hour sunlight over quiet Phnom Penh street balcony, soft clouds, nostalgic hand-painted atmosphere showing [moment]`
- **R3 (Claymation / Stop-Motion):** `Handmade stop-motion claymation diorama, visible gentle thumbprints on soft matte clay character, warm tabletop studio lighting, shallow depth of field, [action]`
- **R4 (Pixar 3D Twist Mini-Movie):** `Stylized 3D animated film still, expressive big-eyed character locked to character sheet, soft subsurface scattering, warm cinematic rim light, [emotional beat]`
- **R5 (Mind-Bending Facts / What-If Sim):** `Crisp surreal 3D scientific visualization, dramatic cross-section lighting, high-contrast focal object on clean dark backdrop illustrating [fact or simulation]`
- **R6 (Stoic / Dark Psychology):** `High-contrast graphic novel ink illustration, moody rain-lit silhouette in quiet night room, deep slate shadows with subtle amber or crimson rim light, [theme]`
- **R7 (30s AI Tool / Tech Bite):** _(Tier 0 local — use real cropped UI screenshots + crisp vector callouts + dark `#0F1115` backdrop; no AI video needed)_
- **R8 (Absurdist Hybrid Meme):** `Playful surreal stylized 3D comedy shot, exaggerated expressive lighting, clean centered framing for instant punchline showing [absurd visual gag]`

---

## 3. Signature Recipe: `R1` — 2D Character Sitcom + Vector UI Pop-Ins

Modeled on high-engagement Khmer dev sitcom animations (_San Tin_ style) — **zero AI flicker, Tier 0 local cost (`$0`), works identically in `9:16` Reels and `16:9` (`Y9`) YouTube episodes**:

1. **Reusable Cozy Location Background (1 art asset per scene):**
   - Example: Warm midnight bedroom/desk with glowing monitor, laptop, steaming `</>` coffee mug, AC unit, window with crescent moon & stars, Cambodia map on the wall.
   - Use **3 camera crops** on the same background: Wide establishing (`1.0×`), Medium character+monitor (`1.35×`), Tight detail zoom (`1.8×` on mug, face, or clock).
2. **Bold-Outline 2D Character Rig (Minimal Pose & Expression Swaps):**
   - Clean dark outlines (`3–4px`), flat cel shading, consistent outfit/hair/glasses.
   - **6 core comedy states:** `tired-typing` (bloodshot eyes), `shocked-panic` (hands on head + sweat drop + red `!!`), `angry-rant` (fists raised + `💢`), `defeated` (head down on desk + dizzy spiral), `eureka` (`💡` lightbulb + grin), `boss-mode` (black sunglasses `🕶️` + leaning back).
3. **Punchy Vector UI & Cute Bot Overlays:**
   - **Topic Pop-Ins:** Big flat logo card (e.g. yellow `JS`), swarming red `❌` error popups piling onto the monitor, spinning analog clock for time-skip, full-screen dark code snippet highlighting 1 tiny bug (`total = price * qty█ ❌`).
   - **Cute Flat-Vector Mascot Cards (AI Bots / Roles):** Rounded dark cards with colored borders (`#FACC15` active speaker highlight), simple expressive robot faces (e.g. ChatGPT teal, Claude terracotta, Gemini blue), and a speech bubble holding 1 clear icon (`</>`, `🔍`, `🧪`, `✅`, `📄`, `🐞`).
4. **9:16 Vertical Framing & Safe Zones (`style-sheet.md`):**
   - Keep character + monitor centered in `x: 72..930`, `y: 260..1240`.
   - Stack bot cards horizontally in a 3-column strip at `y: 260..540` above the character, or cut full-frame to a single speaking bot card with a large icon bubble.
   - Place clean Khmer karaoke/dialogue captions (`Kantumruy Pro Bold`, `#FFFFFF` base, `#FACC15` active word, `rgba(15, 17, 21, 0.72)` pill) at `y: 1320..1480`.

---

## 4. 2026 Viral Shorts Pacing, Audio Mix & Deliverables (`R1`–`R8`)

- **1.5-Second Swipe-Stopper:** Never open on a slow fade, greeting, or black Frame 0. Land an incomplete visual + bold Khmer hook within the first `1.5s` so the thumb stops scrolling.
- **Sub-2-Second Visual Beat Rule:** Shift focal point every `1.5–2.0s` (crop zoom, expression swap, popup burst, or B-roll cut) — static framing kills Shorts retention.
- **Seamless Micro-Loop Ending:** Write the final clause so it flows grammatically back into Frame 0 (`...ហើយនេះជាមូលហេតុដែល...` → Frame 0 hook) to push average view percentage above the `65%+` viral gate.
- **Character Consistency:** Lock character design with a reusable 2D rig (`R1`) or multi-angle reference sheet (`R2`–`R4`) so faces never drift between cuts.
- **Audio Mix (`style-sheet.md`):** Native Phnom Penh `Charon` `km-KH` voiceover (`-16 LUFS`, `<= -1.5 dBTP`), ducked BGM (`-22` to `-24 dB` under speech), crisp frame-locked SFX (`pop`, `error ding`, `click`, `lightbulb chime`, `whoosh`) at `-18` to `-14 dB`, master `<= -1.0 dBTP`.
- **Deliverables (`studio/projects/<parent>/<topic-slug>/output/`):** `reel.mp4` (`1080×1920`, `30 fps`, H.264 `yuv420p`), `thumbnail.png`, `captions.srt`, and 1-option `post.txt`.
  - **Cross-Posting:** Khmer Reel Studio automatically publishes `<= 90s` vertical videos to **Facebook Reels** (`/{page_id}/video_reels`) with a clean caption (no duplicate title or comment CTA clutter) and to **YouTube Shorts** with full `TITLE`, `CAPTION`, and `TAGS`.

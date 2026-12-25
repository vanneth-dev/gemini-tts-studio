# Audio Mixing, Safe Zones, Cultural & Pre-Export QA Checklist

---

## 1. Pro Audio Mixing Targets & Commercial Licensing Rules

Always mix with **mobile phone speakers** in mind (most Cambodian Reels/Shorts viewers watch on phones).

| Track / Element | Target Level | Rules |
| :--- | :--- | :--- |
| **Dialogue / Voiceover** | `-14` to `-16 LUFS` (peaks `-3` to `-1 dBFS`, true peak `<= -1.5 dBTP`) | `48 kHz` continuous `1.0×` take; never run `silenceremove`; light compression + `80 Hz` high-pass filter. |
| **Background Music (under speech)** | `-22` to `-26 dB` (`12–16 dB` below voice) | Instrumental only; no competing vocals. |
| **Background Music (intro / pause / outro)** | `-12` to `-16 dB` | Duck smoothly `150–250 ms` before speech; swell `250–500 ms` on pauses. |
| **SFX (whooshes, pops, hits, UI clicks)** | `-14` to `-18 dB` | Frame-locked to cuts and UI clicks (`"sfx": "click"` mandatory on every animated mouse click). |
| **Room Tone / Ambience** | `-30` to `-38 dB` | Subtle atmospheric glue underneath cuts (café hum, rain, dusk breeze). |
| **Master Limiter** | True peak ceiling **`<= -1.0 dBTP`** | Prevents distortion after YouTube, TikTok, and Facebook/Reels normalization. |

### Commercial Audio Licensing Gate (Dec 2026)
- **CLEARED:** Local `scripts/mixer/mix.go`, **Google Lyria** (`lyria-002` / Lyria 3), **Stable Audio 3** (AudioSparx licensed), **ElevenLabs SFX / `music_v2_5`** (Starter+ commercial), **Suno** (paid plan active at generation).
- **BLOCKED FOR MONETIZED CHANNELS:** **Udio** (downloads disabled & external/commercial posting prohibited post-UMG/Warner deals), **MMAudio V2** weights (`CC-BY-NC 4.0`), **Meta AudioGen** weights (`CC-BY-NC 4.0`).

---

## 2. Platform Safe Zones (Reconciled Across All Aspect Ratios)

Keep **all captions, titles, logos, UI cards, and important faces** strictly inside the safe area.

### Vertical `9:16` (`1080 × 1920` — Facebook Reels, TikTok, YouTube Shorts)
- **Top margin (avoid):** `220–250 px` (status bar, header, tabs).
- **Bottom margin (avoid):** `360–400 px` (caption block, username, audio bar, scrubber).
- **Left margin:** `72 px` minimum padding.
- **Right margin (avoid):** `150–170 px` (like, comment, share, save buttons).
- **Active Focal Box:** `x: 72..930` (`W=858`, `centerX=501`), `y: 220..1560`.
- **Caption Sweet Spot:** Horizontally centered in safe zone at `y: 1320–1480 px`, `24×12 px` padding, `4 px` radius, `rgba(15, 17, 21, 0.72)` pill, `#FFFFFF` base / `#FACC15` active word.

### Horizontal `16:9` (`1920 × 1080` — YouTube, Courses, Cinema)
- **Title-safe box (`90%`):** Keep titles, lower thirds, and code panels `80–100 px` from all edges.
- **Bottom-right clearance:** Keep `bottom 120 px` clear of YouTube player controls and subscribe watermark.
- **Courses Rule:** Export merged `.srt` + YouTube chapters instead of burning permanent captions over IDE/code screens.

### Square `1:1` (`1080 × 1080` — Social Feed / Telegram / LinkedIn)
- **All-sides margin:** `80 px` minimum padding.
- **Caption Sweet Spot:** Centered at `y: 820–960 px`.

---

## 3. Mandatory Pre-Export QA Checklist

Before delivering any video or production package, verify every item:

### A. Factual, Model & Licensing Integrity
- [ ] **Zero Fake Data:** Every spoken stat, version, price, date, and on-screen chart matches a live-verified primary source in `assets/research.md` (or user-supplied data).
- [ ] **Model & Tool Honesty:** No discontinued/unavailable tools recommended (e.g., no Sora, no retired Imagen 4 / GPT Image 1, no Udio/CC-BY-NC audio); no unrendered output claimed as rendered.

### B. Khmer Cultural & Linguistic Authenticity
- [ ] **Authentic Cambodian Visuals:** Zero accidental Thai/Lao/Vietnamese cultural bleed (no Bangkok 3-wheel tuk-tuks, no `nón lá`, no `áo dài`, no Thai/garbled signage).
- [ ] **Natural Phnom Penh Khmer:** Spoken `ភាសានិយាយ` (no stiff textbook `ដូច្នេះ`/`ប៉ុន្តែ`), accurate Khmer spelling (`្ដ`/`្ត`, `អ៊ីចឹង`, `ហ្មង`), and strictly **non-tonal** Phnom Penh voice (`Charon` `km-KH`).
- [ ] **Khmer Unicode Shaping:** Rendered via CoreText/HarfBuzz (`Kantumruy Pro`), zero split clusters (`្` subscripts/vowels intact), zero negative stroke width, zero AI-garbled on-screen Khmer text.

### C. Character Consistency & Visual Craft
- [ ] **Character Lock:** Same face, hair, glasses, outfit, proportions, and lighting direction across all scenes (`1..N`) and `output/thumbnail.png`.
- [ ] **AI Artifact Audit:** Clean hands/fingers, natural eyes, zero melting backgrounds, zero accidental black bars, zero baked-in AI watermarks.
- [ ] **Frame 0 / Hook Test:** Crisp, engaging visual motion on Frame `0:00` — zero black frames or dead silence.
- [ ] **Dedicated Thumbnail:** High-CTR `output/thumbnail.png` with 1 focal subject + bold 2–4 word Khmer hook (never a raw Frame-0 screenshot).

### D. Sync, Motion & Audio
- [ ] **Voice / Video / CC Alignment (`<= 60ms`):** Generated via Acoustic Clause-Locked `align_captions.py` (`gemini-acoustic-clauses` / `whisper` / `vtt`), zero stray spaces inside Khmer words, and post-render `verify_sync.py` + `qa_video.py` passed with **0 errors**.
- [ ] **"Say A → Animate A" Focus:** Named on-screen objects receive minimal, clean emphasis (`1.03–1.05×` scale, accent border, or sibling dim) on their exact `triggerWord`.
- [ ] **Lip-Sync Hygiene:** Speaking characters animate smoothly on Khmer vowels and close cleanly during pauses.
- [ ] **Audio Balance & Ending:** Voice 100% intelligible over ducked BGM/SFX (`<= -1.0 dBTP`); deliberate clean ending with zero dead tail or abrupt chop.

---

## 4. AI Viewer-Role Review Rubric (Auto-Improve If Score < 8/10)

Switch role to a **real Cambodian viewer scrolling on a phone** seeing the video for the first time and grade honestly:

1. **0–3s Hook (`2 pts`):** Instantly sparks curiosity, laughter, or relatable pain — zero boring intro.
2. **Clarity & Phone Readability (`2 pts`):** Readable in 1 second on a phone; crisp `Kantumruy Pro` captions, intact subscripts, clean safe zones.
3. **Sync, Voice & Cultural Feel (`2 pts`):** `<= 60ms` A/V/CC sync, authentic Phnom Penh Khmer older-brother voice, unmistakably Cambodian look & humor.
4. **Visual Craft, Consistency & Pacing (`2 pts`):** Locked character identity, fresh visual beat every `2.0–3.5s` (`9:16`) or `5–8s` (`16:9`), zero AI slop.
5. **Payoff & Shareability (`2 pts`):** Satisfying "Aha!" / twist / practical takeaway that earns a Save, Comment, or Share.

- **Auto-Fix Rule:** If score `< 8/10` or any swipe-away trigger is found, list the top 1–3 concrete fixes, apply them automatically (up to 2 repair passes locally), re-render, and re-verify before delivery.

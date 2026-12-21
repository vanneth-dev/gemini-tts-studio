# Khmer Voiceover, Spoken Script & TTS Normalization

Load this reference during **Step 1 (Script)** and **Step 2 (Voiceover)**.

---

## 1. Default Voice Preset (`Piseth`, Gemini 3.8 Flash TTS — Strictly Non-Tonal Native Phnom Penh Khmer)

- **Default (MANDATORY for Khmer):** Single speaker `Piseth`, model **`gemini-3.8-flash-tts`**, speed `1.0x`, dry audio (`enableSfx: false`).
- **STRICT ANTI-THAI ACCENT RULE:** **NEVER use `gemini-2.5-flash-preview-tts` for Khmer voiceovers** — it introduces a Thai tonal cadence/accent that sounds unnatural to Cambodian listeners. Always use **`gemini-3.8-flash-tts`** (`Piseth`) with the strict anti-improvisation native Phnom Penh Khmer direction below, and verify by ear from `00:00` before locking `timings.json`.
- **Take Preservation:** Always preserve the first successful take before retrying. Store each take as a distinct file; never overwrite a chosen take silently.
- **Alternative Voices:** Never auto-substitute voices—let the user pick from the table below if they want something different from `Piseth`.

### Best Voice Options for Khmer

| Option | Voice / Source | Best For | Why |
| --- | --- | --- | --- |
| **1. Default (Best Overall)** | **`Piseth`** (`gemini-3.8-flash-tts`) | Most reels, coding tips, **2D fun dev skits**, everyday stories | Natural native Cambodian male tone, clear Phnom Penh rhythm, reliable code-switching on English tech terms |
| **2. Warm Story / Female Lead** | **`Sreymom`** (`gemini-3.8-flash-tts`) | **2D real-life stories**, lifestyle, tips, gentle explainers | Friendly, clear Cambodian female tone for warm storytelling |
| **3. Friendly Bro / Podcast** | **`Charon`** (`gemini-3.8-flash-tts`) | Tech news, dev banter, coffee-table advice | Smooth deep conversational podcast cadence (use strict non-tonal Khmer direction) |
| **4. Punchy / Energetic** | **`Puck`** (`gemini-3.8-flash-tts`) | Short comedy hooks, fast viral tips, myth-busting | Higher energy and snappy rhythm for punchlines |
| **5. Calm Authority** | **`Orus`** (`gemini-3.8-flash-tts`) | Serious tech deep dives, security warnings, documentary | Steady, composed delivery without jokes |
| **6. Your Own Voice / Clone** | **User Recording** (`.wav` / `.mp3` — or external clone like ElevenLabs) | Personal brand, authentic founder/creator stories | Uses your real voice untouched and auto-syncs scenes, captions, and SFX to it |

> **Guided Mode prompt (only if user wants to choose voice):** `បងចង់ប្រើសំឡេងមួយណាសម្រាប់ Khmer voiceover?` → show `Piseth (Default)`, `Sreymom`, `Charon`, `Puck`, `Orus`, or `សំឡេងផ្ទាល់ខ្លួន / Recording`.

### Default Voice Style Direction

> Read ONLY the exact Khmer script below word-for-word without adding, improvising, or repeating any extra lines. Real native Cambodian male in his late 20s speaking modern everyday Phnom Penh Khmer directly into a close podcast mic, like a warm, witty older brother chatting with a friend across a coffee table—never like a TV newsreader, radio announcer, or AI narrator. Strictly 100% native non-tonal Phnom Penh Cambodian Khmer accent and flat-syllable rhythm—NEVER Thai accent, NEVER Thai tonal pitch contour. Relaxed natural breathing, subtle micro-pauses between thoughts, natural speed shifts (lighter and quicker on casual setup phrases, leaning in slightly slower on key takeaways), and smooth same-voice transitions into English tech terms without breaking Cambodian chest resonance. Keep a genuine friendly smile in the voice and crisp, effortless pronunciation. After the funniest line, give one short, soft, natural chuckle (សើចតិចៗ) in the same voice, then resume clearly. Skip the chuckle for serious material or when there is no joke. Never laugh over words, never over-act, and never read stage directions aloud.

### Ultra-Human Khmer Voice Rules

- **Close-Mic Coffee-Table Energy:** Intimate conversational delivery—never theatrical announcer projection or stacked conflicting emotion cues.
- **Natural Micro-Dynamics:** Soft breaths between clauses; slightly quicker on casual setup (`និយាយទៅ`, `អ៊ីចឹងណា`, `ដឹងអត់`), slightly slower on key takeaways and punchlines.
- **Same-Voice Code-Switching:** Keep English tech terms (`Docker`, `Git`, `A P I`, `Server`) in the exact same warm Cambodian chest resonance—no abrupt American announcer switch.
- **Relaxed Sentence-Final Particles:** Let Phnom Penh particles (`ហ្មង`, `តើ`, `ណា`, `ហ្នឹង`, `មែនអត់`, `អ៊ីចឹង`) flow naturally instead of stiff textbook syllable-by-syllable reading.
- **Chuckle Discipline:** Include the subtle chuckle (`សើចតិចៗ`) only for *Playful Comedy / Funny Bro* or witty *Myth-Buster* styles. Switch to crisp, no-laugh delivery for *Calm Pro*, *Documentary*, or serious topics. Never write laughter tags or `"ហាហា"` in scripts/captions, and never layer fake laugh tracks.

---

## 2. 100% Native Spoken Khmer (`ភាសានិយាយ`, Never Textbook `ភាសាសរសេរ`)

Write from the user's chosen **Writer Position** (default: playful senior colleague) and **Tone**. Open with a **3-second cold-open hook** (pain point, funny mistake, bold claim, or curiosity gap)—never `"ថ្ងៃនេះខ្ញុំចង់បង្រៀន..."`.

### Textbook → Spoken Swaps

| Avoid (Textbook `ភាសាសរសេរ`) | Use (Phnom Penh `ភាសានិយាយ`) |
| --- | --- |
| `ដូច្នេះ` / `ហេតុដូច្នេះហើយ` | `អ៊ីចឹង` / `ចឹងហើយ` |
| `ប៉ុន្តែ` | `តែ` / `តែបើ...` |
| `ពីព្រោះ` | `ព្រោះ` / `ដោយសារ` |
| `មិនមាន` / `មិនមែន` | `អត់មាន` / `អត់មែនទេ` |
| `យ៉ាងម៉េច` / `ដូចម្តេច` | `ម៉េច` / `ធ្វើម៉េច` |
| `យ៉ាងច្រើន` | `ឡើងច្រើន` / `ឡើងណែន` / `មួយគំនរ` |
| `អ្នក` / repetitive `ខ្ញុំ` | `បង`, `បងៗ`, `គ្នាយើង`, `យើង`, `Bro` (drop redundant pronouns when clear) |

### Phnom Penh Slang Bank (`គ្រាមភាសាខ្មែរ` — sprinkle 1–2 every 2–3 sentences)

- **Particles & anchors:** `ហ្មង`, `តើ` (`"ដើរតើ!"`), `ហ្នឹង / អាហ្នឹងហើយ`, `ក៏...ដែរ`, `នែក / អេ៎ / ហ៎`, `ណា / ណាបង`, `មែនអត់? / ត្រូវអត់?`, `សិន`, `កុំទាន់`, `វិញ`, `ផង`.
- **Hooks & transitions:** `អេ៎ បងៗ!`, `ឈប់សិន Bro!`, `កុំប្រាប់ណាថា បងនៅធ្វើបែបនេះទៀត!`, `ឥឡូវមើលនេះសិន!`, `ចុះបើអ៊ីចឹងវិញ?`, `ម៉េចបានអ៊ីចឹង?`, `តែចាំច្បាប់ដែកមួយ!`
- **Bugs & pain comedy:** `ឈឺក្បាលវិលមុខ`, `ផ្ទុះលើ Server`, `យឺតដូចអណ្តើក`, `រញ៉េរញ៉ៃដូចសំបុកចាប`, `អង្គុយយំមុខអេក្រង់`, `ជាន់គ្នាបែកផ្សែង`, `ឡើងស្ទះ`, `ចប់ហ្មង!`, `បែកការណ៍អស់!`, `កុំលេងសើចណា!`, `លើម៉ាស៊ីនខ្ញុំដើរតើ!`
- **Speed & "aha!" wins:** `លឿនដូចរន្ទះ`, `លឿនហោះហ្មង`, `ស្រួលដូចបកចេក`, `ស្អាតញាក់សាច់`, `រលូនហ្មង!`, `បាត់ឈឹង!`, `យល់ភ្លែត!`, `ច្បាស់ក្រឡែត!`, `ជួយសង្គ្រោះជីវិតហ្មង!`

---

## 3. TTS Normalization (Spoken Script vs. On-Screen CC)

Apply these rules to the **spoken TTS text** (`assets/script.txt`) while keeping clean formatted symbols (`JWT`, `0.1`, `100x`, `50%`) in on-screen captions:

- **Breath-group spacing:** Insert spaces every 4–8 spoken words; keep sentences to 6–12 words with `។` and `,` only at natural breath pauses.
- **Spell out tricky numbers/decimals:** `0.1` → `សូន្យចុចមួយ`, `100x` → `មួយរយដង`, `50%` → `ហាសិបភាគរយ`.
- **Expand short tech acronyms (letter-by-letter):** `JWT` → `J W T`, `API` → `A P I`, `SQL` → `S Q L`, `SSH` → `S S H`, `CLI` → `C L I`, `URL` → `U R L`, `DNS` → `D N S`, `HTTP/HTTPS` → `H T T P / H T T P S`, `PR` → `P R`, `OTP` → `O T P`, `SSO` → `S S O`, `SDK` → `S D K`, `VPS` → `V P S`, `CI/CD` → `C I C D`, `UI/UX` → `U I U X`.
- **Clean code tokens:** `_` → space, `/` → space, `--force` → `force`, `->` → `, `, `dotenv` → `file env`, `gitignore` → `file gitignore`, `node_modules` → `node modules`, `&` → `និង`.
- **Colloquial spelling:** Use clean standard Khmer (`អ៊ីចឹង`, `ហ្មង`, `អត់`, `ម៉េច`, `មែនអត់`, `តើ`, `ណា`, `ហ្នឹង`) to preserve non-tonal Phnom Penh cadence (~135–150 wpm).

---

## 4. Generating the Dry Voiceover (One Continuous Single-Take Rule)

**CRITICAL:** Always generate the entire 45–90s script in **one single continuous TTS call**. Never split and stitch multiple TTS requests (splitting shifts pitch/tone and sounds like multiple speakers).

### Option A (Recommended): Local Gemini TTS Studio (`http://127.0.0.1:8787/`)

1. Check `GET /api/config` for available models, voices, and `keyCount` (never expose API keys).
2. Call `POST /api/generate` with a unique filename, `model: "gemini-3.8-flash-tts"`, `voice: "Piseth"`, adapted style direction, approved normalized script, `speed: 1.0`, and `enableSfx: false`.
3. Verify the returned WAV exists on disk, check duration with `ffprobe`, and stage at `assets/audio/voice.wav`.

### Option B: External AI App (Google AI Studio / ElevenLabs / User Recording)

1. Print two copy-ready code blocks: **Voice Style Direction** + **TTS-Ready Spoken Script**.
2. When the user supplies the `.wav`/`.mp3` file, verify it exists and check `ffprobe` duration, preserve the original untouched, and decode/stage PCM WAV at `assets/audio/voice.wav`.

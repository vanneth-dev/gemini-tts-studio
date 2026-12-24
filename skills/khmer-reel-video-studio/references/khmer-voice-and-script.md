# Khmer Voiceover, Spoken Script & TTS Normalization

Load this reference during **Step 1 (Script)** and **Step 2 (Voiceover)**.

---

## 1. Strict 100% Native Phnom Penh Khmer Voice Rule (Applies to ALL Voices: `Charon`, `Kore`, `Puck`, `Orus`, `Zephyr`, `Aoede`, `Fenrir`, `Leda`)

- **PRIMARY DEFAULT (Built-in Gemini App Speech — No API Key Required):** Always generate the dry Khmer voiceover directly using **Gemini App's built-in speech generator** (`language_code: "km-KH"`, plain-text normalized Khmer script, one continuous single take, up to ~5 min / ~700 words per take). Do **not** require an external TTS API key or `localhost:8787` unless explicitly requested.
- **Native Khmer accent:** Never use a tonal TTS model for Khmer. Always pass the Phnom Penh style direction below in `style` for every voice. Listen from `00:00` before locking `timings.json`. Reject and regenerate any take with accent drift, imposed syllable tones, mispronounced names, or exaggerated endings.
- **Default Voice:** **`Charon`** (proven 100% non-tonal Phnom Penh voice in `.video-template/voice_learnings.json`). Let the user switch to `Kore`, `Puck`, `Orus`, `Zephyr`, `Aoede`, `Fenrir`, `Leda`, two-speaker dialogue mode, local Edge TTS (`Piseth` / `Sreymom`), or their own recording in Guided Mode.
- **Take Preservation:** Always preserve the first successful take before retrying. Store each take as a distinct file; never overwrite a chosen take silently.
- **Alternative Voices:** Never auto-substitute voices—let the user pick from the table below.

### Best Voice Options for Khmer (Built-in Gemini App Speech `km-KH` + Strict Phnom Penh Direction)

| Option | Voice / Source | Best For | Why |
| --- | --- | --- | --- |
| **1. Proven Default (Phnom Penh Bro)** | **`Charon`** (Built-in Gemini App, `km-KH`) | Most reels, coding tips, **2D fun dev skits**, everyday stories | Proven 100% non-tonal native Phnom Penh older-brother chest resonance (matches `.video-template/voice_learnings.json`) |
| **2. Warm / Clear Lead** | **`Kore`** or **`Aoede`** (Built-in Gemini App, `km-KH`) | **2D real-life stories**, lifestyle, folktales, gentle explainers | Friendly, clear, natural Phnom Penh conversational tone |
| **3. Punchy / Energetic** | **`Puck`** or **`Fenrir`** (Built-in Gemini App, `km-KH`) | Short comedy hooks, fast viral tips, myth-busting | Higher energy and snappy rhythm for punchlines (strict non-tonal Phnom Penh direction) |
| **4. Calm Authority** | **`Orus`** (Built-in Gemini App, `km-KH`) | Serious tech deep dives, security warnings, documentary | Steady, composed delivery without jokes |
| **5. 2-Speaker Dialogue** | **Two voices** (e.g. `Charon` + `Puck` or `Charon` + `Kore`) | Dev skits, Junior vs Senior, Q&A reels | Native single-take two-speaker dialogue using `Speaker:` lines |
| **6. Free Local Fallback (`edge-tts`)** | **`km-KH-PisethNeural`** / **`km-KH-SreymomNeural`** | Offline/CLI fallback when built-in Gemini App speech is unavailable | Free neural Khmer voices without API key |
| **7. Your Own Voice / Clone** | **User Recording** (`.wav` / `.mp3`) | Personal brand, authentic founder/creator stories | Uses your real voice untouched and auto-syncs scenes, captions, and SFX to it |

> **Guided Mode prompt:** `បងចង់ប្រើសំឡេង Khmer Native Phnom Penh មួយណា?` → show `Charon (Proven Phnom Penh Default)`, `Kore`, `Puck`, `Orus`, `2-Speaker Dialogue`, or `សំឡេងផ្ទាល់ខ្លួន / Recording`.

### Mandatory Native Phnom Penh Khmer Style Direction (Apply to EVERY Voice)

> Read ONLY the exact Khmer script below word-for-word without adding, improvising, or repeating any extra lines. Real native Cambodian speaker from Phnom Penh speaking modern everyday Phnom Penh Khmer directly into a close podcast mic, like a warm, witty older brother/friend chatting across a coffee table—never like a TV newsreader, radio announcer, or AI narrator. STRICTLY 100% native non-tonal Phnom Penh Cambodian Khmer pronunciation, flat-syllable stress, and authentic Cambodian chest resonance. Preserve natural Khmer vowel lengths and sentence endings. Use pitch for expression only, never to assign tones to syllables. Relaxed natural breathing, subtle micro-pauses between thoughts, natural speed shifts (lighter and quicker on casual setup phrases, leaning in slightly slower on key takeaways), and smooth same-voice transitions into English tech terms without breaking Cambodian chest resonance. Keep a genuine friendly smile in the voice and crisp, effortless pronunciation. After the funniest line, give one short, soft, natural chuckle (សើចតិចៗ) in the same voice, then resume clearly. Skip the chuckle for serious material or when there is no joke. Never laugh over words, never over-act, and never read stage directions aloud.

### Ultra-Human Khmer Voice Rules

- **Close-Mic Coffee-Table Energy:** Intimate conversational delivery—never theatrical announcer projection or stacked conflicting emotion cues.
- **Natural Micro-Dynamics:** Soft breaths between clauses; slightly quicker on casual setup (`និយាយទៅ`, `អ៊ីចឹងណា`, `ដឹងអត់`), slightly slower on key takeaways and punchlines.
- **Same-Voice Code-Switching:** Keep English tech terms (`Docker`, `Git`, `A P I`, `Server`) in the exact same warm Cambodian chest resonance—no abrupt American announcer switch.
- **Relaxed Sentence-Final Particles:** Let Phnom Penh particles (`ហ្មង`, `តើ`, `ណា`, `ហ្នឹង`, `មែនអត់`, `អ៊ីចឹង`) flow naturally instead of stiff textbook syllable-by-syllable reading.
- **Chuckle Discipline:** Include the subtle chuckle (`សើចតិចៗ`) only for *Playful Comedy / Funny Bro* or witty *Myth-Buster* styles (or use inline `<laugh>` / `<short pause>` vocal cues sparingly in Gemini App speech). Switch to crisp, no-laugh delivery for *Calm Pro*, *Documentary*, or serious topics. Never write `"ហាហា"` in scripts/captions, and never layer fake laugh tracks.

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

**CRITICAL:** Always generate the entire 45–90s script in **one single continuous take**. Never split and stitch short reels (splitting shifts pitch/tone and sounds like multiple speakers).

### Option A (Default — No API Key): Built-in Gemini App Speech Generation

1. Prepare the normalized plain-text Khmer script (no Markdown, headings, bullets, or untagged stage directions; optional `<short pause>` / `<laugh>` inline cues only).
2. Synthesize directly with Gemini App's built-in speech generator using:
   - `language_code`: `"km-KH"`
   - `voice`: `"Charon"` (or user-selected prebuilt voice, or `speakers` for 2-speaker dialogue)
   - `style`: Mandatory Native Phnom Penh Khmer Style Direction above
   - `script`: exact normalized Khmer script
3. Listen to verify natural Phnom Penh Khmer pronunciation and zero cutoff.
4. For local rendering, convert/stage the 24 kHz WAV to 48 kHz mono PCM at `assets/audio/voice.wav` (`ffmpeg -y -i <generated.wav> -ar 48000 -ac 1 assets/audio/voice.wav`) and verify duration with `ffprobe`. For Voice-Only / standalone chat, deliver the `.wav` file directly in chat.

### Option B (For Non-Gemini AIs like ChatGPT / Claude / Codex / Local CLI): Local Studio (`gemini-3.8-flash-tts`)

1. Use automatically whenever built-in Gemini App speech generation is not available (e.g., ChatGPT, Claude, Codex, or CLI agents) or when the user explicitly requests `gemini-3.8-flash-tts`.
2. Against Local Studio on `127.0.0.1:8787`, check `GET /api/config` for available models, voices, and `keyCount` (never expose API keys).
3. Call `POST /api/generate` with a unique filename, `model: "gemini-3.8-flash-tts"` (ONLY — never `gemini-2.5-flash-preview-tts`), `voice: "Charon"` (or user-selected voice), the Mandatory Native Phnom Penh Khmer Style Direction above, normalized script, `speed: 1.0`, and `enableSfx: false`.
4. Verify the returned WAV exists on disk, check duration with `ffprobe`, and stage at `assets/audio/voice.wav`. If Local Studio is unreachable, print two copy-ready code blocks: **Voice Style Direction** + **TTS-Ready Spoken Script**.

### Option C (Free Offline Fallback / User Recording): `edge-tts` or Recording

1. When the user asks for `Piseth` / `Sreymom` Edge TTS or neither built-in Gemini App speech nor `gemini-3.8-flash-tts` is available, run `.venv/bin/edge-tts --voice km-KH-PisethNeural --file assets/script.txt --write-media assets/audio/voice.mp3 --write-subtitles assets/subtitles/edge.vtt && ffmpeg -y -i assets/audio/voice.mp3 -ar 48000 -ac 1 assets/audio/voice.wav`.
2. When the user supplies their own `.wav`/`.mp3` recording, preserve the original untouched and decode/stage PCM WAV at `assets/audio/voice.wav`.

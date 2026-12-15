---
name: khmer-reel-video-studio
description: One-prompt end-to-end video generator that takes a topic (or script), asks clarifying questions in Khmer, writes a TTS-ready Khmer/English script, generates a clean 100% Native Cambodian Khmer voiceover (Piseth/Sreymom or optional Gemini Charon) via local Gemini TTS Studio, and builds & renders a custom-animated Remotion video (.mp4) with Frame-0 Hook Cover, 5 Auto-Rotating Visual Kits, frame-locked SFX, synced CC, and a Khmer multi-platform post pack. Triggers on "make full video", "generate voiceover and video", "full reel from topic", "create khmer tech video", or "one prompt video".
---

# Khmer Reel & Motion Video Studio (1-Prompt Full Pipeline)

Turn **one simple prompt** (just a topic, rough idea, or script) into a **finished, ready-to-post `.mp4` video** — handling Script -> Gemini TTS Voiceover -> Synced CC -> Custom Remotion Animations -> Frame-Locked SFX automatically.

## Quick Usage (For the User)

Just say:
- *"Make a full Khmer tech Reel video about Docker (80s)"*
- *"Generate voiceover and full video about Git & GitHub"*
- *"Make a 16:9 YouTube motion video explaining REST API vs GraphQL"*

---

## Step 0: Pre-Flight Clarification, Topic Ideas & Research in Khmer (MANDATORY Before Generating)

Before writing the script, calling Gemini TTS, or scaffolding Remotion, **ALWAYS check if the user's prompt is short, cut off, or missing any key detail**.
If anything is unclear or unspecified (unless the user explicitly says *"auto / ធ្វើតែម្ដង / skip questions"*), **STOP and reply in natural, friendly Khmer** (NEVER default to English):

1. **បើអ្នកប្រើមិនទាន់មានប្រធានបទ (Recommend Topics):** ផ្តល់ជូន **ប្រធានបទល្បីៗ/គួរឱ្យចាប់អារម្មណ៍ ៤–៥ ជម្រើស** ភ្លាមៗ (ឧ. Tech/AI/Coding Reels ដែលងាយ Viral) ដើម្បីឱ្យអ្នកប្រើគ្រាន់តែរើសលេខ (`1`, `2`, `3`...)។
2. **សួរអំពីការស្រាវជ្រាវ (Research Offer — Web Search ឬ NotebookLM):** សួរអ្នកប្រើថាចង់ឱ្យជួយស្រាវជ្រាវព័ត៌មានថ្មីៗតាម **Web Search** ឬយកប្រភពពី **NotebookLM / PDF / PPTX / Link** ដើម្បីឱ្យខ្លឹមសារត្រឹមត្រូវ ១០០% មុនសរសេរ Script ទេ?
3. **សួរសំណួរខ្លីៗជាភាសាខ្មែរ (សួរតែចំណុចដែលមិនទាន់ច្បាស់):**
   - **ប្រធានបទ / ប្រភព:** រើសប្រធានបទណាមួយ? ចង់ឱ្យខ្ញុំជួយ **Research តាម Web Search** ឬប្រើ **NotebookLM / PDF / Script ស្រាប់**?
   - **ទំហំ & រយៈពេលវីដេអូ (សួរជានិច្ច + មានជម្រើសណែនាំ):**
     - Format: `9:16` បញ្ឈរ (Facebook Reels / TikTok / Shorts) ឬ `16:9` ផ្តេក (YouTube)
     - រយៈពេលវីដេអូ:
       1. **`45s – 60s` (Recommended — ខ្លី លឿន ងាយ Viral & Watch-to-End ខ្ពស់)**
       2. **`75s – 90s` (Balanced — បង្រៀន Tech/Coding ច្បាស់ល្អ មិនសាំ)**
       3. **`2 – 3 នាទី` (Deep Dive — ពន្យល់លម្អិតសម្រាប់ YouTube / Facebook Video)**
       4. **Custom** (កំណត់វិនាទីខ្លួនឯង ឬយកតាមប្រវែងសំឡេងដើម)
   - **ភាសា & សំឡេងនិយាយ:** ខ្មែរសុទ្ធ 100% ងាយស្តាប់ (`Piseth` / `Sreymom` — Default), ឬ `Charon` (Gemini)?
   - **ផ្ទៃខាងក្រោយ (BG) & ពណ៌ Theme (សួរមុនជានិច្ច ដើម្បីកុំឱ្យសាំដូចវីដេអូចាស់ ឬរក្សា Brand ដូចដើម):**
     1. យក **ដូចវីដេអូចាស់** (រក្សា Brand Channel ដដែល)
     2. ប្តូរ **BG / Theme ថ្មី** (ឧ. Dark Tech Navy, Cyber Purple-Neon, Clean Studio Light, Charcoal-Amber, ឬ Animated Gradient/Mesh BG)
   - **ស្ទីលរូបភាពពន្យល់ (Visual & Media Style):**
     1. **Pure Motion Graphics** (SVG Diagram + Animated Terminal + UI Cards — លឿន ស្អាតសម្រាប់កូដ)
     2. **AI Explainer Images + Motion** (បង្កើតរូបភាពពន្យល់ស្អាតៗតាម Scene ដោយ `image-generator` + ដាក់ Zoom/Pan & Animated Labels)
     3. **Hybrid / Video Slices** (លាយ Motion Graphics + AI Explainer Images + ឈុត Video/Screen-Recording បើមាន)
   - **ទីតាំងរក្សាទុក & ឈ្មោះ File:** ចង់ដាក់ឈ្មោះ File/Folder ថាអ្វី?

If the user chooses **Web Search** or **NotebookLM**, run the research first (`search_web` or read their NotebookLM notes/sources/PDF), distill the key accurate facts + viral hook, and **summarize the clean 100% confirmed plan back in Khmer** before starting Step 1.

---

## Step 1: Write TTS-Ready Script + Scene Plan — & Get User Approval (MANDATORY)

If the user gave only a **topic** (not a finished script), write a crisp, punchy script tailored for clean human-like speech (`Charon` / any TTS):
- **Viral 3-Second Cold-Open Hook Structure:**
  - **NEVER** start with a boring intro (*"ថ្ងៃនេះខ្ញុំចង់បង្រៀន..."*). Open immediately on a relatable pain point, funny mistake, or curiosity gap in the first 3 seconds -> clear numbered/visual sections (visual change every 2–3s) -> practical warning/payoff -> warm `Save & Follow` outro.
- **Crystal-Clear Human-Talk Script Rules (Easy to Listen):**
  - Write **short, simple spoken-Khmer sentences** the way real Phnom Penh people actually talk to a friend—avoid stiff bookish phrasing or long run-on sentences that make AI rush and slur words.
  - Break every thought into breathable 6–12 word phrases with clear `។` and `,` pauses so the voice sounds calm, clear, and effortless to understand.
  - Strip awkward TTS tokens: `_` -> space, `/` -> space, `--force` -> `force`, `->` -> `, `, `.env` -> `file env`, `.gitignore` -> `file gitignore`, `node_modules` -> `node modules`, `&` -> `និង`.
  - Place a brief comma before English CLI commands (e.g., `វាយ, git add,`) so transitions stay clean and unhurried.
- Save the draft script to `script.txt` in the project folder.

### Review & Approval Gate (STOP Before Generating Voiceover or Video!)
**ALWAYS show the user the full draft in Khmer before calling TTS or rendering Remotion** (unless the user explicitly said *"auto / ធ្វើតែម្ដង / skip review"*):
1. **Full Script (`script.txt`)** — ready to read and edit.
2. **Scene-by-Scene Visual Plan** (e.g., Scene 1 Hook -> Scene 2 ... -> Outro) + planned SFX moments.
3. **Settings Summary** (Format `9:16`/`16:9`, Target Duration, Visual Kit, Voice `Piseth`/`Sreymom` or `Charon`, Output Folder).
4. Ask in Khmer: *"សូមពិនិត្យ Script និងផែនការឈុតខាងលើសិន! បើចង់កែពាក្យណា ឬបន្ថែមអ្វីប្រាប់ខ្ញុំមក។ បើ OK ហើយ វាយ **OK** ដើម្បីឱ្យខ្ញុំចាប់ផ្តើម Generate សំឡេង និងវីដេអូ!"*

Apply any edits the user requests and re-confirm until they approve!

---

## Step 2: Generate Clean Dry Voiceover (`voiceover.mp3` + `captions.srt`)

Use the local **Gemini TTS Studio** (`~/Development/gemini-tts-studio`):

1. **Ensure server is running on `http://127.0.0.1:8787`:**
   - Check `curl -sf http://127.0.0.1:8787/api/config`.
   - If not running, start it in the background:
     ```bash
     cd ~/Development/gemini-tts-studio && ./gemini-tts-studio &
     ```
     (If the binary doesn't exist, run `go build -o gemini-tts-studio .` first.)

2. **Generate dry voiceover via `POST http://127.0.0.1:8787/api/generate`:**
   - `filename`: `<topic_slug>_voiceover`
   - **Default (100% Native Cambodian Khmer, free, zero Thai accent):**
     - `model`: `"edge-neural-khmer"`
     - `voice`: `"km-KH-PisethNeural"` *(Native Khmer Male)* or `"km-KH-SreymomNeural"` *(Native Khmer Female)*
   - **Optional (if user specifically asks for Gemini TTS):**
     - `model`: `"gemini-2.5-flash-preview-tts"` (or `"gemini-2.5-pro-preview-tts"`)
     - `voice`: `"Charon"`
   - `speed`: `1.0`
   - `enableSfx`: **`false`** *(CRITICAL: keep voiceover 100% dry so Remotion places frame-locked SFX without double-SFX!)*
   - `style`:
     > `Cambodian male, authentic modern Khmer Phnom Penh accent—like a hilarious, charismatic Phnom Penh older-brother senior developer ("Bro") roasting and joking with junior devs on Facebook Reels and TikTok. Deliver with bright, lively comedic energy, a cheeky playful smile in your voice, expressive teasing reactions on funny lines, and a crisp tiny beat right before punchlines so every joke lands hard and feels genuinely fun—never dull, flat, or news-anchor boring! Keep every simple Khmer and English word crystal-clear and easy to listen to with authentic non-tonal Cambodian Khmer pronunciation (never Thai), add playful mock-serious drama on warnings, and close with an energetic, friendly Bro invite to Save and Follow.`
   - `text`: the TTS-ready script from Step 1.

3. **Stage audio & captions into the video project folder:**
   - Gemini TTS Studio automatically creates a dedicated per-generation folder (`<TTS_OUTPUT_DIR>/<baseName>/`) containing `<baseName>.mp3`, `<baseName>.wav`, `<baseName>.srt`, and `<baseName>.vtt`, and returns that folder path in `outputDir`.
   - Read `outputDir`, `mp3File`, and `srtFile` from the JSON response.
   - Copy `<outputDir>/<mp3File>` -> `./voiceover.mp3`
   - Copy `<outputDir>/<srtFile>` -> `./captions.srt`
   - Verify `voiceover.mp3` is non-empty and readable via `ffprobe`.

4. **Fallback If Gemini TTS Fails / Cannot Run (429 Quota, API Key Error, or Server Down):**
   - **Do NOT crash or give up.** Immediately tell the user in Khmer what failed (e.g., Gemini API 429 quota / server not running), and hand over a **ready-to-use 3rd-party TTS kit**:
     - Print the **exact clean `script.txt`** in a copyable code block (and copy to clipboard with `pbcopy` on macOS if available).
     - Print the **Style Prompt** so they can paste it into **Google AI Studio**, **ElevenLabs**, **Microsoft Edge TTS / Clipchamp (`km-KH-PisethNeural`)**, **CapCut**, or any other TTS tool.
     - Tell the user in Khmer: *"ពេល Generate សំឡេងរួច សូមដាក់ file `.mp3`/`.wav` ចូល Folder នេះ (ឬភ្ជាប់មកទីនេះ) រួចប្រាប់ខ្ញុំថា **រួចហើយ** ខ្ញុំនឹងបន្តធ្វើ Video Animation + Sync CC + SFX ឱ្យភ្លាម!"*
   - Pause until the user provides the `.mp3`/`.wav` file, then continue directly to **Step 3**.

*(If the user only asked for a voiceover and NOT a video, stop here and report the generated folder path `<outputDir>` with its `.mp3`, `.wav`, `.srt`, and `.vtt` files!)*

---

## Step 3: Build & Render Frame-Synced Motion Video + SFX (Using Reusable Template)

Read and follow **`~/.agents/skills/auto-voiceover-motion-video/SKILL.md`** using the staged `./voiceover.mp3` and `./captions.srt`:
1. **Reuse `~/.remotion-video-template/` & `learnings.json` (Go + FFmpeg Tooling Default, Zero Python):**
   - Prefer **Go (`go run` / compiled binaries)** + **FFmpeg** over Python for all audio alignment (`align_audio.go`), SFX synthesis (`gen_sfx.go`, < 50ms), and fast AI-image/video-slice rendering (`h264_videotoolbox` + `libass` Khmer CC).
   - If `~/.remotion-video-template/` does not exist yet (first video), scaffold it cleanly and save it as the master template (pre-installed `node_modules`, compiled Go helpers `bin/`, `Noto Sans Khmer` fonts, peak-normalized `public/sfx/*.wav`, reusable Remotion UI components).
   - On Video #2, #3, ... reuse the template + symlink `node_modules` (skipping `npm install`) and auto-apply all rules in `~/.remotion-video-template/learnings.json` so every new video renders much faster and higher quality.
2. Process `voiceover.mp3` -> `public/voiceover_processed.mp3` (`1.0x` clean human speed by default, or `<= 1.20x` if shortening requested + `-14 LUFS`).
3. **Listen / analyze** `public/voiceover_processed.mp3` (Whisper `word_timestamps=True` + FFmpeg `silencedetect` / audio inspection) and align `captions.srt` to real spoken timestamps into **`src/timings.json`** (`drift <= 0.15s`).
4. Build 100% custom-animated Remotion scenes (`1080x1920`, **`30fps` Fast Mode** by default for 2x–3x faster renders or `60fps` if requested, Reels safe-zone layout, frame-driven `spring()`/`interpolate()` — zero CSS animations, local `delayRender`-locked `Noto Sans Khmer` + `JetBrains Mono`, no heavy `backdrop-filter`) using **5 Auto-Rotating Visual Kits** (`Tech Terminal Dark`, `Apple Clean Bento Light`, `Cyber Neon Story`, `AI Illustrated Documentary`, `Editorial Whiteboard` — reading `lastUsedVisualKit` so no two consecutive videos look identical!) driven by `src/timings.json` with a **high-CTR, visually stunning Frame-0 Hook Cover Photo**, **Khmer-safe phrase/keyword CC highlighting**, frame-locked SFX (`volume={0.35}`–`0.50`, `0.33s` cooldown), and optional subtle `-24 dB` ducked BGM bed.

---

## Step 4: Mandatory Sync Audit & Final Delivery

1. Verify `src/timings.json` has zero scene gaps/overlaps and `lastScene.endFrame === totalFrames`.
2. Render 3 preview stills (`npx remotion still`) at early, mid, and late cue frames and verify the on-screen animation + Khmer CC match what is spoken at that exact timestamp.
3. Render final `<topic_slug>_video.mp4` (`npx remotion render --concurrency=6 --pixel-format=yuv420p` + `ffmpeg -c copy -movflags +faststart`), verify with `ffprobe` (resolution, `30fps` default or requested `60fps`, H.264 `yuv420p` + AAC `48kHz`, audio/video duration match), and re-check sampled timestamps against audio if any drift `> 0.25s` is detected.
4. **Auto-Export Thumbnail & Complete Khmer Social Publishing Pack (`post.txt` + Chat Output):**
   - Render `thumbnail.png` from the Hook hero frame (`npx remotion still`).
   - Save `post.txt` **AND print it directly in the final reply in natural Khmer** ready to copy-paste for all platforms:
     - **ចំណងជើង Hook (3 options)** — for video title & cover thumbnail
     - **Facebook Reels / Page** — catchy Khmer hook + bullet summary + `Save / Follow / Comment` CTA + hashtags
     - **TikTok** — short punchy Khmer caption + high-reach hashtags
     - **YouTube Shorts / YouTube** — SEO title, description, chapter timestamps, and tags
     - **Pinned First Comment (Comment សម្រាប់ Pin)** — Khmer engagement question for the comment section
5. Report all final deliverables:
   - Final video: `<topic_slug>_video.mp4` (duration, resolution, size)
   - Cover thumbnail: `thumbnail.png`
   - Ready-to-post Khmer social pack: `post.txt` (also shown in chat)
   - Voiceover: `voiceover.mp3` & Synced CC: `captions.srt`
6. **Self-Learning Upgrade:** Ask the user in Khmer for quick feedback on the video/voiceover/SFX, save learned preferences into **`~/.remotion-video-template/learnings.json`** (and Gemini TTS Studio `memory.json` if voice-related), and sync any improved reusable components back into **`~/.remotion-video-template/`** so every next video is faster and higher quality automatically.

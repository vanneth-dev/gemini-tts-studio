# Skills Quick-Use Guide (`@vannethtak · Full-Stack Developer`)

## Easiest Way (1 Prompt → 2 Choices → Auto-All!)
Just send:
```text
khmer-reel-video-studio
```
The agent will:
1. **Ask Choice 1:** Pick your video style (`1–6`).
2. **Ask Choice 2:** Pick a topic number (from 5–10 fresh Khmer ideas) or type your own.
3. **Auto-All:** Automatically load that style skill and run everything end-to-end (Script → Khmer Voiceover → Sync → Visuals → Render → QA → Final MP4 + Captions + Thumbnail + Post).

---

Each major video style also has its own direct skill if you want to skip Choice 1. All Khmer video skills share the same native Phnom Penh voiceover (`gemini-3.8-flash-tts`, `Charon`), sync gates, and QA core in `khmer-reel-video-studio`.

| Skill | Best For | Default Output |
| --- | --- | --- |
| **`stickman-animation`** | Story Stick-Cartoon (Timeless Moments style) & Classic Whiteboard Stickman | Local MP4, SRT, previews |
| **`khmer-2d-story-video`** | 2D Paper Cutout (`បែបក្រដាស`), Layered Parallax 2D, Cel-in-Depth, What-If 2D-in-3D | `reel.mp4`, `captions.srt`, `thumbnail.png`, `post.txt` |
| **`khmer-3d-pixar-video`** | Local 3D Pixar Character-Locked Keyframes & Code 3D (SceneKit / Three.js / Blender) | `video.mp4`, `captions.srt`, `thumbnail.png`, `post.txt` |
| **`khmer-tech-coding-reel`** | Coding Tutorials, System Design, UI/UX Comparisons, AI News & Myth-Busting | `reel.mp4`, `captions.srt`, `thumbnail.png`, `post.txt` |
| **`khmer-camera-video`** | YouTuber/Presenter Camera Video, Editing Existing Footage, Short Film, Product Ad | `video.mp4`, `captions.srt`, `thumbnail.png`, `post.txt` |
| **`khmer-omni-video`** | Gemini Omni (`gemini.google.com`) for hands, fluid acting, physics, cinematic scenes local code cannot do | Omni prompts + Khmer voice + final synced `video.mp4` |
| **`khmer-reel-video-studio`** | Shared Core + Router (2 Choices → Auto-All, Khmer Voice Only, mixed projects) | Voice WAV/MP3/SRT or routed video |
| **`khmer-slide-deck`** | Clean beginner-friendly Khmer slides (`សម្រាប់អ្នកថ្មី`), diagrams, Google Slides | HTML, PDF, PPTX, Google Slides, carousel |

---

## Install All Skills
```bash
./install-skill.sh
```
For Web Chatbots (ChatGPT / Claude.ai / Gemini Web):
```bash
./install-skill.sh --clip stickman-animation
```

---

## Short Copy-Ready Prompts

### 1. `stickman-animation` (Story Stick-Cartoon / Classic Stickman)
```text
ប្រើ stickman-animation ធ្វើវីដេអូ Story Stick-Cartoon ភាសាខ្មែរ (9:16, 45s, សំឡេង Charon Phnom Penh) អំពី៖ [ប្រធានបទ]
```

### 2. `khmer-2d-story-video` (Paper Cutout / Parallax / What-If 2D)
```text
ប្រើ khmer-2d-story-video ធ្វើវីដេអូ 2D Animation បែបក្រដាស (Paper Cutout, 9:16, 45–60s, សំឡេង Charon Phnom Penh) អំពី៖ [ប្រធានបទ]
```

### 3. `khmer-3d-pixar-video` (3D Pixar Story / Veo 3D)
```text
ប្រើ khmer-3d-pixar-video ធ្វើវីដេអូ 3D Pixar ភាសាខ្មែរ (9:16, 45–60s, សំឡេង Charon) អំពី៖ [ប្រធានបទ]
```

### 4. `khmer-tech-coding-reel` (Coding / UI-UX / AI News)
```text
ប្រើ khmer-tech-coding-reel ធ្វើវីដេអូបង្រៀនកូដ ឬ ព័ត៌មាន AI ភាសាខ្មែរ (9:16, 45–60s, សំឡេង Charon) អំពី៖ [ប្រធានបទ]
```

### 5. `khmer-camera-video` (Camera / YouTuber / Edit Footage)
```text
ប្រើ khmer-camera-video កាត់តវីដេអូថតផ្ទាល់ខ្លួនរបស់ខ្ញុំ រក្សាសំឡេងដើម និងដាក់ Khmer Captions ឱ្យស្អាត។
```

### 6. `khmer-omni-video` (Gemini Omni — Hands, Physics & Fluid Action)
```text
ប្រើ khmer-omni-video ធ្វើវីដេអូដោយប្រើ Gemini Omni (9:16 ឬ 16:9, សំឡេង Charon Phnom Penh) សម្រាប់ឈុតមានចលនាដៃ និងសកម្មភាពធម្មជាតិ អំពី៖ [ប្រធានបទ]
```

### 7. `khmer-slide-deck` (Beginner Khmer Slides)
```text
ប្រើ khmer-slide-deck ធ្វើស្លាយ Dark Tech ភាសាខ្មែរសម្រាប់អ្នកថ្មី (8–10 slides, មាន diagram & រូបភាពងាយយល់) អំពី៖ [ប្រធានបទ]
```

---

## Useful Modifiers (Add to Any Prompt)
- **Format & Length** — Works for **any video format**, not just Reels: `9:16` Shorts/Reels (`30–60s`), `16:9` YouTube/Long-Form (`2–15m+`), or `1:1` / `4:5` Social Feed (e.g., reply `លេខ ២ 16:9 5m`).
- **`AUTO MODE`** — Skip the interview and use defaults (`Charon`, `gemini-3.8-flash-tts`).
- **`សំឡេង Piseth` / `សំឡេង Sreymom` / `ប្រើសំឡេងថតផ្ទាល់ខ្លួន`** — Switch voice (all built-in voices strictly enforce native non-tonal Phnom Penh Khmer).
- **`+ ធ្វើ Khmer Slide Deck បន្ថែម`** — Also generate matching beginner Khmer slides from the same verified facts.
- **Branding** — Default `@vannethtak · Full-Stack Developer` (keep, edit, or skip).

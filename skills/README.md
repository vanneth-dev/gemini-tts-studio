# Khmer Video & Slide Skills — Easy Guide

All video skills support **Shorts/Reels (`9:16`)**, **YouTube/Long-Form (`16:9`)**, and **Feed (`1:1` / `4:5`)**, with native Phnom Penh Khmer voiceover (`gemini-3.8-flash-tts`, `Charon`), Khmer vowel lip-sync, and **Ask Once → Auto-All**.

---

## Easiest Way (Just 1 Prompt)
Type this in any chat:
```text
khmer-reel-video-studio
```
1. **Choice 1:** Pick your video style (`1–7`).
2. **Choice 2:** Pick a topic number (or type your own) + format (e.g. `លេខ 2` for 9:16, or `លេខ 2 16:9 5m` for YouTube).
3. **Auto-All:** Everything runs automatically to the final `MP4` + `SRT` + `thumbnail.png` + `post.txt`.

---

## Which Skill = Which Style?

| Skill | What It Looks Like (Simple) | Best For |
| --- | --- | --- |
| **`stickman-animation`** | Big round ivory face, hair, colored outfit, stick arms/legs (*Timeless Moments* style) OR classic whiteboard stickman | History explainers, funny stories, quick skits |
| **`khmer-2d-story-video`** | **2D Bold Vector Dev Cartoon** (flat character, laptop/coffee, dark-navy room), **Paper Cutout (`បែបក្រដាស`)**, **Layered Parallax 2D**, or **What-If 2D-in-3D** | Dev comedy skits, real-life stories, folktales, What-If |
| **`khmer-3d-pixar-video`** | Local **3D Pixar** character-locked scenes + Swift SceneKit / Three.js 3D | 3D animated stories (zero AI video cost) |
| **`khmer-tech-coding-reel`** | Crisp code terminal, bento diagrams, real UI screenshots, verified stats | Coding tutorials, UI/UX comparisons, AI news |
| **`khmer-camera-video`** | Real camera/presenter video, editing your own footage, short films, product ads | YouTuber videos, editing recordings, promos |
| **`khmer-omni-video`** | **Cloud AI Video (Gemini Omni / Veo)** — realistic hands, fluid body acting, water/fire/physics | Any shot local code cannot draw smoothly |
| **`khmer-reel-video-studio`** | **2-Choice Router + Shared Core** (Khmer Voice Only + shared voice/sync tools) | Start here if unsure, or Voice Only + SRT |
| **`khmer-slide-deck`** | Clean beginner Khmer slides (`សម្រាប់អ្នកថ្មី`) with diagrams | HTML, PDF, PPTX, Google Slides, carousels |

---

## Copy-Paste Prompts

### 1. Story Stick-Cartoon (*Timeless Moments* style)
```text
ប្រើ stickman-animation ធ្វើវីដេអូ Story Stick-Cartoon ភាសាខ្មែរ (9:16, 45s, សំឡេង Charon) អំពី៖ [ប្រធានបទ]
```

### 2. 2D Bold Vector Dev Cartoon (Flat 2D Dev Skit)
```text
ប្រើ khmer-2d-story-video ធ្វើវីដេអូ 2D Bold Vector Dev Cartoon ភាសាខ្មែរ (9:16, 45s, សំឡេង Charon) អំពី៖ [ប្រធានបទ]
```

### 3. 2D Paper Cutout (`បែបក្រដាស`)
```text
ប្រើ khmer-2d-story-video ធ្វើវីដេអូ 2D បែបក្រដាស (Paper Cutout, 9:16, 45s, សំឡេង Charon) អំពី៖ [ប្រធានបទ]
```

### 4. 3D Pixar Story (Local)
```text
ប្រើ khmer-3d-pixar-video ធ្វើវីដេអូ 3D Pixar ភាសាខ្មែរ (9:16, 45s, សំឡេង Charon) អំពី៖ [ប្រធានបទ]
```

### 5. Coding / UI-UX / AI News (Shorts or YouTube)
```text
ប្រើ khmer-tech-coding-reel ធ្វើវីដេអូ YouTube 16:9 (5m, សំឡេង Charon) អំពី៖ [ប្រធានបទ]
```

### 6. Gemini Omni (Hands, Physics & Fluid Action)
```text
ប្រើ khmer-omni-video ធ្វើវីដេអូ Gemini Omni ភាសាខ្មែរ (9:16, 45s, សំឡេង Charon) អំពី៖ [ប្រធានបទ]
```

### 7. Camera / Edit My Own Video
```text
ប្រើ khmer-camera-video កាត់តវីដេអូថតផ្ទាល់ខ្លួនរបស់ខ្ញុំ រក្សាសំឡេងដើម និងដាក់ Khmer Captions។
```

### 8. Beginner Khmer Slide Deck
```text
ប្រើ khmer-slide-deck ធ្វើស្លាយភាសាខ្មែរសម្រាប់អ្នកថ្មី (8–10 slides) អំពី៖ [ប្រធានបទ]
```

---

## Quick Modifiers (Add to Any Prompt)
- **Format:** `9:16` (Shorts/Reels), `16:9` (YouTube), `1:1` or `4:5` (Feed)
- **Length:** `30s`, `45–60s`, `3m`, `5m`, `10m`
- **Voice:** `Charon` (default), `Piseth`, `Sreymom`, or your own recording
- **Signature:** `@vannethtak · Full-Stack Developer` (keep, edit, or skip)

## Install / Update All Skills
```bash
./install-skill.sh
```
Copy one skill for Web Chatbots (ChatGPT / Claude / Gemini Web):
```bash
./install-skill.sh --clip stickman-animation
```

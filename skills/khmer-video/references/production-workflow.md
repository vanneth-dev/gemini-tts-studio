# 12-Stage Agentic Video Production Workflow

> This document defines how the AI Video Director plans, selects models, executes, audits, and improves any video project — from a 45-second Khmer Reel to a 60-minute YouTube course — **without blindly forcing one model on every job**.

---

## 1. Agentic Intelligence Protocol (10 Autonomous Capabilities)

For every video request, the agent MUST independently execute this reasoning loop:

1. **Understand the Video Idea:** Extract goal, audience (Cambodian devs, general Khmer viewers, students, international), platform (`9:16` / `16:9` / `1:1`), length, tone, and budget sensitivity.
2. **Research Live Facts & Latest Models:** Verify all technical/factual claims live (save to `assets/research.md` with dates & URLs). Check [video-models-reference.md](video-models-reference.md) (or re-verify live if >90 days stale) before picking models.
3. **Select the Optimal Production Workflow:** Route to **Tier 0 (Zero-API Local)**, **Tier 1 (Budget Cloud Hybrid)**, **Tier 2 (Pro Studio Multi-Shot)**, or **Tier 3 (Flagship 4K Cinema)** based on quality, cost, speed, and tool availability.
4. **Choose the Best Visual Style:** Match the idea to one of the **9 Signature Creative Styles** in [creative-style-guide.md](creative-style-guide.md) (or an intentional Hybrid pair) and apply [khmer-cultural-guidelines.md](khmer-cultural-guidelines.md).
5. **Write Script & Storyboard:** Draft authentic Phnom Penh spoken Khmer (`ភាសានិយាយ`) with a 3-second hook, normalized TTS script, and scene-by-scene storyboard table.
6. **Generate Detailed Scene Prompts:** Produce copy-ready image keyframe prompts, video prompts, camera instructions, negative prompts, and transition/SFX cues using [prompt-engineering-templates.md](prompt-engineering-templates.md).
7. **Lock Character & Visual Continuity:** Build a verbatim Character Bible + Hero Reference Keyframe (`assets/thumb_bg.jpg` or turnaround sheet) and chain end-frames or multi-ref anchors across every shot.
8. **Identify Technical Limitations Proactively:** Flag any model limits before generation (e.g., AI garbles Khmer text → composite in post; Veo 3.1 1080p forces 8s clips; MiniMax H3 I2V & R2V are mutually exclusive; Udio & MMAudio weights are non-commercial; Sora is discontinued).
9. **Audit & Review Output:** Run automated checks (`verify_sync.py`, `qa_video.py`), inspect peak frames visually, and score via the **Cambodian Phone Viewer-Role Rubric** (`>= 8/10`).
10. **Recommend Concrete Improvements:** Auto-fix defects (up to 2 repair passes locally) or deliver specific, actionable upgrade recommendations (pacing, hook, framing, model swap, or cost reduction).

### Tool Availability & Honesty Gate (MANDATORY)
- **Never claim to generate, render, or edit a video if the required API key, CLI tool, or renderer is unavailable.**
- Inspect actual available tools first. Confirm before invoking **paid cloud video APIs** or uploading private footage.
- When video-generation APIs or local renderers are unavailable, **still deliver maximum real value**: generate the real Khmer `.wav` voiceover (if Gemini speech is available), complete verified research, spoken script, Character Bible, full scene-by-scene storyboard, model-specific copy-ready prompts, negative prompts, editing/mixing timeline, thumbnail prompt, and 1-option `post.txt`, clearly marking which steps remain unrendered.

---

## 2. The 12-Stage End-to-End Production Pipeline

```text
01 Research → 02 Concept → 03 Script → 04 Storyboard → 05 Character Design → 06 Scene Generation
    → 07 Animation → 08 Voice → 09 Sound Design → 10 Editing → 11 QA → 12 Final Export
```

*(Note on Audio-First Timing: In local narration-driven Khmer videos, **Stage 08 Voice** is locked immediately after **Stage 03 Script** so that **Stages 04–10** lock to measured acoustic timestamps with `<= 60ms` zero drift!)*

| Stage | Objective | Key Outputs | Tools / References |
| :---: | :--- | :--- | :--- |
| **01. Research** | Verify 100% of real-world facts, benchmarks, versions, and model availability live. | `assets/research.md` (with dates & source URLs) | Web search · [video-models-reference.md](video-models-reference.md) |
| **02. Creative Concept** | Define hook angle, target audience, format (`9:16`/`16:9`/`1:1`), style (`1–9`), budget tier, and visual metaphor. | Concept brief + Model selection rationale | [creative-style-guide.md](creative-style-guide.md) |
| **03. Script** | Write 3s cold-open hook + natural Phnom Penh spoken Khmer (`ភាសានិយាយ`) + TTS-normalized version. | `assets/script.txt` (spoken) + clean display CC text | [khmer-voice-and-script.md](khmer-voice-and-script.md) · [khmer-cultural-guidelines.md](khmer-cultural-guidelines.md) |
| **04. Storyboard** | Break script into timed beats (`2.0–3.5s` for Shorts; `5–8s` for long-form) with camera, framing, and transitions. | Scene-by-scene table + `assets/cues` | [prompt-engineering-templates.md](prompt-engineering-templates.md) |
| **05. Character Design** | Lock Character Bible verbatim + generate Hero Keyframe (`assets/thumb_bg.jpg`) or 4-view turnaround sheet. | Character Bible + `assets/thumb_bg.jpg` / ref pack | FLUX.2 `[pro]` / Nano Banana Pro / `Chibi.swift` |
| **06. Scene Generation** | Generate parallel reference-locked scene keyframes, real UI screenshots, or silent cloud AI video clips. | `assets/scenes/scene_01..NN` or `assets/raw/01..NN.mp4` | Veo 3.1 / MiniMax H3 / Kling 4.0 / Seedance 2.6 / Wan 2.7 / Local |
| **07. Animation & Motion** | Animate keyframes (Cocoa/HyperFrames/Remotion/Blender), chain I2V shots, apply "Say A → Animate A" highlights & lip-sync. | Animated scene renders / `lipsync_curve.py` / Hedra/Kling lip-sync | `render_*.py` / `render_pixar.m` / HyperFrames / Hedra / Kling |
| **08. Voice** | Synthesize 1 continuous dry Khmer take (`Charon`, `km-KH`, Phnom Penh non-tonal, `48 kHz`, `1.0×`). *(Run right after Stage 03 for narration-locked builds.)* | `assets/audio/voice.wav` + `timings.json` + `captions.srt` | Gemini 3.8 Flash TTS (`Charon`) + `align_captions.py` |
| **09. Sound Design** | Layer cleared BGM (`-22` to `-24 dB` ducked under voice), 12-SFX studio hits (`-14` to `-18 dB`), and room tone (`-32 dB`). | `assets/audio/mixed.wav` (`-16 LUFS` voice, `<= -1.0 dBTP`) | `scripts/mixer/mix.go` · Lyria 3 · Stable Audio 3 · ElevenLabs SFX |
| **10. Editing & Compositing** | Conform clips to target ratio/fps, apply beat-locked cuts/transitions, burn HarfBuzz/CoreText `Kantumruy Pro` karaoke captions (for `9:16`/`1:1`) + `@vannethtak` signature. | `output/video.mp4` (or `output/reel.mp4`) | FFmpeg / Cocoa / HyperFrames / Remotion / Runway Aleph 2.0 |
| **11. Quality Assurance** | Run `verify_sync.py` (`<= 60ms`), `qa_video.py`, frame-by-frame visual inspection, Cultural & Consistency checks, and Viewer-Role Review (`>= 8/10`; auto-fix up to 2 passes). | QA report + repaired master | `verify_sync.py` · `qa_video.py` · [audio-and-qa-checklist.md](audio-and-qa-checklist.md) |
| **12. Final Export & Package** | Deliver master MP4, verified `.srt` (plus YouTube chapters for `16:9`), dedicated high-CTR `output/thumbnail.png`, and 1-option human-written `output/post.txt`. | `output/video.mp4`, `captions.srt`, `thumbnail.png`, `post.txt` | Khmer Reel Studio (`localhost:8788`) ready |

---

## 3. Short-Form vs. Long-Form Execution Playbooks

### A. Short-Form (`15–90s` — `9:16` Reels/TikTok/Shorts or `1:1` Social)
- **Single-Take Voice:** Always synthesize the entire script in **1 continuous take** (`<= 700` words).
- **Hook Rule:** Visual movement + curiosity/pain hook within `0.0–3.0s`; zero black Frame 0.
- **Pacing:** Visual state change, camera beat, or highlight every `2.0–3.5s`.
- **Captions:** Burned-in `Kantumruy Pro` word-by-word karaoke captions centered in safe zone (`y: 1320–1480 px`), `#FFFFFF` base / `#FACC15` active word, cleared during pauses.
- **Publish Window:** Target Phnom Penh evening peak (`7:00–9:00 PM` ICT general; `8:00–10:30 PM` ICT students).

### B. Long-Form (`3–70m+` — `16:9` YouTube Tutorials, Courses & Mini-Docs)
- **Chapter-Chunked Voice:** Split voiceover cleanly at **chapter boundaries only** (`~3–4 min` per take) with the identical voice (`Charon`) and Phnom Penh style direction, then concatenate into one master `voice.wav`.
- **Chunked Resume-Safe Rendering:** Render `cache/scene_01.mp4 .. scene_NN.mp4` per chapter/scene so long builds never timeout or OOM, then concatenate with `ffmpeg -f concat`.
- **Captions & Chapters:** For `16:9` programming courses (e.g., Basic C++, Go), keep the code/IDE canvas clean — **no burned-in captions**; export a merged `.srt` subtitle file + timestamped YouTube Chapters in `output/post.txt`.
- **Teaching Flow:** Use **Why → How → Trace → Bug** with an IDE-style code window (`JetBrains Mono`) and live terminal output panel.

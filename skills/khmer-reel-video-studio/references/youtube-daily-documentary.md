# Style 11: Daily YouTube Documentary & Self-Improvement (16:9)

A fast, repeatable, high-retention **16:9 (`1920×1080`, `30 fps`) Khmer YouTube Documentary** format built for daily long-form publishing (`5–15 min`) on psychology, productivity, health, habits, tech insights, and life lessons — matching Khmer Reel Studio's `/publish` workflow out of the box.

## Visual & Audio Architecture

- **Canvas & Motion:** `1920×1080` (`16:9`), `30 fps`, H.264 `yuv420p` (`CRF 20`, `+faststart`).
  - **Safe Original Visual Style (No Real-Person Photos):** Generate **1–2 text-free 16:9 scenes per chapter** using **cinematic anime** (Makoto Shinkai / Ghibli-inspired lighting, moody atmospheric storytelling — default), **stylized 2D/3D illustration**, or **faceless/silhouette environmental art** (scenery, workspaces, symbolic visuals) so no realistic human likeness or unpermitted real-person photo is ever used. Zero baked-in text or watermarks.
  - Animate each scene with alternating slow **Ken Burns motion** (`1.00× → 1.07×` zoom-in / `1.07× → 1.00×` zoom-out) at `2560×1440` internal supersampling, subtle vignette (`PI/5`), and `0.8s` dip-to-black chapter transitions.
- **Khmer Typography & On-Screen Overlays (`Kantumruy Pro Bold` via CoreText / HarfBuzz `libraqm`):**
  - **Lower-Left Chapter Title Card (`0.6s–5.0s` of each chapter):** Dark translucent glass panel (`rgba(12, 15, 22, 0.80)`, `16px` radius, subtle white border), `#FACC15` gold left accent bar (`10px`), gold chapter label (`ជំពូកទី ១`..`N`, `34px`), crisp white Khmer title (`64px`), `0.35s` alpha fade in/out.
  - **Bottom-Center Key Callout Pills (synced to voiceover highlights & numbered steps):** Centered dark glass pill (`rgba(10, 13, 20, 0.80)`, gold `#FACC15` border & `48px` bold Khmer text) positioned at `y = H - box_h - 72` so it never collides with YouTube's bottom scrub bar.
  - **No Burned-In Full Subtitles:** Keep the 16:9 canvas clean and cinematic; always export a synced UTF-8 `output/captions.srt` for YouTube CC.
- **Voiceover & Ambient BGM Mix:**
  - **Voiceover:** Native Phnom Penh Cambodian Khmer `Charon` (`km-KH`, `1.0×` natural pace, calm informative documentary tone), split cleanly by chapter (`50–95s` per segment) so each chapter aligns to its visual window with zero drift. Normalize each segment to `-16 LUFS`, true peak `<= -1.5 dBTP`, `48 kHz` stereo.
  - **Ambient BGM:** Minimal warm evolving synth pads (no drums, no percussion), seamlessly crossfade-looped (`8s` equal-power crossfade), leveled ~18 dB below voiceover (`~ -34 LUFS`), with `2s` fade-in and `5s` fade-out.
  - **Master:** Final limiter (`<= -1.0 dBTP`), AAC `192 kbps`, `48 kHz` stereo.

## Project Folder & Publishing Deliverables

Always save daily YouTube documentary projects under the 2-level parent/child structure:

```text
studio/projects/youtube-daily/<topic-slug>/
├── assets/
│   └── script.txt          # Full Khmer chaptered narration script
└── output/
    ├── video.mp4           # 1920x1080 30fps final video (Khmer VO + BGM + Khmer overlays)
    ├── thumbnail.png       # 1920x1080 high-CTR Khmer YouTube thumbnail (Kantumruy Pro)
    ├── captions.srt        # Synced UTF-8 Khmer subtitles for YouTube CC
    └── post.txt            # 1-option Khmer Reel Studio /publish schema (with chapters)
```

### `output/post.txt` Format (Strict 1-Option YouTube Schema)

```text
TITLE: <1 final natural Khmer YouTube title, <= 90 chars>
TAGS: khmer, selfimprovement, psychology, productivity, youtube
FIRST_COMMENT: <1 short engaging Khmer question/CTA for comments>
CAPTION:
<2-3 natural Khmer lines summarizing the video + value>

ជំពូកក្នុងវីដេអូ (Chapters):
00:00 សេចក្ដីផ្ដើម
00:58 ជំពូកទី ១: ...
...

#Khmer #SelfImprovement #Psychology #Productivity
```

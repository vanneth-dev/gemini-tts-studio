# Audio Mixing, Safe Zones & Pre-Export QA Checklist

## 1. Pro Audio Mixing Targets

Always mix with **phone speakers** in mind (most viewers watch on mobile).

| Track / Element                                  | Target Level                                         | Rules                                                                                                           |
| ------------------------------------------------ | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| **Dialogue / Voiceover**                         | `-14` to `-16 LUFS` (peaks around `-3` to `-1 dBFS`) | Clear, compressed lightly for even volume, de-essed if harsh, high-pass filter around `80 Hz` to remove rumble. |
| **Background Music (under speech)**              | `-22` to `-26 dB` (roughly `12–16 dB` below voice)   | Never fight the voice. Pick instrumental tracks without busy vocals competing with speech.                      |
| **Background Music (no speech / intro / outro)** | `-12` to `-16 dB`                                    | Smoothly duck down `150–250ms` before speech starts; swell back up `300–500ms` after speech pauses.             |
| **SFX (whooshes, pops, hits, UI clicks)**        | `-14` to `-18 dB`                                    | Crisp and supportive—never startling or louder than the voice.                                                  |
| **Room Tone / Ambience**                         | `-30` to `-38 dB`                                    | Subtle glue underneath cuts so dialogue edits don't sound "sterile" or choppy.                                  |
| **Master Limiter**                               | True peak ceiling `-1.0 dBTP`                        | Prevents clipping on YouTube, TikTok, and Instagram loudness normalization.                                     |

---

## 2. Platform Safe Zones

Keep **all captions, titles, logos, and important faces** strictly inside the safe area.

### Vertical `9:16` (`1080 × 1920` — TikTok, Reels, YouTube Shorts)

- **Top margin (avoid):** Top `250px` (~13–15%) — search bar, tabs, notch/status bar.
- **Bottom margin (avoid):** Bottom `380–420px` (~20–22%) — username, caption text, audio bar, progress scrubber.
- **Right margin (avoid):** Right `160–180px` (~15%) — like, comment, share, save buttons.
- **Left margin:** At least `60–80px` padding so text never touches the screen edge.
- **Sweet spot for captions:** Vertically around `60%–72%` from the top, horizontally centered within the middle `75%` width.

### Horizontal `16:9` (`1920 × 1080` — YouTube / Web)

- Keep titles and lower thirds at least `80–100px` from all edges (title-safe `90%` box).
- Keep bottom-right clear of YouTube's subscribe watermark and player controls (`bottom 120px`).

---

## 3. Mandatory Pre-Export Pro Editor QA Checklist

Before exporting or handing the timeline to the user, verify every item:

- [ ] **Fact & Data Accuracy (Zero Fake Data):** Does every spoken stat, version, price, date, and on-screen chart/table value match a live-verified primary source in `assets/research.md` (or user-supplied data) with zero guessed or outdated figures?
- [ ] **Voice / Video / CC Alignment (`<= 60ms`, Real ASR Only):** Were `timings.json` word timestamps generated from real audio alignment (`align_captions.py` via Gemini audio / Whisper / edge-tts VTT — **never** guessed seconds or character-count splitting), with zero broken Khmer clusters (`្`/vowels), and did post-render `verify_sync.py` pass with zero drift?
- [ ] **Minimal Voice-to-Object Focus ("Say A → Animate A"):** When voiceover names an on-screen object (`A`, `B`, `C`, icon, card, code line, step), does that exact object get a clean, minimal cue (gentle `1.03–1.05×` scale, thin accent border/tint, or soft dim on siblings — no flashy bounce/clutter) on its exact `triggerWord` in `timings.json`?
- [ ] **Khmer Vowel Lip-Sync:** Do speaking 2D/stickman characters open and close smoothly on spoken Khmer vowels (`lipsync_curve.py` / `render_stickman.py`) and stay closed during pauses/silence?
- [ ] **Frame 0 / Hook Test:** Does the very first frame (`0:00`) look crisp, well-framed, and interesting with zero black frames or dead silence?
- [ ] **Cut Point Check:** Are there any accidental 1–2 frame flashes, awkward mid-word chops, or dead gaps between clips?
- [ ] **Pacing Check:** Does anything drag for more than 4s (short-form) or 8s (long-form) without visual movement or story progression?
- [ ] **Audio Balance Check:** Is every spoken word 100% intelligible over the music and SFX? Do music transitions fade or drop cleanly instead of cutting abruptly?
- [ ] **Typography & Safe Zones:** Are captions spelled accurately, synced tightly to speech, high-contrast, free of clipped Khmer/diacritic glyphs, and clear of platform UI overlays?
- [ ] **Visual Cohesion:** Do all clips fill the frame (no accidental black bars) and share a consistent color feel and motion language?
- [ ] **Ending Check:** Does the video end cleanly on a deliberate final frame/CTA/loop without trailing silence or an abrupt cut?

---

## 4. AI Viewer-Role Review Rubric (Auto-Improve If Score < 8/10)

Before delivering, put on the hat of a **real Cambodian viewer scrolling on a phone** (seeing this video for the first time) and grade honestly:

1. **What the Viewer Wants (Target):**
   - **0–3s Hook (2 pts):** Instantly sparks curiosity or shows visual pain — zero boring intro.
   - **Clarity & Phone Readability (2 pts):** Understandable in 1 second on a small phone screen; crisp Khmer captions (`Kantumruy Pro`, intact subscripts), no tiny walls of code/text.
   - **Sync & Natural Feel (2 pts):** Voiceover, CC, scene cuts, and cartoon lip-sync feel locked together (`<= 60ms`), smooth spring motion, natural Phnom Penh Khmer voice.
   - **Visual Coolness & Pacing (2 pts):** Clean modern look, living movement every `2.5–4s` (`9:16`) or `5–8s` (`16:9`), zero visual clutter.
   - **Payoff & Ending (2 pts):** Clear "Aha!" / twist / practical takeaway that makes the viewer want to Save, Comment, or Share.
2. **What Feels Bad (Swipe-Away Triggers):**
   - List every moment where a real viewer would get bored, squint, feel confused, or notice a sync/visual bug.
3. **How to Improve Immediately (Auto-Fix Pass):**
   - If score `< 8/10` or any swipe-away trigger exists, pick the **top 1–3 high-impact fixes**, apply them automatically, re-render, and re-verify before delivering.

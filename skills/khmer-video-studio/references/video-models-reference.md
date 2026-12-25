# AI Video, Image, Audio & Lip-Sync Model Reference

> **Research Snapshot Date:** December 25, 2026
> **Policy:** Never rely on a single model for every job. Select models by **quality, cost, speed, aspect ratio, character consistency, and actual tool/API availability**. Distinguish **GA (Verified)** from **Preview/Experimental** and **Discontinued/Blocked** tools. Re-verify pricing before high-volume paid API runs.

---

## 1. Frontier Cloud Video Generation Models (Dec 2026)

| Platform & Latest Model | Status (Dec 2026) | Modes | Max Res / FPS / Duration | Ratios | Native Audio | API Cost (USD/sec) | Best Use Case | Primary Source |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Google Veo 3.1** (`veo-3.1-generate-001` / `fast` / `lite`) | **GA** (`lite` Preview) | T2V, I2V, R2V (3 refs), First/Last, Extend (+7s to 148s) | 4K (Std/Fast), 1080p (Lite) · 24 fps · 4/6/8s | `16:9`, `9:16` | **Yes** (SFX, ambience, dialogue; forced on Gemini API; optional on Vertex AI) | Lite `$0.05–$0.08/s`; Fast `$0.10–$0.30/s`; Std `$0.40–$0.60/s` (Vertex silent from `$0.03/s`) | Budget-to-pro cinematic clips, native SFX/ambience, Cambodia-accessible Gemini API | [Google Cloud Veo 3.1](https://docs.cloud.google.com/gemini/platform/models/veo/3-1-generate) |
| **Google Gemini Omni 1.2 Flash** | **GA** (Flow & API) | Conversational T2V, I2V, V2V multi-turn editing | 720p–1080p · 10–15s | `16:9`, `9:16` | **Yes** (native audio) | Flow credits (free 50/day) / Gemini API paid tier | Hands, fluid body acting, complex physics, multi-turn shot edits | [Google AI Plans](https://one.google.com/about/google-ai-plans/) · [Dreamdrive Flow Guide](https://www.dreamdrive.ai/learn/google-labs/) |
| **Kling 4.0 / 4.0 Flash** *(+ **4.5 Preview**)* | **GA** (`4.5` Preview Dec 14, 2026) | T2V, I2V, V2V edit, Omni R2V (15 refs on 4.0), 10 keyframes (4.0) | 4K 10-bit HDR / Dolby Vision (4.0); 1080p + 480p Draft (4.5) · 3–30s (4.0), 3–45s (4.5) | `21:9`, `16:9`, `4:3`, `1:1`, `3:4`, `9:16` | **Yes** (2-ch stereo, 26 langs on 4.5; no mute on 4.5) | Flash `~$0.094/s` (720p); 4.0 `~$0.157/s` (720p), `~$0.235/s` (1080p), `~$0.54/s` (4K) | Long single-pass shots (30–45s), 4K HDR cinema, multi-element character/prop lock | [Kling API Pricing](https://kling.ai/dev/pricing) · [Kling Release History](https://kling.ai/release-note/release-history) |
| **MiniMax H3** (`Hailuo 3.0`) & **H3 Max / Lite** | **GA** (Jul 31, 2026) | T2V, I2V, First/Last, Omni R2V (12 files: 9 img, 3 vid, 3 aud), NL edit | Native **2K** & 768p · 24 fps · 4–15s | `21:9`, `16:9`, `4:3`, `1:1`, `3:4`, `9:16`, adaptive | **Yes** (H3 stereo; Highspeed/Lite silent) | **`$0.08/s`** (768p), **`$0.13/s`** (2K); H3-Regen `$0.05/s` | Best 2K + stereo audio value, multi-shot storytelling, 12-file reference lock | [MiniMax H3 Blog](https://www.minimax.io/blog/minimax-h3) · [MiniMax Pricing](https://platform.minimax.io/docs/pricing/overview) |
| **ByteDance Seedance 2.6 / 2.5** (+ Flash) | **GA** (2.5); **Rolling out** (2.6 Dec 16, 2026) | T2V, I2V, First/Last, R2V (up to **50 refs**: 30 img, 10 vid, 10 aud), V2V edit/extend | Native **4K** (2.6), 1080p (2.5) · 4–30s | `21:9` to `9:16`, smart | **Yes** (11 langs on 2.5; optional on some APIs) | 2.6: `$0.257/s` (720p), `$0.635/s` (1080p), `$1.021/s` (4K); 2.5 Flash `$0.152/s` (720p) | Flagship I2V quality (#2 AA Dec 2026), complex multi-character continuity (premium budget) | [ByteDance Seed API](https://seed.bytedance.com/en/seedance-enterprise/api) · [Yotta Seedance 2.6](https://www.yottalabs.ai/post/seedance-2-6-release-date-specs-flagship-vs-flash) |
| **Runway Gen-4.5 / Aleph 2.0 / Act-Two** | **GA** | T2V & I2V (Gen-4.5); V2V multi-shot edit (Aleph 2.0); Perf transfer (Act-Two) | 720p (Gen-4.5, 2–10s); 1080p (Aleph 2.0, 2–30s, 24–30 fps) | `16:9`, `9:16`, source preserve | **No** (Gen-4.5 silent; Act-Two follows driving perf) | Gen-4.5 **`$0.12/s`** (720p); Aleph 2.0 `~$0.28/s` | Cinematic camera choreography, V2V relighting/swaps (Aleph 2.0), expressive acting transfer (Act-Two) | [Runway Gen-4.5](https://runway.com/research/introducing-runway-gen-4.5) · [Runway Dev Pricing](https://docs.dev.runwayml.com/guides/pricing/) |
| **Luma Ray 3.2** | **GA** (Jun 9, 2026) | T2V, I2V, Modify Video V2 (up to 20s), **16 Keyframes**, Reframe | **1080p** SDR / **16-bit HDR & ACES EXR** · 5–10s (T2V/I2V), 20s (V2V) | 6 ratios incl. `16:9`, `9:16`, `1:1` | **No** (silent; preserves source lip-sync in V2V) | Credit-based (Plus `$30/mo` = 10K credits; 10s 1080p SDR = 1,200 credits) | VFX/color-grading pipelines (EXR/HDR), 16-keyframe precision camera paths, Modify Video V2 | [Luma Ray 3.2](https://lumalabs.ai/ray) · [Luma Pricing](https://lumalabs.ai/pricing) |
| **Alibaba Wan 3.0 & Wan 2.7** | **GA** | T2V, I2V, R2V (10 img + 5 vid + 5 aud on 3.0); V2V edit & audio-driven (2.7) | 480p / 720p / 1080p · up to 30s (3.0), 15s (2.7) | `16:9`, `9:16`, `1:1` | **Yes** (on by default; 2.7 supports audio-driven) | 2.7: `$0.055–$0.086/s` (720p), `$0.0825–$0.15/s` (1080p); 3.0: `$0.035–$0.054/s` (480p), `$0.14–$0.21/s` (1080p) | High-value T2V (#3 AA Dec 2026 on 3.0); budget 1080p volume & audio-driven clips (2.7) | [OpenRouter Wan 3.0](https://openrouter.ai/alibaba/wan-3.0) · [Yotta Wan 3.0 vs 2.7](https://www.yottalabs.ai/post/wan-3-0-vs-wan-2-7-differences-pricing-2026) |
| **Pika 2.5 & Pika H3 Flex** | **GA** | T2V, I2V, V2V, Pikaframes (25s), Pikadditions, Pikaswaps, Pikaffects | 480p–1080p (2.5, 5–10s); 768p (H3 Flex, 15s) | Multi-ratio | H3 Flex **Yes**; 2.5 separate speech/lip-sync | 2.5 API: `$0.02/s` (480p), `$0.04/s` (720p), `$0.06–$0.09/s` (1080p); swaps `$0.03/req` | Ultra-cheap VFX gags, object swaps/additions (`Pikadditions`/`Pikaswaps`), viral comedy edits | [Pika Pricing](https://pika.art/pricing) · [Apiframe Pika Guide](https://apiframe.ai/guides/pika-labs-api-guide) |
| **PixVerse V6 / Vidu Q3 Pro** | **GA** (2026) | Multi-shot T2V, I2V, R2V | 720p–1080p · 5–15s | `16:9`, `9:16`, `1:1` | **Yes** | `~$0.05–$0.08/s` (`~$0.51–$0.57` per clip) | Fast anime/stylized shorts and low-cost multi-shot tests | [APIMart PixVerse V6](https://apimart.ai/model/pixverse-v6) · [Gradually AI](https://www.gradually.ai/en/ai-video-model-comparison/pixverse-v5.6-vs-vidu-q2/) |
| **OpenAI Sora / Sora 2** | **DISCONTINUED** | None (Web/App shut down **Apr 26, 2026**; API shut down **Sep 24, 2026**) | N/A | N/A | N/A | Discontinued (no replacement model named) | **DO NOT RECOMMEND OR ROUTE TO SORA.** Migrate legacy prompts to Veo 3.1, Kling 4.0, or Seedance 2.5/2.6. | [OpenAI Sora Discontinuation](https://help.openai.com/en/articles/20001152-what-to-know-about-the-sora-discontinuation) |

### Open-Weights Video Models (For Hosted Low-Cost APIs — Never Install Local Video Servers)
> **Workspace Guardrail:** Do NOT install or run local AI video servers (ComfyUI video servers, WanGP, Phosphene) on the user's Mac. Use hosted APIs (`fal.ai`, `Soloa`, `OpenRouter`, `LTX API`) when selecting open-weights models.

| Model | License | Max Output | Native Audio | Hosted API Rate | Strengths & Trade-offs | Source |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Lightricks LTX-2.5** (22B) | LTX-2.x Community (free `< $10M` ARR) | Native **4K · up to 50 fps** · 20s | **Yes** (audio-to-video) | `$0.005–$0.02/s` (Soloa) / `$0.09–$0.30/s` (official) | Fastest & cheapest hosted 4K/high-fps video; supports IC-LoRA & native multishot | [LTX Open-Weights Compare](https://ltx.io/compare/open-weights-video-models) · [Soloa 2026](https://soloa.ai/blog/open-weight-ai-video-models-compared-2026) |
| **Alibaba Wan 2.2** | **Apache 2.0** (unrestricted) | 720p–1080p · 10s | Separate S2V model | Varies by host | Most permissive commercial license | [LTX Open-Weights Compare](https://ltx.io/compare/open-weights-video-models) |
| **Tencent HunyuanVideo 1.5** (13B) | Tencent Hunyuan Community | 720p native (1080p upscaled) · 5–15s | No | Varies by host | Compact cinematic aesthetics; check custom license | [LTX Open-Weights Compare](https://ltx.io/compare/open-weights-video-models) |

### Key Practitioner Warnings & Access Notes (Cambodia / Global)
- **Cambodia API Access:** **Google AI Studio / Gemini API** explicitly lists **Cambodia** as a supported region ([AI Studio Regions](https://aistudio.google.com/docs/available-regions)). Vertex AI Veo 3.1 endpoints must target **`us-central1`** (other regions throw model-not-found). Aggregators (**fal.ai**, **OpenRouter**, **Yotta AI Gateway**) provide unified access to Veo, Kling, MiniMax H3, Seedance, and Wan without China-only accounts.
- **Google Veo 4:** Verified **absent** as of Dec 25, 2026 (do not reference unreleased versions).
- **Google Flow Change (Dec 5, 2026):** Veo 3.1 Fast and Quality were removed from Flow; Flow now pairs **Nano Banana Pro** + **Veo 3.1 Lite** + **Gemini Omni Flash 1.2**.
- **Hidden Cost Multipliers:** Budget **+30% for re-rolls** (benchmarks discard ~3 in 10 clips). On Veo 3.1, 1080p/4K forces 8s clips. On MiniMax H3, `first_frame`/`last_frame` and `reference_*` are mutually exclusive in one call. On Kling 4.5 Preview, audio cannot be muted and video motion-reference is absent (use Kling 4.0 for motion ref). On Runway Gen-4.5, clips are silent and capped at 720p.

---

## 2. Character-Locked Keyframe Image Models (Dec 2026)

| Model | Status | Consistency Mechanism | API Cost (1K / 1MP) | Best For | Source |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **FLUX.2 `[pro]` / `[max]` / `[klein]`** | **GA** | `[pro]` accepts **up to 8 reference images** for character/prop lock | `[klein]` 4B `$0.014/MP` (Apache 2.0); `[pro]` **`$0.03/MP`**; `[max]` `$0.07/MP` | Default production character turnarounds & multi-scene keyframes | [Apiframe Flux Guide](https://apiframe.ai/guides/flux-api-guide) |
| **Google Nano Banana 2 / Pro** *(replaces retired Imagen 4)* | **GA** | Multimodal text+image reference editing inside Gemini & Flow | Lite `$0.0336` (`$0.0168` batch); 2 `$0.067`; Pro `$0.134` | Fast Pixar/3D keyframes & Khmer cultural scenes in Gemini ecosystem | [MyArchitectAI Pricing](https://www.myarchitectai.com/blog/nano-banana-api-pricing) |
| **GPT Image 2** *(replaces shut-down GPT Image 1 / 1.5)* | **GA** | Multimodal instruction following & editing | `~$0.06` (low) to `~$0.21` (high) | Complex multi-object compositions | [MyArchitectAI Pricing](https://www.myarchitectai.com/blog/nano-banana-api-pricing) |
| **Ideogram 4** | **GA** | Industry-leading typography accuracy | Turbo `~$0.03`; Quality `~$0.08–$0.10` | Latin title cards & poster layouts *(never trust AI for Khmer script — render Khmer via CoreText/Chromium!)* | [InVideo Image Pricing](https://invideo.io/blog/ai-image-model-pricing/) |
| **Midjourney V7 (`--oref`) / V8.2** | **GA** | `--oref` Omni Reference (V7 only, 1 ref, 2× GPU) | Subscription (no official public REST API) | High-craft concept art & mood boards | [Midjourney Omni Reference](https://docs.midjourney.com/hc/en-us/articles/36285124473997-Omni-Reference) |

> **Deprecation Alert:** **Imagen 4** retired on Gemini API Aug 17, 2026; **GPT Image 1** shut down Oct 23, 2026; **GPT Image 1.5** shut down Dec 1, 2026.

---

## 3. Facial Animation, Avatar & Lip-Sync Models (Dec 2026)

| Tool / Model | Input → Output | Max Length | Pricing (API / Plan) | Best For | Source |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **HeyGen Avatar 6 / IV / V** | Photo or digital twin + audio → 1080p–4K | Up to 30–60 min | Creator `$29/mo`; API `$0.05/s` (Turbo/IV), `$0.10/s` (Avatar 6) | Consistent spokesperson/presenter & 175+ language dubbing | [HeyGen Pricing](https://www.heygen.com/pricing) · [Teamday Dec 2026](https://www.teamday.ai/blog/best-ai-avatar-models-2026) |
| **Hedra Character-3** | Single image + audio → talking character | Up to **10 min** | API **`$0.025–$0.0625/s`** | Expressive 3D/2D talking characters from 1 hero still (full multi-language) | [Kenerate AI 2026](https://kenerateai.com/blogs/best-ai-lip-sync-tools-2026) |
| **MiniMax H3 Max Lip Sync** | Video/image + audio → 480p–2K | 5s to **15 min** | `$0.05/s` (480p), `$0.08/s` (768p), `$0.16/s` (1080p) | Long talking segments *(disable auto-transcription on noisy/Khmer audio)* | [Teamday Dec 2026](https://www.teamday.ai/blog/best-ai-avatar-models-2026) |
| **ByteDance OmniHuman v2** | Portrait + audio + prompt → full upper-body acting | 4s to **5 min** | `$0.105/s` (fal) | Natural hand gestures + lip-sync driven by Khmer audio | [Teamday Dec 2026](https://www.teamday.ai/blog/best-ai-avatar-models-2026) |
| **Sync.so (`sync-3` / `react-1`)** | Existing video + audio → 4K lip-sync | 1–30 min | `$5–$249/mo` + `$0.04–$0.167/s` | Re-voicing live-action footage cleanly; `react-1` adjusts emotion | [Teamday Dec 2026](https://www.teamday.ai/blog/best-ai-avatar-models-2026) · [Nereo 2026](https://www.nereo.io/blog/best-ai-lip-sync-tools-2026) |
| **Kling LipSync / Avatar v2** | Video or character image + audio | Billed in 5s steps | LipSync **`$0.014/s`**; Avatar v2 Std `$0.0562/s`, Pro `$0.115/s` | Budget lip-sync on animated mascots, animals, & stylized 3D characters | [Teamday Dec 2026](https://www.teamday.ai/blog/best-ai-avatar-models-2026) |
| **Local Phoneme / Vowel Lip-Sync** | Locked `voice.wav` → `lipsync_curve.py` | Unlimited | **$0** (local) | 2D Stickman / Chibi / Vector comedy skits (100% Khmer-accurate, zero API cost) | Local `scripts/lipsync_curve.py` |

---

## 4. Khmer Voice (TTS), Forced Alignment (STT), SFX & Music (Dec 2026)

### A. Khmer (`km-KH`) Voice Generation
1. **PRIMARY DEFAULT — Gemini 3.8 Flash TTS (`gemini-3.8-flash-tts`) / Built-in Gemini App Speech:**
   - **Status:** Verified `km-KH` (130+ languages), 30 prebuilt + 2,000+ Extended Voices, `speech_metadata` + `<laugh>`/`<short pause>` tags.
   - **Proven Voice:** **`Charon`** with the Mandatory Phnom Penh Non-Tonal Style Direction (`references/khmer-voice-and-script.md`).
   - **API Cost:** `$0.50/1M` text in / `$9.00/1M` audio out through Dec 31, 2026 (`~$0.00225/10s`); `$1.00` / `$18.00` starting Jan 1, 2027 ([Gemini 3.8 Flash TTS Docs](https://aistudio.google.com/docs/models/gemini-3.8-flash-tts)).
   - **Strict Rule:** NEVER use `gemini-2.5-flash-preview-tts` (Thai tonal accent drift). On rate limits, **wait and retry with backoff** rather than silently falling back to `edge-tts`.
2. **SECONDARY COMMERCIAL OPTION — ElevenLabs Eleven v4 / v4 Turbo (`eleven_v4`, `eleven_v4_turbo`):**
   - **Status:** Officially supports **`Khmer (km)`** (90+ languages, cross-language voice cloning, audio tags). Note: legacy `Multilingual v2` and `Flash v2.5` do **NOT** support Khmer.
   - **Pricing:** Starter `$6/mo` (commercial); API `~$0.08/1K chars` (`v4`), `~$0.04/1K chars` (`v4 Turbo`) ([ElevenLabs v4 Docs](https://elevenlabs.io/docs/overview/capabilities/text-to-speech/eleven-v4) · [ElevenLabs Models](https://elevenlabs.io/docs/overview/models)).
3. **EXPLICIT-OPT-IN FALLBACK ONLY — Azure Neural TTS / `edge-tts` (`km-KH-PisethNeural`, `km-KH-SreymomNeural`):**
   - Free F0 tier (500K chars/mo) / PAYG `$15/1M chars` ([Microsoft Learn](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/language-support)). Use **only** when explicitly requested by the user.
4. **VERIFIED ABSENT:** Google Cloud legacy TTS (Chirp 3 HD / Neural2 / Standard) has **no `km-KH` voice** ([Cloud TTS Voices](https://docs.cloud.google.com/text-to-speech/docs/list-voices-and-types)).
5. **Khmer Pre-TTS Normalization:** Use the rules in `references/khmer-voice-and-script.md` (and optionally the open-source Apache 2.0 **Tha** WFST normalizer, [arXiv:2609.30984](https://arxiv.org/html/2609.30984v1)) to normalize numbers, dates, ranges (`ដល់` vs `ទល់`), and SIL canonical `coeng` order before TTS.

### B. Khmer STT & Word-Level Karaoke Alignment
- **Primary Local Pipeline:** `scripts/align_captions.py` (**Gemini Acoustic Clauses** — splits `voice.wav` at `>= 0.34s` silences into `1–8s` clips, transcribes via `gemini-3-flash-preview`, locks words via voiced islands + `spoken_syllable_weight`).
- **Cloud / Pro Alternatives:** **ElevenLabs Scribe v3** (verified Khmer incl. Phnom Penh accent, word/char timestamps; [ElevenLabs Khmer STT](https://elevenlabs.io/speech-to-text/khmer)), **Google Cloud STT V2 Chirp 3** (verified `km-KH` in `asia-southeast1` with GA word timestamps; [Chirp 3 Docs](https://docs.cloud.google.com/speech-to-text/docs/models/chirp-3)), or local **Whisper large-v3 + `stable-ts`**.

### C. AI Sound Effects & Background Music (With Licensing Traps!)
| Tool | Type | API | Pricing | Commercial License Status | Source |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Local Studio Mixer (`scripts/mixer/mix.go`)** | 12-SFX studio palette + ducked BGM | Local | **$0** | 100% cleared (synthesized locally) | Local `scripts/mixer/mix.go` |
| **Google Lyria** (`lyria-002`, **Lyria 3 Clip/Pro**) | Instrumental & full tracks (up to 3 min) | **Yes** (Vertex/Gemini) | `$0.04/song` (Clip), `$0.06` (`002`), `$0.08` (Pro) | Governed by Google terms (SynthID watermarked) | [LiteLLM Vertex Pricing](https://models.litellm.ai/providers/vertex_ai) · [InVideo Lyria](https://invideo.io/blog/lyria-ai-music-generator/) |
| **ElevenLabs SFX & Music (`music_v2_5`)** | Text-to-SFX & Text-to-Music | **Yes** | SFX 40 cr/s; Music ~900 cr/min (Starter `$6/mo`+) | Commercial on Starter+ *(avoid deprecated `music_v1` [Jan 31, 2027] & `sound_v2` [Mar 1, 2027])* | [ElevenLabs Pricing](https://elevenlabs.io/pricing) |
| **Stable Audio 3** | Instrumental BGM, exact BPM/key, SFX | **Yes** | Pro `$11.99/mo`; Studio/API `$89.99/mo` | **Strongest clearance** (trained on licensed AudioSparx) | [MusicPrompt Stable Audio 3](https://www.musicprompt.ai/models/stable-audio) |
| **Suno** | Full songs + stems | No official public API | Pro `$10/mo` (20 downloads), Premier `$30/mo` | Commercial only on paid plan active at generation | [Suno Pricing](https://suno.com/pricing) |
| **Udio** | Songs | No official API | `$10–$30/mo` | **DO NOT USE FOR YOUTUBE/REELS:** Post-UMG/Warner deals disabled downloads & prohibit external/commercial posting | [AI Music Detector Dec 2026](https://aimusicdetector.net/ai-music-tools/udio/) |
| **MMAudio V2 / Meta AudioGen** | Video-to-audio / SFX | Open-weights | Free local | **NON-COMMERCIAL TRAP:** Weights are **CC-BY-NC 4.0** — do not use on monetized channels | [Meta AudioCraft](https://ai.meta.com/resources/models-and-libraries/audiocraft/) · [Soundverse](https://www.soundverse.ai/blog/article/best-ai-sound-effects-generators-2027) |

---

## 5. Cost-Conscious Production Tiers (Choose the Right Stack)

| Tier | Estimated Cost / 60s Reel | Recommended Stack | Best For |
| :--- | :--- | :--- | :--- |
| **Tier 0 — Zero-Video-API Local** | **`~$0.00–$0.05`** (TTS only) | Gemini `Charon` TTS + `align_captions.py` + Local Cocoa/Stickman/Pixar-Keyframes/HyperFrames/Remotion + `mix.go` | Daily Khmer tech reels, coding explainers, 2D comedy, 3D Pixar keyframe stories |
| **Tier 1 — Budget Cloud Hybrid** | **`~$0.40–$1.50`** | FLUX.2 `[pro]` or Nano Banana 2 keyframes + **Veo 3.1 Lite** (`$0.05–$0.08/s`) or **LTX-2.5 hosted** (`$0.01–$0.02/s`) or **Pika 2.5** (`$0.04/s`) for 1–2 hook shots + Local 2D/UI middle | Viral hybrid tech reels, AI comedy gags, rapid A/B hooks |
| **Tier 2 — Pro Studio Multi-Shot** | **`~$3.50–$8.00`** | FLUX.2 `[pro]` 8-ref character sheet + **MiniMax H3** (`$0.08–$0.13/s`, 2K) or **Wan 2.7** (`$0.0825/s`) or **Veo 3.1 Fast** (`$0.10–$0.12/s`) + **Hedra Character-3** / **Kling LipSync** + Lyria 3 BGM | Cinematic Cambodian storytelling, 3D animated shorts, sci-fi episodes |
| **Tier 3 — Flagship 4K Cinema** | **`~$12.00–$35.00+`** | FLUX.2 `[max]` / Nano Banana Pro + **Kling 4.0** (4K HDR) or **Seedance 2.6** (4K, 50 refs) or **Luma Ray 3.2** (16-bit EXR) + **Runway Aleph 2.0** V2V polish | Brand films, hero channel trailers, festival/portfolio short films |

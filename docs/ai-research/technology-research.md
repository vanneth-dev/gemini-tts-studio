# Technology & AI Research — Khmer Reel Studio

*Last updated: 2026-12-24 · Verified against official documentation*

## 1. Gemini API Models & Deprecation Watch

| Model / Endpoint | Verified Status (Dec 2026) | Impact on Khmer Reel Studio | Recommended Action |
|---|---|---|---|
| `gemini-2.5-flash` | **Deprecated** (requests auto-route to `gemini-3.5-flash-lite` at 3.5 Flash-Lite rates) | Previously hardcoded in `handlers_hub.go` and `auto_video_worker.go` for Cambodia topic research | **Implemented**: Research engine now calls `gemini-3.5-flash-lite` first (with Google Search grounding `tools: [{"google_search": {}}]`), falling back cleanly to `gemini-2.5-flash` if a key lacks access. |
| `gemini-2.5-flash-preview-tts` | **Shutting down Jan 30, 2027 (9:00 AM PT)** | Still listed in `config.go` as a selectable TTS model | Keep `gemini-3.8-flash-tts` (`reelModel`) as default and plan removal of `gemini-2.5-flash-preview-tts` before Jan 30, 2027. |
| `gemini-3.8-flash-tts` / `gemini-3.8-flash-lite-tts` | **Current recommended Gemini TTS models** | Default voice engine (`Charon` Phnom Penh Bro style) | Continue using `gemini-3.8-flash-tts` for expressive Khmer storytelling & comedy; offer `edge-neural-khmer` (`km-KH-PisethNeural` / `km-KH-SreymomNeural`) as zero-cost native Khmer fallback. |

### Reference Sources
- Google AI Studio: [Gemini 2.5 Flash TTS Deprecation Notice](https://aistudio.google.com/docs/models/gemini-2.5-flash-preview-tts)
- Google AI Studio: [Gemini 2.5 Flash Model Page](https://aistudio.google.com/docs/models/gemini-2.5-flash)
- Google Cloud Docs: [Gemini-TTS Overview](https://docs.cloud.google.com/text-to-speech/docs/gemini-tts)

## 2. Khmer Text-to-Speech (TTS) Comparison

| Provider | Khmer Pronunciation | Style / Emotion Control | Cost | Best Fit |
|---|---|---|---|---|
| **Gemini 3.8 Flash TTS (`Charon`)** | High (modern Phnom Penh cadence with style prompt) | Excellent (conversational Bro tone, comedy timing, pauses) | Paid / free-tier quota per 1M audio tokens | Primary engine for viral Khmer Reels & Shorts |
| **Edge Neural Khmer (`km-KH-PisethNeural`, `km-KH-SreymomNeural`)** | 100% native Cambodian Khmer | Neutral (clean news/tutorial delivery) | Free (no API key) | Zero-cost fallback & clean educational narration |

## 3. Agentic Architecture Evaluation

**Decision**: Use a **deterministic Go orchestrator + focused tool calls** rather than spawning heavyweight multi-agent frameworks (CrewAI/LangGraph/AutoGen).

- **Why**: Khmer Reel Studio runs locally as a single Go binary + embedded SQLite (`studio/studio.db`). A Go background worker (`campaign_worker.go`, `auto_video_worker.go`) provides reliable 15-second ticks, restart recovery, idempotency keys, exponential retry backoff, and zero extra Python/Redis/Celery infrastructure cost.
- **Logical Pipeline Stages**:
  1. **Research Stage** (`research_and_safety.go`): Gemini 3.5 Flash-Lite + Google Search grounding → extracts source URLs, scores relevance, detects duplicates, persists to `research_topics`.
  2. **Generation Stage** (`video_job.go`, `auto_video_worker.go`): Invokes local studio agent (`agy` / `codex` / `claude`) using `skills/khmer-reel-video-studio` to render 9:16/16:9 MP4, `thumbnail.png`, `captions.srt`, and `post.txt`.
  3. **Publishing Stage** (`campaign_worker.go`, `platform_adapters.go`): Independent per-destination jobs with AES-256-GCM encrypted credentials, strict idempotency keys, and official API adapters.
  4. **Control & Safety** (`handleEmergencyStopAutomation`): Immediate halt of background worker + auto-gen + active local video job cancellation + SQLite audit logging.

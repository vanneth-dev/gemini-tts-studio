# syntax=docker/dockerfile:1
FROM golang:bookworm AS builder
WORKDIR /src
ENV GOTOOLCHAIN=auto
COPY go.mod ./
COPY cmd ./cmd
COPY internal ./internal
COPY web ./web
RUN --mount=type=cache,target=/go/pkg/mod \
    --mount=type=cache,target=/root/.cache/go-build \
    CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/gemini-tts-studio ./cmd/server

FROM python:3.12-slim-bookworm
RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg sqlite3 tzdata ca-certificates curl \
    && rm -rf /var/lib/apt/lists/* \
    && pip install --no-cache-dir edge-tts

WORKDIR /app
COPY --from=builder /out/gemini-tts-studio /usr/local/bin/gemini-tts-studio

ENV TZ=Asia/Phnom_Penh
ENV TTS_HOST=0.0.0.0
ENV TTS_PORT=8787
ENV TTS_STUDIO_ROOT=/app
ENV TTS_OUTPUT_DIR=/app/studio/audio
ENV TTS_VIDEO_DIR=/app/studio/projects
ENV TTS_MEMORY_PATH=/app/memory.json
ENV STUDIO_DB_PATH=/app/studio/studio.db

EXPOSE 8787

HEALTHCHECK --interval=2s --timeout=2s --start-period=2s --retries=10 \
    CMD curl -fsS http://127.0.0.1:8787/api/config >/dev/null || exit 1

CMD ["/usr/local/bin/gemini-tts-studio"]

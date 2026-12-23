FROM golang:1.24-bookworm AS builder
WORKDIR /src
COPY go.mod ./
COPY main.go ./
COPY internal ./internal
COPY web ./web
RUN CGO_ENABLED=0 GOOS=linux go build -o /out/gemini-tts-studio .

FROM python:3.12-slim-bookworm
RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && pip install --no-cache-dir edge-tts

WORKDIR /app
COPY --from=builder /out/gemini-tts-studio /usr/local/bin/gemini-tts-studio

ENV TTS_HOST=0.0.0.0
ENV TTS_PORT=8787
EXPOSE 8787

CMD ["/usr/local/bin/gemini-tts-studio"]

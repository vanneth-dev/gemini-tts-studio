#!/usr/bin/env python3
"""Real speech-to-text word-level caption aligner for Khmer + English voiceovers.

Prevents voiceover-faster-than-CC drift by measuring real spoken word timestamps
from audio instead of guessing timestamps or splitting by character count.

Engine priority (--engine auto):
  1. gemini  — Gemini multimodal audio alignment (chunked at silence gaps <= 45s)
  2. whisper — Local OpenAI Whisper (.venv/bin/whisper --word_timestamps True)
  3. vtt     — Native edge-tts WebVTT (--vtt assets/subtitles/edge.vtt)
"""
from __future__ import annotations

import argparse
import base64
import json
import math
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request
import wave

import numpy as np

SR = 16000
HOP_MS = 20
HOP_SAMPLES = SR * HOP_MS // 1000  # 320 samples (20 ms)
KHMER_COENG = "\u17d2"
DEFAULT_GEMINI_MODEL = "gemini-3-flash-preview"
GEMINI_FALLBACK_MODELS = ("gemini-3-flash-preview", "gemini-3.5-flash-lite", "gemini-flash-latest")


def is_khmer_combining(ch: str) -> bool:
    cp = ord(ch)
    return cp == 0x17D2 or (0x17B6 <= cp <= 0x17D3) or cp == 0x17DD


def has_broken_khmer_boundary(token: str) -> bool:
    if not token:
        return True
    return is_khmer_combining(token[0]) or token[-1] == KHMER_COENG


def merge_broken_khmer_words(words: list[dict]) -> list[dict]:
    """Ensure no word token starts with a Khmer vowel/coeng or ends with coeng."""
    out: list[dict] = []
    for w in words:
        text = w["text"].strip()
        if not text:
            continue
        item = {"text": text, "startSec": float(w["startSec"]), "endSec": float(w["endSec"])}
        if out and (is_khmer_combining(text[0]) or out[-1]["text"].endswith(KHMER_COENG)):
            out[-1]["text"] += text
            out[-1]["endSec"] = max(out[-1]["endSec"], item["endSec"])
        else:
            out.append(item)
    return out


def decode_mono_16k(audio_path: Path) -> np.ndarray:
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=True) as tmp:
        subprocess.run(
            [
                "ffmpeg", "-y", "-v", "error",
                "-i", str(audio_path),
                "-ac", "1", "-ar", str(SR), "-sample_fmt", "s16",
                tmp.name,
            ],
            check=True,
        )
        with wave.open(tmp.name, "rb") as wf:
            frames = wf.readframes(wf.getnframes())
            return np.frombuffer(frames, dtype=np.int16).astype(np.float32) / 32768.0


def write_wav_slice(samples: np.ndarray, start_sec: float, end_sec: float, out_path: Path) -> None:
    s0 = max(0, round(start_sec * SR))
    s1 = min(len(samples), round(end_sec * SR))
    pcm = np.clip(samples[s0:s1] * 32767.0, -32768, 32767).astype(np.int16)
    with wave.open(str(out_path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())


def speech_envelope(samples: np.ndarray) -> tuple[np.ndarray, float]:
    win = int(SR * 0.040)
    n = max(1, int(math.ceil(len(samples) / HOP_SAMPLES)))
    rms = np.zeros(n, dtype=np.float32)
    for i in range(n):
        s = i * HOP_SAMPLES
        chunk = samples[s : s + win]
        if len(chunk) > 0:
            rms[i] = float(np.sqrt(np.mean(chunk * chunk) + 1e-12))
    p95 = float(np.percentile(rms, 95)) if len(rms) else 1.0
    p10 = float(np.percentile(rms, 10)) if len(rms) else 0.0
    thresh = p10 + max(0.08 * (p95 - p10), 0.004)
    return rms, thresh


def voiced_islands(samples: np.ndarray, thresh: float) -> list[tuple[float, float]]:
    n_frames = len(samples) // HOP_SAMPLES
    if n_frames <= 0:
        return []
    power = np.add.reduceat(samples[: n_frames * HOP_SAMPLES] ** 2, np.arange(0, n_frames * HOP_SAMPLES, HOP_SAMPLES))
    voiced = power > (HOP_SAMPLES * thresh ** 2)
    islands: list[tuple[float, float]] = []
    i = 0
    while i < n_frames:
        if voiced[i]:
            start = i
            end = i
            j = i + 1
            while j < n_frames:
                if voiced[j]:
                    if j - end <= 5:  # <= 100ms gap inside same phrase
                        end = j
                    else:
                        break
                j += 1
            islands.append((round(start * 0.02, 3), round((end + 1) * 0.02, 3)))
            i = end + 1
        else:
            i += 1
    return islands


def plan_chunks(duration_sec: float, islands: list[tuple[float, float]], max_chunk_sec: float = 45.0) -> list[tuple[float, float]]:
    """Split long audio at real silence gaps (<= max_chunk_sec) to prevent timestamp drift."""
    if duration_sec <= max_chunk_sec or not islands:
        return [(0.0, duration_sec)]

    chunks: list[tuple[float, float]] = []
    chunk_start = 0.0
    last_safe_cut = 0.0
    for idx in range(len(islands) - 1):
        gap_start = islands[idx][1]
        gap_end = islands[idx + 1][0]
        gap_mid = round((gap_start + gap_end) / 2.0, 3)
        if gap_end - gap_start >= 0.16:
            if gap_mid - chunk_start <= max_chunk_sec:
                last_safe_cut = gap_mid
            else:
                cut = last_safe_cut if last_safe_cut > chunk_start + 5.0 else gap_mid
                chunks.append((chunk_start, cut))
                chunk_start = cut
                last_safe_cut = gap_mid if gap_mid > cut else cut
    if duration_sec - chunk_start > max_chunk_sec and last_safe_cut > chunk_start + 5.0:
        chunks.append((chunk_start, last_safe_cut))
        chunk_start = last_safe_cut
    if chunk_start < duration_sec:
        chunks.append((chunk_start, duration_sec))
    return chunks


def load_gemini_keys() -> list[str]:
    keys: list[str] = []
    for name in ("GEMINI_API_KEY", "GEMINI_API_KEY_2"):
        val = os.environ.get(name, "").strip()
        if val and not val.startswith("your_"):
            keys.append(val)
    if keys:
        return keys
    # Search upward for .env without printing secret values
    cur = Path.cwd().resolve()
    for parent in [cur, *cur.parents]:
        env_file = parent / ".env"
        if env_file.is_file():
            for line in env_file.read_text(encoding="utf-8", errors="ignore").splitlines():
                line = line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                k, v = line.split("=", 1)
                k = k.strip()
                v = v.strip().strip('"').strip("'")
                if k in ("GEMINI_API_KEY", "GEMINI_API_KEY_2") and v and not v.startswith("your_"):
                    keys.append(v)
            if keys:
                break
    return keys


def call_gemini_chunk(
    wav_path: Path,
    chunk_dur: float,
    script_hint: str,
    model: str,
    keys: list[str],
) -> list[dict]:
    audio_b64 = base64.b64encode(wav_path.read_bytes()).decode("ascii")
    hint_block = (
        f"\nReference script for exact Khmer/English spelling (align ONLY the portion actually spoken in this {chunk_dur:.2f}s clip):\n"
        f"{script_hint}\n"
        if script_hint
        else ""
    )
    prompt = (
        f"You are a precision speech-to-text forced aligner for Khmer + English tech voiceover.\n"
        f"Listen carefully to this {chunk_dur:.2f}-second audio clip and return EXACT spoken timestamps in seconds "
        f"(relative to 0.000 at the start of this clip, up to {chunk_dur:.3f}).\n"
        "Rules:\n"
        "1. Return ONLY JSON: {\"words\": [{\"text\": \"...\", \"startSec\": 0.12, \"endSec\": 0.45}]}.\n"
        "2. Every spoken word or short Khmer phrase (1-3 words) must match the EXACT moment it is spoken in the audio.\n"
        "3. Never guess evenly spaced times. Leave real gaps during pauses/silence.\n"
        "4. Never split a Khmer word mid-cluster (never break subscripts '្' or dependent vowels).\n"
        "5. Keep English tech tokens intact (e.g., C++, RAM, int, double, cout, sizeof, API).\n"
        "6. Strictly increasing startSec < endSec, no overlaps."
        f"{hint_block}"
    )
    payload = {
        "contents": [
            {
                "parts": [
                    {"inline_data": {"mime_type": "audio/wav", "data": audio_b64}},
                    {"text": prompt},
                ]
            }
        ],
        "generationConfig": {
            "temperature": 0.0,
            "responseMimeType": "application/json",
        },
    }
    body = json.dumps(payload).encode("utf-8")
    last_err: Exception | None = None
    models_to_try = [model] + [m for m in GEMINI_FALLBACK_MODELS if m != model]
    for try_model in models_to_try:
        for key in keys:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{try_model}:generateContent?key={key}"
            req = urllib.request.Request(url, data=body, headers={"Content-Type": "application/json"}, method="POST")
            try:
                with urllib.request.urlopen(req, timeout=60) as resp:
                    data = json.loads(resp.read().decode("utf-8"))
                text = data["candidates"][0]["content"]["parts"][0]["text"]
                parsed = json.loads(text)
                raw_words = parsed if isinstance(parsed, list) else (parsed.get("words", []) if isinstance(parsed, dict) else [])
                out = []
                for w in raw_words:
                    if not isinstance(w, dict):
                        continue
                    t = str(w.get("text", "")).strip()
                    if not t:
                        continue
                    s = max(0.0, min(chunk_dur, float(w["startSec"])))
                    e = max(s + 0.04, min(chunk_dur, float(w["endSec"])))
                    out.append({"text": t, "startSec": s, "endSec": e})
                if out:
                    return merge_broken_khmer_words(out)
            except Exception as exc:
                last_err = exc
    raise RuntimeError(f"Gemini audio alignment failed across {models_to_try}: {last_err}")


def align_with_gemini(
    samples: np.ndarray,
    duration_sec: float,
    islands: list[tuple[float, float]],
    script_text: str,
    model: str,
) -> list[dict]:
    keys = load_gemini_keys()
    if not keys:
        raise RuntimeError("No GEMINI_API_KEY found in environment or .env")
    chunks = plan_chunks(duration_sec, islands, max_chunk_sec=45.0)
    all_words: list[dict] = []
    with tempfile.TemporaryDirectory() as tmpdir:
        for idx, (c_start, c_end) in enumerate(chunks):
            wav_path = Path(tmpdir) / f"chunk_{idx:03d}.wav"
            write_wav_slice(samples, c_start, c_end, wav_path)
            chunk_words = call_gemini_chunk(wav_path, c_end - c_start, script_text, model, keys)
            for w in chunk_words:
                all_words.append({
                    "text": w["text"],
                    "startSec": round(c_start + w["startSec"], 3),
                    "endSec": round(c_start + w["endSec"], 3),
                })
    return all_words


def find_whisper_bin() -> str | None:
    cur = Path.cwd().resolve()
    for parent in [cur, *cur.parents]:
        cand = parent / ".venv" / "bin" / "whisper"
        if cand.is_file():
            return str(cand)
    return shutil.which("whisper")


def align_with_whisper(audio_path: Path, language: str, whisper_model: str) -> list[dict]:
    whisper_bin = find_whisper_bin()
    if not whisper_bin:
        raise RuntimeError("whisper CLI not found in .venv/bin or PATH")
    with tempfile.TemporaryDirectory() as tmpdir:
        cmd = [
            whisper_bin, str(audio_path),
            "--model", whisper_model,
            "--word_timestamps", "True",
            "--output_format", "json",
            "--output_dir", tmpdir,
        ]
        if language and language != "auto":
            cmd += ["--language", language]
        subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL)
        out_json = Path(tmpdir) / f"{audio_path.stem}.json"
        data = json.loads(out_json.read_text(encoding="utf-8"))
        words: list[dict] = []
        for seg in data.get("segments", []):
            for w in seg.get("words", []):
                t = str(w.get("word", "")).strip()
                if not t:
                    continue
                words.append({
                    "text": t,
                    "startSec": round(float(w["start"]), 3),
                    "endSec": round(float(w["end"]), 3),
                })
        return merge_broken_khmer_words(words)


def parse_vtt_ts(ts: str) -> float:
    parts = ts.strip().replace(",", ".").split(":")
    if len(parts) == 3:
        return int(parts[0]) * 3600 + int(parts[1]) * 60 + float(parts[2])
    if len(parts) == 2:
        return int(parts[0]) * 60 + float(parts[1])
    return float(parts[0])


def align_with_vtt(vtt_path: Path) -> list[dict]:
    if not vtt_path or not vtt_path.is_file():
        raise RuntimeError(f"VTT file not found: {vtt_path}")
    raw = vtt_path.read_text(encoding="utf-8-sig")
    words: list[dict] = []
    pattern = re.compile(r"(\d{1,2}:\d{2}:\d{2}[.,]\d{3}|\d{2}:\d{2}[.,]\d{3})\s*-->\s*(\d{1,2}:\d{2}:\d{2}[.,]\d{3}|\d{2}:\d{2}[.,]\d{3})")
    blocks = re.split(r"\r?\n\s*\r?\n", raw.strip())
    for blk in blocks:
        lines = [ln.strip() for ln in blk.splitlines() if ln.strip()]
        if not lines:
            continue
        m = None
        text_lines = []
        for ln in lines:
            if m is None:
                m = pattern.search(ln)
            else:
                text_lines.append(ln)
        if not m or not text_lines:
            continue
        s, e = parse_vtt_ts(m.group(1)), parse_vtt_ts(m.group(2))
        text = re.sub(r"<[^>]+>", "", " ".join(text_lines)).strip()
        if text and e > s:
            words.append({"text": text, "startSec": round(s, 3), "endSec": round(e, 3)})
    return merge_broken_khmer_words(words)


def word_has_valid_energy(samples: np.ndarray, thresh: float, ws: float, we: float) -> bool:
    chunk = samples[round(ws * SR) : round(we * SR)]
    if len(chunk) < HOP_SAMPLES:
        return False
    power = np.add.reduceat(chunk ** 2, np.arange(0, len(chunk), HOP_SAMPLES))
    voiced = np.flatnonzero(power > HOP_SAMPLES * thresh ** 2)
    return bool(len(voiced) and voiced[0] <= 2 and len(power) - 1 - voiced[-1] <= 2 and not np.any(np.diff(voiced) > 6))


def refine_words_to_audio(
    raw_words: list[dict],
    samples: np.ndarray,
    rms: np.ndarray,
    thresh: float,
    islands: list[tuple[float, float]],
    fps: int,
    duration_sec: float,
) -> list[dict]:
    """Snap ASR word boundaries to real voice energy edges (max +-120ms) and guarantee verify_sync invariants."""
    if not raw_words or not islands:
        raise RuntimeError("No words or no audible speech found")

    words = merge_broken_khmer_words(raw_words)
    # Sort and clamp to [0, duration_sec]
    words.sort(key=lambda w: (w["startSec"], w["endSec"]))
    min_step = round(max(0.04, 1.0 / fps + 0.005), 3)

    # Assign each word to its nearest real voiced island and clamp inside voiced bounds
    refined: list[dict] = []
    for w in words:
        ws = max(0.0, min(duration_sec - min_step, float(w["startSec"])))
        we = max(ws + min_step, min(duration_sec, float(w["endSec"])))
        # Find nearest island overlapping or within 120ms
        best_isl = min(islands, key=lambda isl: 0.0 if (isl[0] <= we and isl[1] >= ws) else min(abs(isl[0] - we), abs(isl[1] - ws)))
        if abs(ws - best_isl[0]) <= 0.12 or ws < best_isl[0]:
            ws = max(ws, best_isl[0]) if ws < best_isl[0] else best_isl[0] if abs(ws - best_isl[0]) <= 0.06 else ws
        if abs(we - best_isl[1]) <= 0.12 or we > best_isl[1]:
            we = min(we, best_isl[1]) if we > best_isl[1] else best_isl[1] if abs(we - best_isl[1]) <= 0.06 else we
        if we <= ws + 0.035:
            we = min(best_isl[1], ws + min_step)
        if refined and ws < refined[-1]["endSec"]:
            ws = refined[-1]["endSec"]
            if we <= ws + 0.035:
                # Merge tiny collided token into previous word
                refined[-1]["text"] = f"{refined[-1]['text']} {w['text']}"
                refined[-1]["endSec"] = max(refined[-1]["endSec"], min(best_isl[1], we))
                continue
        refined.append({"text": w["text"], "startSec": round(ws, 3), "endSec": round(we, 3)})

    # Ensure first/last speech onset match verify_sync (<= 60ms)
    active_idxs = np.where(rms > thresh)[0]
    first_speech = round(float(active_idxs[0] * HOP_MS / 1000.0), 3)
    last_speech = round(float((active_idxs[-1] + 1) * HOP_MS / 1000.0), 3)
    refined[0]["startSec"] = first_speech
    if refined[0]["endSec"] <= first_speech + min_step:
        refined[0]["endSec"] = round(min(duration_sec, first_speech + min_step), 3)
    refined[-1]["endSec"] = min(duration_sec, last_speech)
    if refined[-1]["startSec"] >= refined[-1]["endSec"] - min_step:
        refined[-1]["startSec"] = round(max(0.0, refined[-1]["endSec"] - min_step), 3)

    # Merge any word whose slice violates energy continuity into its neighbor
    cleaned: list[dict] = []
    for w in refined:
        ws, we = w["startSec"], w["endSec"]
        if math.ceil(ws * fps) >= math.ceil(we * fps) or not word_has_valid_energy(samples, thresh, ws, we):
            if cleaned and word_has_valid_energy(samples, thresh, cleaned[-1]["startSec"], we):
                cleaned[-1]["text"] = f"{cleaned[-1]['text']} {w['text']}"
                cleaned[-1]["endSec"] = we
                continue
        cleaned.append(w)
    return cleaned


def group_words_into_cues(words: list[dict], max_chars: int = 42, pause_gap: float = 0.35) -> list[dict]:
    """Group real word timestamps into short, phone-readable 1-2 line Reels captions."""
    cues: list[dict] = []
    buf: list[dict] = []
    for w in words:
        if buf:
            gap = w["startSec"] - buf[-1]["endSec"]
            cand_text = " ".join(x["text"] for x in buf) + " " + w["text"]
            prev_ends_sent = buf[-1]["text"][-1] in "។!?:"
            if gap >= pause_gap or len(cand_text) > max_chars or prev_ends_sent:
                cues.append({
                    "text": " ".join(x["text"] for x in buf),
                    "startSec": buf[0]["startSec"],
                    "endSec": buf[-1]["endSec"],
                    "words": buf,
                })
                buf = []
        buf.append(w)
    if buf:
        cues.append({
            "text": " ".join(x["text"] for x in buf),
            "startSec": buf[0]["startSec"],
            "endSec": buf[-1]["endSec"],
            "words": buf,
        })
    return cues


def format_srt_ts(sec: float) -> str:
    minutes, ms = divmod(round(sec * 1000), 60000)
    hours, minutes = divmod(minutes, 60)
    return f"{hours:02}:{minutes:02}:{ms // 1000:02},{ms % 1000:03}"


def write_srt(captions: list[dict], path: Path) -> None:
    blocks = [
        f"{i}\n{format_srt_ts(c['startSec'])} --> {format_srt_ts(c['endSec'])}\n{c['text']}"
        for i, c in enumerate(captions, 1)
    ]
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("\n\n".join(blocks) + "\n", encoding="utf-8")


def main() -> int:
    ap = argparse.ArgumentParser(description="Real speech-to-text word aligner for timings.json and SRT.")
    ap.add_argument("--audio", required=True, type=Path, help="Locked voiceover audio (e.g. assets/audio/voice.wav)")
    ap.add_argument("--script", type=Path, help="Optional spoken script (assets/script.txt) for exact spelling")
    ap.add_argument("--vtt", type=Path, help="Optional edge-tts .vtt file for vtt fallback")
    ap.add_argument("--engine", choices=("auto", "gemini", "whisper", "vtt"), default="auto")
    ap.add_argument("--gemini-model", default=DEFAULT_GEMINI_MODEL)
    ap.add_argument("--whisper-model", default="small")
    ap.add_argument("--language", default="km", help="Whisper language code (default: km)")
    ap.add_argument("--fps", type=int, default=30, choices=(30, 60))
    ap.add_argument("--max-chars", type=int, default=42, help="Max characters per caption cue")
    ap.add_argument("--out-timings", type=Path, default=Path("timings.json"))
    ap.add_argument("--write-srt", type=Path, help="Optional output .srt path")
    ap.add_argument("--merge-timings", action="store_true", help="Preserve existing scenes[] and animations[] in --out-timings")
    args = ap.parse_args()

    if not args.audio.is_file():
        raise SystemExit(f"Missing audio file: {args.audio}")

    script_text = args.script.read_text(encoding="utf-8").strip() if (args.script and args.script.is_file()) else ""
    samples = decode_mono_16k(args.audio)
    duration_sec = round(len(samples) / float(SR), 6)
    total_frames = math.ceil(duration_sec * args.fps)
    rms, thresh = speech_envelope(samples)
    islands = voiced_islands(samples, thresh)

    order = [args.engine] if args.engine != "auto" else ["gemini", "whisper", "vtt"]
    used_engine = None
    raw_words: list[dict] = []
    errors: list[str] = []

    for eng in order:
        try:
            if eng == "gemini":
                raw_words = align_with_gemini(samples, duration_sec, islands, script_text, args.gemini_model)
            elif eng == "whisper":
                raw_words = align_with_whisper(args.audio, args.language, args.whisper_model)
            elif eng == "vtt":
                if not args.vtt:
                    raise RuntimeError("--vtt path not provided")
                raw_words = align_with_vtt(args.vtt)
            if raw_words:
                used_engine = eng
                break
        except Exception as exc:
            errors.append(f"{eng}: {exc}")

    if not used_engine or not raw_words:
        raise SystemExit("All alignment engines failed:\n  " + "\n  ".join(errors))

    words = refine_words_to_audio(raw_words, samples, rms, thresh, islands, args.fps, duration_sec)
    captions = group_words_into_cues(words, max_chars=args.max_chars)

    if args.merge_timings and args.out_timings.is_file():
        timings = json.loads(args.out_timings.read_text(encoding="utf-8"))
    else:
        timings = {
            "scenes": [{"startSec": 0.0, "endSec": duration_sec}],
            "animations": [],
        }

    timings["fps"] = args.fps
    timings["durationSec"] = duration_sec
    timings["totalFrames"] = total_frames
    timings["alignmentEngine"] = used_engine
    timings["captions"] = captions

    args.out_timings.parent.mkdir(parents=True, exist_ok=True)
    args.out_timings.write_text(json.dumps(timings, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    if args.write_srt:
        write_srt(captions, args.write_srt)

    print(
        f"Aligned {len(words)} words into {len(captions)} cues using [{used_engine}] "
        f"(duration={duration_sec:.3f}s, frames={total_frames}) -> {args.out_timings}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

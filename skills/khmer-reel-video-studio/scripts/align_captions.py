#!/usr/bin/env python3
"""Acoustic Clause-Locked word-level caption aligner for Khmer + English voiceovers.

Prevents voiceover-faster-than-CC drift by:
  1. Splitting audio at real silence gaps (>= 0.34s) into short 1-8s acoustic segments [s0, s1].
  2. Transcribing each short segment in parallel via Gemini (never asking an LLM to guess
     timestamps across 30-45s chunks, which causes 3-5s intra-chunk drift).
  3. Hard-locking every clause strictly inside its real [s0, s1] acoustic window (never
     shifting words across silence boundaries).
  4. Timing words inside each short clause using vp-exact voiced sub-islands (bridging
     gaps <= 5 frames / 100ms) + Khmer/English spoken_syllable_weight + Khmer-safe
     zero-space splitting so verify_sync.py passes with 0 errors and zero drift.

Engine priority (--engine auto):
  1. gemini  — Acoustic Clause-Locked Gemini transcription + waveform lock
  2. whisper — Local OpenAI Whisper (.venv/bin/whisper --word_timestamps True)
  3. vtt     — Native edge-tts WebVTT (--vtt assets/subtitles/edge.vtt)
"""
from __future__ import annotations

import argparse
import base64
from concurrent.futures import ThreadPoolExecutor
import json
import math
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import time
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


def spoken_syllable_weight(token: str) -> float:
    """Estimate spoken syllable weight for Khmer + English + code tokens (NOT raw UTF-8 char length)."""
    t = token.strip()
    special = {
        "C++": 3.0, "int": 1.0, "cout": 1.5, "<<": 0.5, ">>": 0.5, "=": 1.0, "[]": 2.0,
        "->": 1.0, "for": 1.0, "Loop": 1.0, "RAM": 1.0, "CPU": 3.0, "GPU": 3.0, "API": 3.0,
        "Array": 2.0, "Arrays": 2.0, "vector": 2.0, "Variable": 3.0, "Error": 2.0,
        "Pointers": 2.0, "Comment": 2.0, "Save": 1.0, "#include": 3.0,
    }
    if t in special:
        return special[t]
    syl = 0.0
    prev_coeng = False
    for ch in t:
        cp = ord(ch)
        if cp == 0x17D2:
            prev_coeng = True
            continue
        if 0x1780 <= cp <= 0x17B3:
            if not prev_coeng:
                syl += 1.0
            prev_coeng = False
        else:
            prev_coeng = False
    for aw in re.findall(r"[A-Za-z]+|\d+", t):
        if aw.isdigit():
            syl += max(1.0, len(aw) * 0.8)
        else:
            syl += max(1.0, len(re.findall(r"[aeiouyAEIOUY]+", aw)))
    return max(1.0, syl)


def khmer_safe_split(tok: str) -> tuple[str, str] | None:
    """Split a long Khmer or code token into two valid halves without breaking Khmer clusters."""
    for ch in ("[", "(", "."):
        idx = tok.find(ch)
        if 0 < idx < len(tok) - 1:
            return tok[:idx], tok[idx:]
    cands = []
    for i in range(1, len(tok)):
        cp = ord(tok[i])
        prev_cp = ord(tok[i - 1])
        if prev_cp == 0x17D2 or cp == 0x17D2 or (0x17B6 <= cp <= 0x17D3) or cp == 0x17DD:
            continue
        if tok[i] in "?!.,;:)}]":
            continue
        cands.append(i)
    if not cands:
        return None
    mid = len(tok) / 2.0
    best = min(cands, key=lambda x: abs(x - mid))
    return tok[:best], tok[best:]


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
                    if j - end <= 5:  # <= 100ms gap inside same sub-island
                        end = j
                    else:
                        break
                j += 1
            islands.append((round(start * 0.02, 3), round((end + 1) * 0.02, 3)))
            i = end + 1
        else:
            i += 1
    return islands


def detect_acoustic_clauses(
    samples: np.ndarray,
    rms: np.ndarray,
    thresh: float,
    min_silence_sec: float = 0.34,
    max_clause_sec: float = 9.0,
) -> list[tuple[float, float]]:
    """Split narration at real silence gaps (>= min_silence_sec) into short 1-8s acoustic clauses."""
    n_frames = len(samples) // HOP_SAMPLES
    if n_frames <= 0:
        return []
    power = np.add.reduceat(samples[: n_frames * HOP_SAMPLES] ** 2, np.arange(0, n_frames * HOP_SAMPLES, HOP_SAMPLES))
    active = (power > (HOP_SAMPLES * thresh ** 2)) | (rms[:n_frames] > thresh)

    def split_with_gap(frame_a: int, frame_b: int, gap_frames: int) -> list[tuple[int, int]]:
        sub = active[frame_a:frame_b].copy()
        i = 0
        while i < len(sub):
            if not sub[i]:
                j = i
                while j < len(sub) and not sub[j]:
                    j += 1
                if i > 0 and j < len(sub) and (j - i) < gap_frames:
                    sub[i:j] = True
                i = j
            else:
                i += 1
        out: list[tuple[int, int]] = []
        i = 0
        while i < len(sub):
            if sub[i]:
                j = i
                while j < len(sub) and sub[j]:
                    j += 1
                if j - i >= 4:  # >= 80ms real speech
                    out.append((frame_a + i, frame_a + j))
                i = j
            else:
                i += 1
        return out

    raw = split_with_gap(0, n_frames, int(round(min_silence_sec * 50)))
    refined: list[tuple[int, int]] = []
    for fa, fb in raw:
        if (fb - fa) * 0.02 > max_clause_sec:
            sub_segs = split_with_gap(fa, fb, int(round(0.22 * 50)))
            refined.extend(sub_segs if sub_segs else [(fa, fb)])
        else:
            refined.append((fa, fb))
    dur = len(samples) / float(SR)
    return [(round(fa * 0.02, 3), round(min(dur, fb * 0.02), 3)) for fa, fb in refined]


def sub_islands_in_range(
    samples: np.ndarray,
    thresh: float,
    s0: float,
    s1: float,
    dur: float,
) -> list[tuple[float, float]]:
    """Find exact voiced sub-islands using verify_sync power threshold: bridge vp gaps <= 5 frames (np.diff <= 6)."""
    fa = max(0, int(round(s0 * 50)))
    fb = min(len(samples) // HOP_SAMPLES, int(round(s1 * 50)))
    if fb <= fa:
        return [(s0, s1)]
    sub = samples[fa * HOP_SAMPLES : fb * HOP_SAMPLES].reshape(fb - fa, HOP_SAMPLES)
    vp = (sub ** 2).sum(axis=1) > (HOP_SAMPLES * thresh ** 2)
    vc = vp.copy()
    i = 0
    while i < len(vc):
        if not vc[i]:
            j = i
            while j < len(vc) and not vc[j]:
                j += 1
            if i > 0 and j < len(vc) and (j - i) <= 5:
                vc[i:j] = True
            i = j
        else:
            i += 1
    out: list[tuple[float, float]] = []
    i = 0
    while i < len(vc):
        if vc[i]:
            j = i
            while j < len(vc) and vc[j]:
                j += 1
            sv = np.flatnonzero(vp[i:j])
            if len(sv):
                a = round((fa + i + int(sv[0])) * 0.02, 3)
                b = round(min(dur, (fa + i + int(sv[-1]) + 1) * 0.02), 3)
                if b - a >= 0.04:
                    out.append((a, b))
            i = j
        else:
            i += 1
    return out or [(s0, s1)]


def word_has_valid_energy(samples: np.ndarray, thresh: float, ws: float, we: float) -> bool:
    chunk = samples[round(ws * SR) : round(we * SR)]
    if len(chunk) < HOP_SAMPLES:
        return False
    power = np.add.reduceat(chunk ** 2, np.arange(0, len(chunk), HOP_SAMPLES))
    voiced = np.flatnonzero(power > HOP_SAMPLES * thresh ** 2)
    return bool(len(voiced) and voiced[0] <= 2 and len(power) - 1 - voiced[-1] <= 2 and not np.any(np.diff(voiced) > 6))


def align_clause_words(
    samples: np.ndarray,
    thresh: float,
    s0: float,
    s1: float,
    text: str,
    fps: int,
    dur: float,
) -> list[dict]:
    """Align words strictly inside [s0, s1] using vp-exact sub-islands and spoken_syllable_weight."""
    tokens: list[tuple[str, str]] = [(t, " " if idx > 0 else "") for idx, t in enumerate(text.split()) if t.strip()]
    if not tokens:
        return []
    sub_isl = sub_islands_in_range(samples, thresh, s0, s1, dur)

    while len(sub_isl) > len(tokens):
        best_idx = max(range(len(tokens)), key=lambda i: spoken_syllable_weight(tokens[i][0]) + len(tokens[i][0]) * 0.1)
        tok_txt, tok_join = tokens[best_idx]
        sp = khmer_safe_split(tok_txt)
        if sp:
            tokens[best_idx : best_idx + 1] = [(sp[0], tok_join), (sp[1], "")]
        else:
            gaps = [sub_isl[k + 1][0] - sub_isl[k][1] for k in range(len(sub_isl) - 1)]
            mi = int(np.argmin(gaps))
            sub_isl[mi] = (sub_isl[mi][0], sub_isl[mi + 1][1])
            sub_isl.pop(mi + 1)

    n_isl = len(sub_isl)
    n_tok = len(tokens)
    isl_durs = [max(0.04, b - a) for a, b in sub_isl]
    tot_d = sum(isl_durs)

    counts = [1] * n_isl
    rem = n_tok - n_isl
    if rem > 0:
        raw = [rem * (d / tot_d) for d in isl_durs]
        floors = [int(math.floor(x)) for x in raw]
        for k in range(n_isl):
            counts[k] += floors[k]
        left = rem - sum(floors)
        for k in sorted(range(n_isl), key=lambda x: raw[x] - floors[x], reverse=True)[:left]:
            counts[k] += 1

    words: list[dict] = []
    ti = 0
    for (ia, ib), cnt in zip(sub_isl, counts):
        grp = tokens[ti : ti + cnt]
        ti += cnt
        weights = [spoken_syllable_weight(tok) for tok, _ in grp]
        fa = int(round(ia * 50))
        fb = int(round(ib * 50))
        pos = fa
        for k, (tok, tjoin) in enumerate(grp):
            if k == len(grp) - 1:
                nxt = fb
            else:
                rem_g = len(grp) - 1 - k
                avail_w = sum(weights[k:])
                step = max(2, int(round((fb - pos) * (weights[k] / avail_w))))
                nxt = min(fb - rem_g * 2, pos + step)
                for d in (0, 1, -1, 2, -2):
                    cand = nxt + d
                    if pos + 2 <= cand <= fb - rem_g * 2:
                        c0, c1 = max(0, (cand - 1) * HOP_SAMPLES), min(len(samples), cand * HOP_SAMPLES)
                        if c1 > c0 and float(np.sum(samples[c0:c1] ** 2)) > HOP_SAMPLES * thresh ** 2:
                            nxt = cand
                            break
            ws = round(pos * 0.02, 3)
            we = round(min(dur, nxt * 0.02), 3)
            if math.ceil(ws * fps) >= math.ceil(we * fps):
                we = round(min(dur, ws + 0.04), 3)
            if not word_has_valid_energy(samples, thresh, ws, we):
                chunk = samples[round(ws * SR) : round(we * SR)]
                if len(chunk) >= HOP_SAMPLES:
                    pw = np.add.reduceat(chunk ** 2, np.arange(0, len(chunk), HOP_SAMPLES))
                    vo = np.flatnonzero(pw > HOP_SAMPLES * thresh ** 2)
                    if len(vo):
                        splits = np.where(np.diff(vo) > 6)[0]
                        runs = []
                        prev = 0
                        for sp_i in splits:
                            runs.append((int(vo[prev]), int(vo[sp_i])))
                            prev = sp_i + 1
                        runs.append((int(vo[prev]), int(vo[-1])))
                        ba, bb = max(runs, key=lambda r: r[1] - r[0])
                        ws = round(ws + ba * 0.02, 3)
                        we = round(min(dur, ws + (bb - ba + 1) * 0.02), 3)
                        if math.ceil(ws * fps) >= math.ceil(we * fps):
                            we = round(min(dur, ws + 0.04), 3)
            if words and not word_has_valid_energy(samples, thresh, ws, we):
                # Merge tiny/unvoiced token into previous word inside the SAME sub-island (never cross silence)
                cand_e = max(words[-1]["endSec"], we)
                if word_has_valid_energy(samples, thresh, words[-1]["startSec"], cand_e):
                    words[-1]["text"] = words[-1]["text"] + tjoin + tok
                    words[-1]["endSec"] = cand_e
                    pos = nxt
                    continue
            words.append({"text": tok, "startSec": ws, "endSec": we, "_join": tjoin})
            pos = nxt
    return words


def load_gemini_keys() -> list[str]:
    keys: list[str] = []
    for name in ("GEMINI_API_KEY", "GEMINI_API_KEY_2"):
        val = os.environ.get(name, "").strip()
        if val and not val.startswith("your_"):
            keys.append(val)
    if keys:
        return keys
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


def call_gemini_json(parts: list[dict], model: str, keys: list[str], timeout: int = 60) -> dict | list:
    payload = {
        "contents": [{"parts": parts}],
        "generationConfig": {"temperature": 0.0, "responseMimeType": "application/json"},
    }
    body = json.dumps(payload).encode("utf-8")
    last_err: Exception | None = None
    models_to_try = [model] + [m for m in GEMINI_FALLBACK_MODELS if m != model]
    for try_model in models_to_try:
        for attempt in range(3):
            for key in keys:
                url = f"https://generativelanguage.googleapis.com/v1beta/models/{try_model}:generateContent?key={key}"
                req = urllib.request.Request(url, data=body, headers={"Content-Type": "application/json"}, method="POST")
                try:
                    with urllib.request.urlopen(req, timeout=timeout) as resp:
                        data = json.loads(resp.read().decode("utf-8"))
                    return json.loads(data["candidates"][0]["content"]["parts"][0]["text"])
                except urllib.error.HTTPError as exc:
                    last_err = exc
                    if exc.code in (429, 500, 502, 503, 504):
                        continue
                    break
                except Exception as exc:
                    last_err = exc
            if isinstance(last_err, urllib.error.HTTPError) and last_err.code in (429, 500, 502, 503, 504):
                time.sleep(2.0 * (attempt + 1))
            else:
                break
    raise RuntimeError(f"Gemini call failed across {models_to_try}: {last_err}")


def transcribe_segment_batch(
    batch: list[tuple[int, Path]],
    model: str,
    keys: list[str],
) -> dict[int, str]:
    """Transcribe a batch of up to 10 short pre-cut acoustic clips in ONE Gemini request (10x fewer RPM, zero drift)."""
    parts: list[dict] = []
    idx_list = [idx for idx, _ in batch]
    parts.append({
        "text": (
            f"You will hear {len(batch)} short audio clips labeled with their exact segment index.\n"
            "Transcribe ONLY the exact Khmer and English words spoken in each clip.\n"
            f'Return JSON: {{"items": [{{"idx": {idx_list[0]}, "text": "..."}}, ...]}} '
            f"with EXACTLY {len(batch)} items in order {idx_list}. No timestamps, no explanations."
        )
    })
    for idx, wav_path in batch:
        parts.append({"text": f"Segment {idx}:"})
        parts.append({
            "inline_data": {
                "mime_type": "audio/wav",
                "data": base64.b64encode(wav_path.read_bytes()).decode("ascii"),
            }
        })
    parsed = call_gemini_json(parts, model=model, keys=keys, timeout=75)
    items = parsed.get("items", []) if isinstance(parsed, dict) else (parsed if isinstance(parsed, list) else [])
    out: dict[int, str] = {}
    for pos, (idx, _) in enumerate(batch):
        if pos < len(items) and isinstance(items[pos], dict):
            out[idx] = str(items[pos].get("text", "")).strip()
        else:
            out[idx] = ""
    return out


def map_script_to_acoustic_segments(
    segments: list[dict],
    script_text: str,
    model: str,
    keys: list[str],
) -> list[dict]:
    """Map exact official script spelling 1-to-1 onto the N acoustic segments without dropping or reordering."""
    if not script_text.strip():
        return segments
    seg_lines = "\n".join(
        f"{i}: [{s['startSec']:.2f}-{s['endSec']:.2f}s, dur={s['endSec']-s['startSec']:.2f}s] {s['text']}"
        for i, s in enumerate(segments)
    )
    prompt = (
        "You are aligning an official Khmer+English narration script onto exact pre-measured acoustic audio segments.\n"
        f"There are EXACTLY {len(segments)} segments (index 0 to {len(segments)-1}).\n"
        "For EACH segment index, output the exact matching substring from the Official Script that was spoken during that segment.\n"
        "Rules:\n"
        f"1. Return JSON: {{\"clauses\": [{{\"idx\": 0, \"text\": \"...\"}}, ...]}} with EXACTLY {len(segments)} items in order 0..{len(segments)-1}.\n"
        "2. Preserve exact spelling, Khmer numerals, and English code tokens from the Official Script.\n"
        "3. Every segment MUST be non-empty and match what is heard in that segment's rough transcript.\n"
        "4. NEVER duplicate or skip sentences. Strictly monotonic order.\n"
        "5. STRICT DURATION MATCH: A short segment (e.g. dur=0.30s) can ONLY hold 1-2 short words matching its rough ASR text — NEVER cram a full sentence into a short segment.\n\n"
        f"=== OFFICIAL SCRIPT ===\n{script_text}\n\n"
        f"=== ACOUSTIC SEGMENTS (exact timestamps + rough ASR) ===\n{seg_lines}\n"
    )
    parsed = call_gemini_json([{"text": prompt}], model=model, keys=keys, timeout=60)
    clauses = parsed.get("clauses", []) if isinstance(parsed, dict) else (parsed if isinstance(parsed, list) else [])
    if len(clauses) == len(segments) and all(str(c.get("text", "")).strip() for c in clauses):
        out = []
        for seg, c in zip(segments, clauses):
            out.append({
                "startSec": seg["startSec"],
                "endSec": seg["endSec"],
                "text": str(c["text"]).strip(),
            })
        return out
    return segments


def align_with_gemini_clauses(
    samples: np.ndarray,
    rms: np.ndarray,
    thresh: float,
    duration_sec: float,
    script_text: str,
    model: str,
    fps: int,
    max_chars: int,
) -> list[dict]:
    """Acoustic Clause-Locked alignment: split at real silences, transcribe short clips in parallel, lock words inside each clause."""
    keys = load_gemini_keys()
    if not keys:
        raise RuntimeError("No GEMINI_API_KEY found in environment or .env")

    raw_bounds = detect_acoustic_clauses(samples, rms, thresh, min_silence_sec=0.34, max_clause_sec=9.0)
    if not raw_bounds:
        raise RuntimeError("No audible speech segments detected")

    with tempfile.TemporaryDirectory() as tmpdir:
        wav_paths: list[Path] = []
        for idx, (s0, s1) in enumerate(raw_bounds):
            wp = Path(tmpdir) / f"seg_{idx:03d}.wav"
            write_wav_slice(samples, s0, s1, wp)
            wav_paths.append(wp)

        transcripts: dict[int, str] = {}
        indexed = list(enumerate(wav_paths))
        batches = [indexed[i : i + 10] for i in range(0, len(indexed), 10)]
        with ThreadPoolExecutor(max_workers=3) as pool:
            futs = [pool.submit(transcribe_segment_batch, b, model, keys) for b in batches]
            for fut in futs:
                transcripts.update(fut.result())

    segments = [
        {"startSec": s0, "endSec": s1, "text": transcripts.get(idx, "")}
        for idx, (s0, s1) in enumerate(raw_bounds)
    ]
    if script_text.strip():
        segments = map_script_to_acoustic_segments(segments, script_text, model, keys)

    # Drop any truly empty non-speech noise blip segments
    # Never drop a real voiced segment (>= 100ms); keep non-empty or attach to adjacent clause
    cleaned_segs = []
    for s in segments:
        if s["text"].strip():
            cleaned_segs.append(s)
        elif (s["endSec"] - s["startSec"]) >= 0.10 and cleaned_segs:
            cleaned_segs[-1]["endSec"] = max(cleaned_segs[-1]["endSec"], s["endSec"])
    segments = cleaned_segs
    if not segments:
        raise RuntimeError("Gemini returned empty transcripts for all acoustic segments")

    all_cues: list[dict] = []
    for seg in segments:
        ws = align_clause_words(samples, thresh, seg["startSec"], seg["endSec"], seg["text"], fps, duration_sec)
        if not ws:
            continue

        def join_words(items: list[dict]) -> str:
            return "".join((x.get("_join", " ") if i > 0 else "") + x["text"] for i, x in enumerate(items))

        buf: list[dict] = []
        for w in ws:
            if buf:
                cand = join_words(buf + [w])
                if len(cand) > max_chars and w.get("_join", " ") == " ":
                    all_cues.append({
                        "text": join_words(buf),
                        "startSec": buf[0]["startSec"],
                        "endSec": buf[-1]["endSec"],
                        "words": buf,
                    })
                    buf = []
            buf.append(w)
        if buf:
            all_cues.append({
                "text": join_words(buf),
                "startSec": buf[0]["startSec"],
                "endSec": buf[-1]["endSec"],
                "words": buf,
            })

    # Snap global first/last speech onset to match verify_sync (<= 60ms)
    active_idxs = np.where(rms > thresh)[0]
    first_speech = round(float(active_idxs[0] * HOP_MS / 1000.0), 3)
    last_speech = round(min(duration_sec, float((active_idxs[-1] + 1) * HOP_MS / 1000.0)), 3)
    all_cues[0]["startSec"] = first_speech
    all_cues[0]["words"][0]["startSec"] = first_speech
    all_cues[-1]["endSec"] = last_speech
    all_cues[-1]["words"][-1]["endSec"] = last_speech

    # Enforce strict non-overlap and strip internal _join marker
    prev_e = 0.0
    for c in all_cues:
        for w in c["words"]:
            w.pop("_join", None)
            if w["startSec"] < prev_e:
                w["startSec"] = prev_e
            if math.ceil(w["startSec"] * fps) >= math.ceil(w["endSec"] * fps):
                w["endSec"] = round(min(duration_sec, w["startSec"] + 0.04), 3)
            prev_e = w["endSec"]
        c["startSec"] = c["words"][0]["startSec"]
        c["endSec"] = c["words"][-1]["endSec"]

    return all_cues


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


def refine_words_to_audio(
    raw_words: list[dict],
    samples: np.ndarray,
    rms: np.ndarray,
    thresh: float,
    islands: list[tuple[float, float]],
    fps: int,
    duration_sec: float,
) -> list[dict]:
    """Snap Whisper/VTT word boundaries to real voice energy edges (max +-120ms)."""
    if not raw_words or not islands:
        raise RuntimeError("No words or no audible speech found")

    words = merge_broken_khmer_words(raw_words)
    words.sort(key=lambda w: (w["startSec"], w["endSec"]))
    min_step = round(max(0.04, 1.0 / fps + 0.005), 3)

    refined: list[dict] = []
    for w in words:
        ws = max(0.0, min(duration_sec - min_step, float(w["startSec"])))
        we = max(ws + min_step, min(duration_sec, float(w["endSec"])))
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
                refined[-1]["text"] = f"{refined[-1]['text']} {w['text']}"
                refined[-1]["endSec"] = max(refined[-1]["endSec"], min(best_isl[1], we))
                continue
        refined.append({"text": w["text"], "startSec": round(ws, 3), "endSec": round(we, 3)})

    active_idxs = np.where(rms > thresh)[0]
    first_speech = round(float(active_idxs[0] * HOP_MS / 1000.0), 3)
    last_speech = round(float((active_idxs[-1] + 1) * HOP_MS / 1000.0), 3)
    refined[0]["startSec"] = first_speech
    if refined[0]["endSec"] <= first_speech + min_step:
        refined[0]["endSec"] = round(min(duration_sec, first_speech + min_step), 3)
    refined[-1]["endSec"] = min(duration_sec, last_speech)
    if refined[-1]["startSec"] >= refined[-1]["endSec"] - min_step:
        refined[-1]["startSec"] = round(max(0.0, refined[-1]["endSec"] - min_step), 3)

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


def group_words_into_cues(words: list[dict], max_chars: int = 44, pause_gap: float = 0.35) -> list[dict]:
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
    ap = argparse.ArgumentParser(description="Acoustic Clause-Locked word aligner for timings.json and SRT.")
    ap.add_argument("--audio", required=True, type=Path, help="Locked voiceover audio (e.g. assets/audio/voice.wav)")
    ap.add_argument("--script", type=Path, help="Optional spoken script (assets/script.txt) for exact spelling")
    ap.add_argument("--vtt", type=Path, help="Optional edge-tts .vtt file for vtt fallback")
    ap.add_argument("--engine", choices=("auto", "gemini", "whisper", "vtt"), default="auto")
    ap.add_argument("--gemini-model", default=DEFAULT_GEMINI_MODEL)
    ap.add_argument("--whisper-model", default="small")
    ap.add_argument("--language", default="km", help="Whisper language code (default: km)")
    ap.add_argument("--fps", type=int, default=30, choices=(30, 60))
    ap.add_argument("--max-chars", type=int, default=44, help="Max characters per caption cue")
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
    captions: list[dict] = []
    errors: list[str] = []

    for eng in order:
        try:
            if eng == "gemini":
                captions = align_with_gemini_clauses(
                    samples, rms, thresh, duration_sec, script_text, args.gemini_model, args.fps, args.max_chars
                )
                if captions:
                    used_engine = "gemini-acoustic-clauses"
                    break
            elif eng == "whisper":
                raw_words = align_with_whisper(args.audio, args.language, args.whisper_model)
                if raw_words:
                    words = refine_words_to_audio(raw_words, samples, rms, thresh, islands, args.fps, duration_sec)
                    captions = group_words_into_cues(words, max_chars=args.max_chars)
                    used_engine = "whisper"
                    break
            elif eng == "vtt":
                if not args.vtt:
                    raise RuntimeError("--vtt path not provided")
                raw_words = align_with_vtt(args.vtt)
                if raw_words:
                    words = refine_words_to_audio(raw_words, samples, rms, thresh, islands, args.fps, duration_sec)
                    captions = group_words_into_cues(words, max_chars=args.max_chars)
                    used_engine = "vtt"
                    break
        except Exception as exc:
            errors.append(f"{eng}: {exc}")

    if not used_engine or not captions:
        raise SystemExit("All alignment engines failed:\n  " + "\n  ".join(errors))

    total_words = sum(len(c["words"]) for c in captions)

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
        f"Aligned {total_words} words into {len(captions)} cues using [{used_engine}] "
        f"(duration={duration_sec:.3f}s, frames={total_frames}) -> {args.out_timings}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

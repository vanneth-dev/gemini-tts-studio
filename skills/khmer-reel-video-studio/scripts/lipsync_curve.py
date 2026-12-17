#!/usr/bin/env python3
"""
Generate an ultra-smooth, human-like per-frame lip-sync animation curve (JSON)
from a voiceover audio file (WAV/MP3) using:
  - Speech-vowel bandpass filtering (300Hz-3400Hz via FFmpeg)
  - Asymmetric human attack (45ms) / release (115ms) + syllable coarticulation hold
  - Critically-damped 2nd-order spring physics (C2 continuous, zero jitter/pop)
  - Spectral centroid estimation for O/U lip rounding vs E/I lip widening
  - Smooth 140ms sinusoidal eye-blink curve + organic idle head sway & speech nod

Usage:
  python3 lipsync_curve.py <input_audio> <output_lipsync.json> [--fps 30]
"""

import argparse
import json
import math
import subprocess
import sys
import tempfile
import wave
from pathlib import Path

import numpy as np


def decode_bandpass_mono(audio_path: str, sr: int = 16000) -> np.ndarray:
    """Decode audio to 16kHz mono float32 filtered to the human vowel band (300-3400Hz)."""
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=True) as tmp:
        cmd = [
            "ffmpeg", "-y", "-v", "error",
            "-i", audio_path,
            "-af", "highpass=f=300,lowpass=f=3400",
            "-ac", "1", "-ar", str(sr),
            "-sample_fmt", "s16",
            tmp.name,
        ]
        subprocess.run(cmd, check=True)
        with wave.open(tmp.name, "rb") as wf:
            frames = wf.readframes(wf.getnframes())
            samples = np.frombuffer(frames, dtype=np.int16).astype(np.float32) / 32768.0
    return samples


def generate_lipsync(audio_path: str, fps: int = 30) -> dict:
    sr = 16000
    samples = decode_bandpass_mono(audio_path, sr=sr)
    duration = len(samples) / sr
    n_frames = max(1, int(math.ceil(duration * fps)))
    hop = sr / fps
    win = int(sr * 0.040)  # 40ms analysis window for smooth overlapping energy
    hann = np.hanning(win).astype(np.float32)
    freqs = np.fft.rfftfreq(win, d=1.0 / sr)

    raw_rms = np.zeros(n_frames, dtype=np.float32)
    raw_centroid = np.zeros(n_frames, dtype=np.float32)

    for i in range(n_frames):
        center = int(i * hop)
        start = max(0, center - win // 2)
        end = start + win
        chunk = samples[start:end]
        if len(chunk) < win:
            chunk = np.pad(chunk, (0, win - len(chunk)))
        windowed = chunk * hann
        raw_rms[i] = float(np.sqrt(np.mean(windowed * windowed) + 1e-12))
        mag = np.abs(np.fft.rfft(windowed))
        mag_sum = float(np.sum(mag)) + 1e-9
        raw_centroid[i] = float(np.sum(freqs * mag) / mag_sum)

    # Robust normalization (ignore outlier peaks so normal speech uses full mouth range)
    p95 = float(np.percentile(raw_rms, 95)) if n_frames > 0 else 1.0
    noise_floor = float(np.percentile(raw_rms, 10)) if n_frames > 0 else 0.0
    denom = max(p95 - noise_floor, 1e-5)
    norm = np.clip((raw_rms - noise_floor) / denom, 0.0, 1.0)
    # Soft compression curve for expressive natural syllables
    target_open = np.power(norm, 0.78)

    # Coarticulation hold: prevent brief 1-2 frame snap-shuts inside connected words
    hold_frames = max(1, int(round(0.08 * fps)))
    coart = np.copy(target_open)
    for i in range(n_frames):
        if target_open[i] < 0.08:
            prev_hi = np.max(target_open[max(0, i - hold_frames):i]) if i > 0 else 0.0
            next_hi = np.max(target_open[i + 1:min(n_frames, i + 1 + hold_frames)]) if i + 1 < n_frames else 0.0
            if prev_hi > 0.18 and next_hi > 0.18:
                coart[i] = max(coart[i], 0.12)

    # Asymmetric human attack (45ms) / release (115ms) envelope
    dt = 1.0 / fps
    attack_alpha = 1.0 - math.exp(-dt / 0.045)
    release_alpha = 1.0 - math.exp(-dt / 0.115)
    env = np.zeros(n_frames, dtype=np.float32)
    cur = 0.0
    for i in range(n_frames):
        tgt = float(coart[i])
        alpha = attack_alpha if tgt > cur else release_alpha
        cur += alpha * (tgt - cur)
        env[i] = cur

    # Critically-damped 2nd-order spring physics (C2 continuous, ultra-smooth)
    stiffness = 260.0
    damping = 2.0 * math.sqrt(stiffness) * 0.95  # slightly soft, zero overshoot jitter
    pos = 0.0
    vel = 0.0
    smooth_open = np.zeros(n_frames, dtype=np.float32)
    substeps = 4
    sub_dt = dt / substeps
    for i in range(n_frames):
        tgt = float(env[i])
        for _ in range(substeps):
            acc = stiffness * (tgt - pos) - damping * vel
            vel += acc * sub_dt
            pos += vel * sub_dt
        smooth_open[i] = float(np.clip(pos, 0.0, 1.0))

    # Smooth spectral centroid -> O/U roundness vs E/I wideness
    c_smooth = 1100.0
    roundness = np.zeros(n_frames, dtype=np.float32)
    wideness = np.zeros(n_frames, dtype=np.float32)
    for i in range(n_frames):
        c_smooth += 0.22 * (float(raw_centroid[i]) - c_smooth)
        op = float(smooth_open[i])
        # Low warm vowels (~450-850Hz) -> round O/U; bright vowels (~1400-2600Hz) -> wide E/I
        r = np.clip((900.0 - c_smooth) / 450.0, 0.0, 1.0) * op
        w = np.clip((c_smooth - 1350.0) / 900.0, 0.0, 1.0) * op
        roundness[i] = float(r)
        wideness[i] = float(w)

    # Smooth natural eye blinks (~140ms raised-cosine pulse every 3.4-4.3s)
    blink = np.zeros(n_frames, dtype=np.float32)
    next_blink_t = 2.2
    blink_dur = 0.14
    blink_idx = 0
    while next_blink_t < duration:
        for i in range(n_frames):
            t = i * dt
            if next_blink_t <= t <= next_blink_t + blink_dur:
                u = (t - next_blink_t) / blink_dur
                blink[i] = max(blink[i], float(math.sin(math.pi * u) ** 1.5))
        blink_idx += 1
        # Deterministic natural variation (3.3s, 4.1s, 3.6s, 4.4s)
        next_blink_t += [3.3, 4.1, 3.6, 4.4][blink_idx % 4]

    frames_out = []
    for i in range(n_frames):
        t = i * dt
        op = float(smooth_open[i])
        # Organic multi-sine idle sway + subtle speech-accent nod
        sway_deg = 1.1 * math.sin(2.0 * math.pi * 0.23 * t) + 0.45 * math.sin(2.0 * math.pi * 0.41 * t + 1.2)
        speech_nod_px = op * 2.2 * math.sin(2.0 * math.pi * 2.4 * t)
        breath_px = 1.4 * math.sin(2.0 * math.pi * 0.28 * t)
        frames_out.append({
            "frame": i,
            "sec": round(t, 4),
            "openness": round(op, 4),
            "roundness": round(float(roundness[i]), 4),
            "wideness": round(float(wideness[i]), 4),
            "blink": round(float(blink[i]), 4),
            "jawStretch": round(1.0 + 0.025 * op, 4),
            "headTiltDeg": round(sway_deg + op * 0.6, 3),
            "headBobPx": round(breath_px + speech_nod_px, 2),
        })

    return {
        "fps": fps,
        "durationSec": round(duration, 4),
        "totalFrames": n_frames,
        "frames": frames_out,
    }


def main():
    parser = argparse.ArgumentParser(description="Generate ultra-smooth human lip-sync curve JSON.")
    parser.add_argument("input_audio", help="Path to voiceover audio (WAV/MP3)")
    parser.add_argument("output_json", help="Path to output lipsync.json")
    parser.add_argument("--fps", type=int, default=30, help="Target video FPS (30 or 60)")
    args = parser.parse_args()

    result = generate_lipsync(args.input_audio, fps=args.fps)
    out = Path(args.output_json)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(result, indent=2), encoding="utf-8")
    print(f"Generated ultra-smooth lip-sync curve: {out} ({result['totalFrames']} frames @ {args.fps}fps)")


if __name__ == "__main__":
    main()

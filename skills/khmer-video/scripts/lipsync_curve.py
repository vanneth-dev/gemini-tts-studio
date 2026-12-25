#!/usr/bin/env python3
"""Drive closed, lightly parted and open avatar poses from a dry voice track."""
import argparse
import json
import math
import subprocess
import tempfile
import wave
from pathlib import Path

import numpy as np


def decode_mono_16k(audio_path: str, sr: int = 16000) -> np.ndarray:
    """Decode audio (WAV/MP3/MP4) to 16kHz mono float32."""
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=True) as tmp:
        cmd = [
            "ffmpeg", "-y", "-v", "error",
            "-i", audio_path,
            "-ac", "1", "-ar", str(sr),
            "-sample_fmt", "s16",
            tmp.name,
        ]
        subprocess.run(cmd, check=True)
        with wave.open(tmp.name, "rb") as wf:
            frames = wf.readframes(wf.getnframes())
            samples = np.frombuffer(frames, dtype=np.int16).astype(np.float32) / 32768.0
    return samples


def gaussian_smooth_zero_phase(arr: np.ndarray, sigma_frames: float) -> np.ndarray:
    """Symmetric zero-phase Gaussian smoothing (kills jitter with ZERO timing lag)."""
    if sigma_frames <= 0.25 or len(arr) < 3:
        return arr.astype(np.float32, copy=True)
    radius = max(1, int(math.ceil(3.0 * sigma_frames)))
    x = np.arange(-radius, radius + 1, dtype=np.float32)
    kernel = np.exp(-0.5 * (x / sigma_frames) ** 2)
    kernel /= float(np.sum(kernel))
    padded = np.pad(arr.astype(np.float32), (radius, radius), mode="edge")
    return np.convolve(padded, kernel, mode="valid").astype(np.float32)


def resolve_blend(op: float):
    if op <= 0.01:
        return "avatar_closed", "avatar_closed", 0.0
    if op <= 0.36:
        return "avatar_closed", "avatar_talk_soft", round(op / 0.36, 3)
    return "avatar_talk_soft", "avatar_talk_mid", round(min(1.0, (op - 0.36) / 0.64), 3)


def generate_lipsync(audio_path: str, fps: int = 30) -> dict:
    if fps not in (30, 60):
        raise ValueError("Expected 30 or 60 fps")
    sr = 16000
    samples = decode_mono_16k(audio_path, sr=sr)
    duration = len(samples) / sr
    n_frames = max(1, int(math.ceil(duration * fps)))
    dt = 1.0 / fps
    hop = sr / fps
    win = int(sr * 0.060)  # 60ms syllable-scale window
    lead_samples = int(sr * 0.015)
    hann = np.hanning(win).astype(np.float32)
    freqs = np.fft.rfftfreq(win, d=1.0 / sr)
    vowel_mask = (freqs >= 180.0) & (freqs <= 2400.0)
    round_mask = (freqs >= 180.0) & (freqs <= 850.0)
    wide_mask = (freqs > 850.0) & (freqs <= 2400.0)

    samples = np.pad(samples, (win // 2, win))
    raw_rms = np.zeros(n_frames, dtype=np.float32)
    raw_wide = np.full(n_frames, 0.5, dtype=np.float32)
    for i in range(n_frames):
        start = round(i * hop) + lead_samples
        chunk = samples[start:start + win]
        mag = np.abs(np.fft.rfft(chunk * hann))
        v_mag = mag[vowel_mask]
        raw_rms[i] = float(np.sqrt(np.mean(v_mag * v_mag) + 1e-12))
        e_round = float(np.sum(mag[round_mask] ** 2)) + 1e-9
        e_wide = float(np.sum(mag[wide_mask] ** 2)) + 1e-9
        raw_wide[i] = float(max(0.0, min(1.0, e_wide / (e_round + e_wide))))

    # Normalize voiced frames only, so long pauses cannot inflate quiet breaths.
    active = raw_rms[raw_rms > max(0.01, float(raw_rms.max()) * 0.04)]
    if len(active):
        peak = float(np.percentile(active, 92))
        floor = max(0.01, min(float(np.percentile(raw_rms, 12)), peak * 0.08))
        level = np.clip((raw_rms - floor) / max(peak - floor, 0.01), 0, 1)
        # Zero-phase smoothing kills rapid flapping while preserving Khmer syllable closures.
        smooth_open = gaussian_smooth_zero_phase(level ** 0.68, sigma_frames=0.032 * fps)
        smooth_open[smooth_open < 0.08] = 0
        smooth_wide = gaussian_smooth_zero_phase(raw_wide, sigma_frames=0.040 * fps)
    else:
        smooth_open = np.zeros_like(raw_rms)
        smooth_wide = raw_wide

    # Smooth natural eye blinks (140ms raised-cosine every 3.5-4.5s)
    blink = np.zeros(n_frames, dtype=np.float32)
    next_blink_t = 2.3
    blink_dur = 0.14
    blink_idx = 0
    while next_blink_t < duration:
        for i in range(int(next_blink_t * fps), min(n_frames, math.ceil((next_blink_t + blink_dur) * fps))):
            t = i * dt
            if next_blink_t <= t <= next_blink_t + blink_dur:
                u = (t - next_blink_t) / blink_dur
                blink[i] = max(blink[i], float(math.sin(math.pi * u) ** 1.5))
        blink_idx += 1
        next_blink_t += [3.5, 4.3, 3.8, 4.5][blink_idx % 4]

    frames_out = []
    for i in range(n_frames):
        t = i * dt
        op = float(smooth_open[i])
        # Subtle, calm real-human presence (tiny breathing & gentle head sway)
        sway_deg = 0.55 * math.sin(2.0 * math.pi * 0.20 * t) + 0.20 * math.sin(2.0 * math.pi * 0.37 * t + 1.1)
        speech_nod_px = op * 0.8 * math.sin(2.0 * math.pi * 1.2 * t)
        breath_px = 0.8 * math.sin(2.0 * math.pi * 0.26 * t)
        from_sprite, to_sprite, blend_alpha = resolve_blend(op)
        frames_out.append({
            "frame": i,
            "sec": round(t, 4),
            "fromSprite": from_sprite,
            "toSprite": to_sprite,
            "blendAlpha": blend_alpha,
            "openness": round(op, 4),
            "wideness": round(float(smooth_wide[i]), 4),
            "blink": round(float(blink[i]), 4),
            "jawStretch": 1.0,
            "headTiltDeg": round(sway_deg + op * 0.25, 3),
            "headBobPx": round(breath_px + speech_nod_px, 2),
        })

    return {
        "fps": fps,
        "durationSec": round(duration, 4),
        "totalFrames": n_frames,
        "frames": frames_out,
    }


def main():
    parser = argparse.ArgumentParser(description="Generate simple, natural real-human lip-sync curve JSON.")
    parser.add_argument("input_audio", help="Path to voiceover audio (WAV/MP3/MP4)")
    parser.add_argument("output_json", help="Path to output lipsync.json")
    parser.add_argument("--fps", type=int, choices=(30, 60), default=30, help="Target video FPS (30 or 60)")
    args = parser.parse_args()

    result = generate_lipsync(args.input_audio, fps=args.fps)
    out = Path(args.output_json)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(result, indent=2), encoding="utf-8")
    print(f"Generated natural human lip-sync curve: {out} ({result['totalFrames']} frames @ {args.fps}fps)")


if __name__ == "__main__":
    main()

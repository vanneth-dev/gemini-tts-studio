#!/usr/bin/env python3
"""
Generate a simple, natural, real-human per-frame lip-sync curve (JSON) from a
voiceover audio file (WAV/MP3).

Designed for 100% natural human conversational pacing (3-4 Hz syllable cadence,
no cartoon wide-open mouths, no rapid puppet flapping, no mode-switch flicker):
  - 3 subtle human mouth stops only:
      0.00 -> avatar_closed     (relaxed closed smile on pauses >= 140ms)
      0.45 -> avatar_talk_soft  (subtle ~15-20% parted lips; ~70% of speech)
      1.00 -> avatar_talk_mid   (natural ~35% conversational vowel; never gaping)
  - 60ms syllable-scale speech-band (300Hz-3400Hz) RMS + +20ms natural lip lead
  - Co-articulation floor (0.16) during connected speech so lips glide smoothly
    between syllables and close cleanly only on real pauses (>= 140ms)
  - Soft tanh peak compression so loud words never slam the mouth wide open
  - Zero-phase Gaussian smooth (40ms sigma) + calm asymmetric envelope (55ms open,
    90ms close) + critically-damped jaw spring (max 3.6/s open, 2.8/s close)
  - Natural 140ms raised-cosine eye blinks every 3.5-4.5s + subtle head breathing
    (NO rubbery vertical jawStretch warping -> jawStretch is fixed at 1.0)

Usage:
  python3 lipsync_curve.py <input_audio> <output_lipsync.json> [--fps 30]
"""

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


def compute_speech_activity(norm_energy: np.ndarray, fps: int) -> np.ndarray:
    """
    Detect continuous speech phrases vs genuine pauses (>= 140ms silence).
    Brief inter-syllable dips (< 140ms) stay connected so lips never chatter shut.
    """
    n = len(norm_energy)
    speaking = norm_energy > 0.08
    min_pause_frames = max(2, int(round(0.14 * fps)))
    i = 0
    while i < n:
        if not speaking[i]:
            j = i
            while j < n and not speaking[j]:
                j += 1
            if (j - i) < min_pause_frames and i > 0 and j < n:
                speaking[i:j] = True
            i = j
        else:
            i += 1
    return gaussian_smooth_zero_phase(speaking.astype(np.float32), sigma_frames=0.030 * fps)


def resolve_blend(op: float):
    """Map continuous openness (0..1) smoothly across 3 natural human mouth stops."""
    if op <= 0.01:
        return "avatar_closed", "avatar_closed", 0.0
    mid_stop = 0.45
    if op <= mid_stop:
        t = op / mid_stop
        t_smooth = t * t * (3.0 - 2.0 * t)
        return "avatar_closed", "avatar_talk_soft", round(t_smooth, 3)
    t = min(1.0, (op - mid_stop) / (1.0 - mid_stop))
    t_smooth = t * t * (3.0 - 2.0 * t)
    return "avatar_talk_soft", "avatar_talk_mid", round(t_smooth, 3)


def generate_lipsync(audio_path: str, fps: int = 30) -> dict:
    sr = 16000
    samples = decode_mono_16k(audio_path, sr=sr)
    duration = len(samples) / sr
    n_frames = max(1, int(math.ceil(duration * fps)))
    dt = 1.0 / fps
    hop = sr / fps
    win = int(sr * 0.060)  # 60ms syllable-scale window
    lead_samples = int(sr * 0.020)  # +20ms natural human lip anticipation
    hann = np.hanning(win).astype(np.float32)
    freqs = np.fft.rfftfreq(win, d=1.0 / sr)
    vowel_mask = (freqs >= 300.0) & (freqs <= 3400.0)

    raw_rms = np.zeros(n_frames, dtype=np.float32)
    for i in range(n_frames):
        center = int(i * hop) + lead_samples
        start = max(0, center - win // 2)
        end = min(len(samples), start + win)
        chunk = samples[start:end]
        if len(chunk) < win:
            chunk = np.pad(chunk, (0, win - len(chunk)))
        mag = np.abs(np.fft.rfft(chunk * hann))
        v_mag = mag[vowel_mask]
        raw_rms[i] = float(np.sqrt(np.mean(v_mag * v_mag) + 1e-12))

    # Robust normalization + soft tanh compression so speech stays calm and conversational
    p96 = float(np.percentile(raw_rms, 96)) if n_frames > 0 else 1.0
    noise_floor = float(np.percentile(raw_rms, 15)) if n_frames > 0 else 0.0
    denom = max(p96 - noise_floor, 1e-5)
    norm = np.clip((raw_rms - noise_floor) / denom, 0.0, 1.2)

    speech_activity = compute_speech_activity(norm, fps)
    # Soft compression: normal speech lives gently around 0.28-0.65 (talk_soft),
    # only strong emphasized syllables glide toward 0.80-0.95 (talk_mid).
    compressed = np.tanh(norm * 1.15) * 0.92
    coarticulated = np.maximum(compressed * speech_activity, 0.16 * speech_activity)

    # Zero-phase Gaussian low-pass (40ms sigma) removes >6Hz rapid flapping with zero lag
    target_open = np.clip(
        gaussian_smooth_zero_phase(coarticulated, sigma_frames=0.040 * fps),
        0.0,
        1.0,
    )

    # Calm human jaw envelope: 55ms opening attack, 90ms closing release
    attack_alpha = 1.0 - math.exp(-dt / 0.055)
    release_alpha = 1.0 - math.exp(-dt / 0.090)
    env = np.zeros(n_frames, dtype=np.float32)
    cur = 0.0
    for i in range(n_frames):
        tgt = float(target_open[i])
        alpha = attack_alpha if tgt > cur else release_alpha
        cur += alpha * (tgt - cur)
        env[i] = cur

    # Critically-damped human jaw spring with realistic speed limits (~180-260ms glide)
    stiffness = 280.0
    damping = 2.0 * math.sqrt(stiffness)
    max_open_vel = 3.6
    max_close_vel = -2.8
    pos = 0.0
    vel = 0.0
    smooth_open = np.zeros(n_frames, dtype=np.float32)
    substeps = 6
    sub_dt = dt / substeps
    for i in range(n_frames):
        tgt = float(env[i])
        for _ in range(substeps):
            acc = stiffness * (tgt - pos) - damping * vel
            vel += acc * sub_dt
            vel = max(max_close_vel, min(max_open_vel, vel))
            pos = max(0.0, min(1.0, pos + vel * sub_dt))
        smooth_open[i] = 0.0 if (pos < 0.035 and speech_activity[i] < 0.15) else float(pos)

    # Smooth natural eye blinks (140ms raised-cosine every 3.5-4.5s)
    blink = np.zeros(n_frames, dtype=np.float32)
    next_blink_t = 2.3
    blink_dur = 0.14
    blink_idx = 0
    while next_blink_t < duration:
        for i in range(n_frames):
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
    parser.add_argument("--fps", type=int, default=30, help="Target video FPS (30 or 60)")
    args = parser.parse_args()

    result = generate_lipsync(args.input_audio, fps=args.fps)
    out = Path(args.output_json)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(result, indent=2), encoding="utf-8")
    print(f"Generated natural human lip-sync curve: {out} ({result['totalFrames']} frames @ {args.fps}fps)")


if __name__ == "__main__":
    main()

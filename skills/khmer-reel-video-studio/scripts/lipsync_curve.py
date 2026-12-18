#!/usr/bin/env python3
"""
Generate a natural, human-paced per-frame lip-sync curve (JSON) from a voiceover
audio file (WAV/MP3) modeled on real human jaw biomechanics (3-5 Hz cadence,
zero rapid puppet flapping, zero timing lag):
  - 55ms syllable-scale vowel bandpass analysis (300Hz-3400Hz) + +20ms natural lip lead
  - Speech-activity co-articulation floor (mouth stays softly parted during connected
    speech and closes smoothly on real pauses >= 130ms, never slamming shut every 50ms)
  - Zero-phase Gaussian low-pass filter (~32ms sigma, ~5Hz cutoff) removes >8Hz jitter with ZERO lag
  - Natural human jaw envelope (45ms attack / 75ms release) + biological spring
    (stiffness=380, critically damped) + physical jaw speed limit (max 4.8/s open,
    3.8/s close) so opening/closing always takes a natural 150-220ms
  - Hysteresis + minimum-hold (130ms) on O/U round, E/I wide, and S/Z/F/V teeth shapes
    to eliminate 1-frame sprite flickering
  - Smooth 140ms sinusoidal eye-blink curve + calm organic idle head sway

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
    """Decode audio to full-band 16kHz mono float32 (allows both vowel-band & sibilance analysis)."""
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
    """Symmetric zero-phase Gaussian smoothing (removes high-freq flapping with ZERO lag)."""
    if sigma_frames <= 0.25 or len(arr) < 3:
        return arr.astype(np.float32, copy=True)
    radius = max(1, int(math.ceil(3.0 * sigma_frames)))
    x = np.arange(-radius, radius + 1, dtype=np.float32)
    kernel = np.exp(-0.5 * (x / sigma_frames) ** 2)
    kernel /= float(np.sum(kernel))
    padded = np.pad(arr.astype(np.float32), (radius, radius), mode="edge")
    return np.convolve(padded, kernel, mode="valid").astype(np.float32)


def compute_active_speech_mask(norm_energy: np.ndarray, fps: int) -> np.ndarray:
    """
    Detect continuous speech phrases vs real pauses (>= 130ms silence).
    Short dips (< 130ms) inside a phrase are bridged so the mouth stays naturally
    co-articulated instead of snapping completely shut between every syllable.
    """
    n = len(norm_energy)
    speaking = norm_energy > 0.08
    min_pause_frames = max(2, int(round(0.13 * fps)))
    # Bridge brief consonant/inter-syllable gaps shorter than min_pause_frames
    i = 0
    while i < n:
        if not speaking[i]:
            j = i
            while j < n and not speaking[j]:
                j += 1
            gap_len = j - i
            if gap_len < min_pause_frames and i > 0 and j < n:
                speaking[i:j] = True
            i = j
        else:
            i += 1
    # Smooth the speech mask gently (~25ms) so transitions into/out of pauses feel organic
    return gaussian_smooth_zero_phase(speaking.astype(np.float32), sigma_frames=0.025 * fps)


def generate_lipsync(audio_path: str, fps: int = 30) -> dict:
    sr = 16000
    samples = decode_mono_16k(audio_path, sr=sr)
    duration = len(samples) / sr
    n_frames = max(1, int(math.ceil(duration * fps)))
    dt = 1.0 / fps
    hop = sr / fps
    win = int(sr * 0.055)  # 55ms syllable-scale window (smooth, human cadence)
    lead_samples = int(sr * 0.020)  # +20ms subtle human lip anticipation
    hann = np.hanning(win).astype(np.float32)
    freqs = np.fft.rfftfreq(win, d=1.0 / sr)
    vowel_mask = (freqs >= 300.0) & (freqs <= 3400.0)
    sib_mask = (freqs >= 3800.0) & (freqs <= 7800.0)

    raw_rms = np.zeros(n_frames, dtype=np.float32)
    raw_sib = np.zeros(n_frames, dtype=np.float32)
    raw_centroid = np.zeros(n_frames, dtype=np.float32)

    for i in range(n_frames):
        center = int(i * hop) + lead_samples
        start = max(0, center - win // 2)
        end = min(len(samples), start + win)
        chunk = samples[start:end]
        if len(chunk) < win:
            chunk = np.pad(chunk, (0, win - len(chunk)))
        windowed = chunk * hann
        mag = np.abs(np.fft.rfft(windowed))
        v_mag = mag[vowel_mask]
        s_mag = mag[sib_mask]
        raw_rms[i] = float(np.sqrt(np.mean(v_mag * v_mag) + 1e-12))
        raw_sib[i] = float(np.sqrt(np.mean(s_mag * s_mag) + 1e-12))
        v_sum = float(np.sum(v_mag)) + 1e-9
        raw_centroid[i] = float(np.sum(freqs[vowel_mask] * v_mag) / v_sum)

    # Robust normalization: normal speech lives mostly in 0.18-0.65; only loud peaks hit 0.80-1.0
    p97 = float(np.percentile(raw_rms, 97)) if n_frames > 0 else 1.0
    noise_floor = float(np.percentile(raw_rms, 15)) if n_frames > 0 else 0.0
    denom = max(p97 - noise_floor, 1e-5)
    norm = np.clip((raw_rms - noise_floor) / denom, 0.0, 1.0)

    # Speech-phrase co-articulation: keep lips softly parted (~0.14) during connected speech,
    # and close cleanly to 0.0 during real pauses (>= 130ms).
    speech_activity = compute_active_speech_mask(norm, fps)
    shaped = np.power(norm, 0.88) * 0.88
    coarticulated = np.maximum(shaped, 0.14 * speech_activity)
    # Zero-phase Gaussian low-pass (~32ms sigma, ~5Hz cutoff) kills >8Hz rapid flapping with ZERO lag
    target_open = np.clip(
        gaussian_smooth_zero_phase(coarticulated, sigma_frames=0.032 * fps),
        0.0,
        1.0,
    )

    # Natural human asymmetric envelope: 45ms opening attack, 75ms closing release
    attack_alpha = 1.0 - math.exp(-dt / 0.045)
    release_alpha = 1.0 - math.exp(-dt / 0.075)
    env = np.zeros(n_frames, dtype=np.float32)
    cur = 0.0
    for i in range(n_frames):
        tgt = float(target_open[i])
        alpha = attack_alpha if tgt > cur else release_alpha
        cur += alpha * (tgt - cur)
        env[i] = cur

    # Biological human jaw spring (stiffness=380, critically damped) + physical jaw speed limit
    # Max open speed 4.8 units/s (~150ms to open), max close speed 3.8 units/s (~190ms to close)
    stiffness = 380.0
    damping = 2.0 * math.sqrt(stiffness) * 1.0
    max_open_vel = 4.8
    max_close_vel = -3.8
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
            if vel > max_open_vel:
                vel = max_open_vel
            elif vel < max_close_vel:
                vel = max_close_vel
            pos += vel * sub_dt
            pos = max(0.0, min(1.0, pos))
        # Clean close to 0.0 on genuine silence pauses
        smooth_open[i] = 0.0 if (pos < 0.04 and speech_activity[i] < 0.15) else float(pos)

    # Smooth spectral centroid & sibilance (~85ms zero-phase) -> flicker-free vowel/teeth shapes
    sib_p95 = float(np.percentile(raw_sib, 95)) if n_frames > 0 else 1.0
    sib_norm = np.clip(raw_sib / max(sib_p95, 1e-5), 0.0, 1.0)
    c_smooth = gaussian_smooth_zero_phase(raw_centroid, sigma_frames=0.085 * fps)
    sib_smooth = gaussian_smooth_zero_phase(sib_norm, sigma_frames=0.070 * fps)

    roundness = np.clip((900.0 - c_smooth) / 450.0, 0.0, 1.0) * smooth_open
    wideness = np.clip((c_smooth - 1350.0) / 900.0, 0.0, 1.0) * smooth_open
    sibilance = np.clip(sib_smooth * (1.0 - 0.55 * smooth_open), 0.0, 1.0) * speech_activity

    # Map continuous openness (0..1) into 6 ultra-close viseme stops for seamless blending
    open_stops = [
        (0.00, "avatar_closed"),
        (0.14, "avatar_open_xs"),
        (0.30, "avatar_open_sm"),
        (0.52, "avatar_open_md"),
        (0.76, "avatar_open_lg"),
        (1.00, "avatar_open_xl"),
    ]

    # Hysteresis + minimum hold (~130ms) prevents 1-frame flickering between mouth shapes
    min_hold_frames = max(3, int(round(0.13 * fps)))
    active_mode = "neutral"  # "neutral" | "teeth" | "round" | "wide"
    hold_counter = 0

    def pick_mode(op: float, r: float, w: float, s: float) -> str:
        nonlocal active_mode, hold_counter
        if hold_counter > 0:
            hold_counter -= 1
            # Exit early only if mouth closes completely
            if op < 0.04 and active_mode != "neutral":
                active_mode = "neutral"
                hold_counter = 0
            return active_mode

        desired = active_mode
        if active_mode == "teeth":
            if s < 0.42 or op > 0.40:
                desired = "neutral"
        elif active_mode == "round":
            if r < 0.36 or op < 0.18:
                desired = "neutral"
        elif active_mode == "wide":
            if w < 0.36 or op < 0.18:
                desired = "neutral"
        else:
            if s > 0.60 and 0.06 <= op < 0.32:
                desired = "teeth"
            elif r > 0.50 and op > 0.25:
                desired = "round"
            elif w > 0.50 and op > 0.25:
                desired = "wide"

        if desired != active_mode:
            active_mode = desired
            hold_counter = min_hold_frames
        return active_mode

    def resolve_blend(op: float, r: float, w: float, s: float):
        mode = pick_mode(op, r, w, s)
        if mode == "teeth":
            return "avatar_teeth", "avatar_open_xs", round(min(1.0, op * 2.2), 3)
        for idx in range(len(open_stops) - 1):
            lo, lo_name = open_stops[idx]
            hi, hi_name = open_stops[idx + 1]
            if lo <= op <= hi:
                t = (op - lo) / max(hi - lo, 1e-5)
                # Cubic smoothstep for silky crossfade between neighboring frames
                t_smooth = t * t * (3.0 - 2.0 * t)
                if mode == "round":
                    return lo_name, "avatar_round_o", round(min(1.0, r), 3)
                if mode == "wide":
                    return lo_name, "avatar_wide_ee", round(min(1.0, w), 3)
                return lo_name, hi_name, round(t_smooth, 3)
        return "avatar_open_lg", "avatar_open_xl", 1.0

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
        # Calm organic multi-sine idle sway + gentle speech-accent nod
        sway_deg = 1.0 * math.sin(2.0 * math.pi * 0.22 * t) + 0.4 * math.sin(2.0 * math.pi * 0.39 * t + 1.2)
        speech_nod_px = op * 1.6 * math.sin(2.0 * math.pi * 1.4 * t)
        breath_px = 1.2 * math.sin(2.0 * math.pi * 0.28 * t)
        from_sprite, to_sprite, blend_alpha = resolve_blend(
            op, float(roundness[i]), float(wideness[i]), float(sibilance[i])
        )
        frames_out.append({
            "frame": i,
            "sec": round(t, 4),
            "fromSprite": from_sprite,
            "toSprite": to_sprite,
            "blendAlpha": blend_alpha,
            "openness": round(op, 4),
            "roundness": round(float(roundness[i]), 4),
            "wideness": round(float(wideness[i]), 4),
            "sibilance": round(float(sibilance[i]), 4),
            "blink": round(float(blink[i]), 4),
            "jawStretch": round(1.0 + 0.018 * op, 4),
            "headTiltDeg": round(sway_deg + op * 0.45, 3),
            "headBobPx": round(breath_px + speech_nod_px, 2),
        })

    return {
        "fps": fps,
        "durationSec": round(duration, 4),
        "totalFrames": n_frames,
        "frames": frames_out,
    }


def main():
    parser = argparse.ArgumentParser(description="Generate natural human-paced lip-sync curve JSON.")
    parser.add_argument("input_audio", help="Path to voiceover audio (WAV/MP3)")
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

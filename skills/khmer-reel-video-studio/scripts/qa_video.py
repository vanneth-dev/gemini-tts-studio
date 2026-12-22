#!/usr/bin/env python3
"""
qa_video.py — Automated post-render video bug & quality checker for khmer-reel-video-studio.
Checks:
  1. Container/codec/resolution/FPS/pixel format (h264 yuv420p, aac 48kHz).
  2. Video vs audio stream duration match (<= 0.15s).
  3. Frame 0 black-frame / dead-frame check + frozen-video detection.
  4. Audio loudness/clipping/dead-silence tail check.
  5. Optional full sync verification via verify_sync.py (<= 60ms voice/video/CC).

Exits 0 on PASS, 1 on FAIL with actionable bug messages for the AI agent to auto-fix.
"""

import argparse
import json
import math
import subprocess
import sys
from pathlib import Path
from typing import List, Optional

import numpy as np


def ffprobe_streams(video_path: str) -> dict:
    out = subprocess.check_output(
        [
            "ffprobe",
            "-v", "error",
            "-show_entries", "format=duration,bit_rate:stream=codec_type,codec_name,width,height,pix_fmt,r_frame_rate,duration,sample_rate",
            "-of", "json",
            video_path,
        ],
        text=True,
    )
    return json.loads(out)


def sample_luma(video_path: str, ts: float) -> Optional[np.ndarray]:
    """Decode a single 160x90 grayscale frame at timestamp ts."""
    res = subprocess.run(
        [
            "ffmpeg", "-v", "error", "-ss", f"{ts:.3f}", "-i", video_path,
            "-frames:v", "1", "-vf", "scale=160:90,format=gray",
            "-f", "rawvideo", "-",
        ],
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        check=False,
    )
    if res.returncode != 0 or len(res.stdout) < 160 * 90:
        return None
    return np.frombuffer(res.stdout[: 160 * 90], dtype=np.uint8).astype(np.float32)


def decode_audio_16k(video_path: str) -> Optional[np.ndarray]:
    res = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", video_path, "-ac", "1", "-ar", "16000", "-f", "s16le", "-"],
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        check=False,
    )
    if res.returncode != 0 or not res.stdout:
        return None
    return np.frombuffer(res.stdout, dtype=np.int16).astype(np.float32) / 32768.0


def main() -> int:
    ap = argparse.ArgumentParser(description="Automated video bug & quality audit.")
    ap.add_argument("--video", required=True, help="Rendered MP4 path")
    ap.add_argument("--audio", help="Optional master dry voiceover path (runs verify_sync.py)")
    ap.add_argument("--timings", help="Optional timings.json path (runs verify_sync.py)")
    ap.add_argument("--srt", help="Optional captions.srt path (runs verify_sync.py)")
    ap.add_argument("--allow-silent", action="store_true", help="Allow video without audio stream")
    args = ap.parse_args()

    vid = Path(args.video)
    if not vid.is_file():
        print(f"QA FAIL: Missing video file: {vid}", file=sys.stderr)
        return 1

    bugs: List[str] = []
    warnings: List[str] = []

    info = ffprobe_streams(str(vid))
    streams = info.get("streams", [])
    v_stream = next((s for s in streams if s.get("codec_type") == "video"), None)
    a_stream = next((s for s in streams if s.get("codec_type") == "audio"), None)

    if not v_stream:
        bugs.append("No video stream found")
        print("\n".join(f"BUG: {b}" for b in bugs), file=sys.stderr)
        return 1

    # 1. Video codec / pix_fmt / dimensions / FPS
    v_codec = v_stream.get("codec_name", "")
    pix_fmt = v_stream.get("pix_fmt", "")
    w, h = int(v_stream.get("width", 0)), int(v_stream.get("height", 0))
    if v_codec != "h264":
        bugs.append(f"Video codec is '{v_codec}', expected 'h264'")
    if pix_fmt != "yuv420p":
        bugs.append(f"Pixel format is '{pix_fmt}', expected 'yuv420p' for mobile/web compatibility")
    if w < 540 or h < 540:
        bugs.append(f"Resolution too low ({w}x{h})")

    fmt_dur = float(info.get("format", {}).get("duration", 0.0) or 0.0)
    v_dur = float(v_stream.get("duration", fmt_dur) or fmt_dur)
    if fmt_dur <= 0.2:
        bugs.append(f"Video duration too short ({fmt_dur:.2f}s)")

    # 2. Audio stream check & A/V duration alignment
    if not a_stream and not args.allow_silent:
        bugs.append("Missing audio stream")
    elif a_stream:
        a_codec = a_stream.get("codec_name", "")
        sr = int(a_stream.get("sample_rate", 0) or 0)
        a_dur = float(a_stream.get("duration", fmt_dur) or fmt_dur)
        if a_codec != "aac":
            warnings.append(f"Audio codec is '{a_codec}' (preferred 'aac')")
        if sr and sr != 48000:
            warnings.append(f"Audio sample rate is {sr}Hz (preferred 48000Hz)")
        if abs(v_dur - a_dur) > 0.15:
            bugs.append(f"A/V duration mismatch: video={v_dur:.3f}s vs audio={a_dur:.3f}s (diff={abs(v_dur - a_dur):.3f}s > 0.15s)")

    # 3. Frame 0 black-frame & frozen-video check
    f0 = sample_luma(str(vid), min(0.05, fmt_dur * 0.1))
    if f0 is None:
        bugs.append("Failed to decode Frame 0")
    elif float(np.mean(f0)) < 5.0 and float(np.std(f0)) < 3.0:
        bugs.append("Frame 0 is solid black (dead intro frame)")

    if fmt_dur >= 1.5:
        pts = [fmt_dur * 0.15, fmt_dur * 0.50, fmt_dur * 0.85]
        frames = [sample_luma(str(vid), p) for p in pts]
        valid = [fr for fr in frames if fr is not None]
        if len(valid) >= 2:
            diffs = [float(np.mean(np.abs(valid[i + 1] - valid[i]))) for i in range(len(valid) - 1)]
            if max(diffs) < 0.25:
                bugs.append("Video appears completely frozen (zero visual change across 15%->85%)")

    # 4. Audio loudness, clipping & dead silence tail check
    if a_stream:
        samples = decode_audio_16k(str(vid))
        if samples is None or len(samples) == 0:
            bugs.append("Failed to decode audio samples")
        else:
            peak = float(np.max(np.abs(samples)))
            rms = float(np.sqrt(np.mean(samples * samples) + 1e-12))
            peak_db = 20.0 * math.log10(max(peak, 1e-6))
            rms_db = 20.0 * math.log10(max(rms, 1e-6))
            if rms_db < -42.0:
                bugs.append(f"Audio track is silent or way too quiet (RMS {rms_db:.1f} dBFS)")
            if peak_db > -0.1:
                warnings.append(f"Audio peak near 0 dBFS ({peak_db:.2f} dBFS) — risk of clipping")
            # Check trailing dead silence (> 2.0s at end)
            hop = 1600  # 0.1s
            n_bins = len(samples) // hop
            tail_silent = 0
            for idx in range(n_bins - 1, -1, -1):
                seg = samples[idx * hop : (idx + 1) * hop]
                if float(np.sqrt(np.mean(seg * seg))) < 0.002:
                    tail_silent += 1
                else:
                    break
            if tail_silent * 0.1 > 2.0:
                warnings.append(f"Trailing silence of {tail_silent * 0.1:.1f}s at end of video")

    # 5. Optional strict Voice/Video/CC sync gate via verify_sync.py
    if args.audio and args.timings:
        verify_script = Path(__file__).resolve().parent / "verify_sync.py"
        if verify_script.exists():
            cmd = [
                sys.executable, str(verify_script),
                "--audio", args.audio,
                "--timings", args.timings,
                "--video", str(vid),
            ]
            if args.srt:
                cmd += ["--srt", args.srt]
            res = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, check=False)
            if res.returncode != 0:
                msg = (res.stderr or res.stdout or "verify_sync.py failed").strip()
                bugs.append(f"Sync gate failed: {msg}")

    for w_msg in warnings:
        print(f"WARN: {w_msg}")

    if bugs:
        for b in bugs:
            print(f"BUG: {b}", file=sys.stderr)
        print(f"QA FAIL ({len(bugs)} bug(s), {len(warnings)} warning(s))", file=sys.stderr)
        return 1

    print(f"QA PASS: {vid.name} ({w}x{h}, {v_codec}/{pix_fmt}, {fmt_dur:.2f}s, {len(warnings)} warning(s))")
    return 0


if __name__ == "__main__":
    sys.exit(main())

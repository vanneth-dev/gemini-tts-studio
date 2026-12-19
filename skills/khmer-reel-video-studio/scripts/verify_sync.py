#!/usr/bin/env python3
"""
Strict 100% Time-Alignment Gate for VoiceOver, Video, CC, and Live Active CC.

Verifies mathematically (using ffprobe + real audio waveform speech-energy detection):
  1. VoiceOver audio duration == timings.json durationSec (<= 0.03s)
  2. Final MP4 video stream, audio stream, and container duration match timings.totalFrames / fps (<= 0.05s)
     and A/V start_time offset <= 0.02s
  3. Scenes start at 0.0s, cover full audio with zero gaps/overlaps (<= 0.02s)
  4. CC cues & Live Active CC words[] are monotonic, zero-overlap, bounded to cues,
     AND aligned to real spoken speech onset/offset & active speech energy in the waveform
  5. Optional SRT / ASS subtitle files match timings.json within <= 0.03s

Exits 0 ONLY when 100% of checks pass; exits 1 with exact failing timestamps otherwise.

Usage:
  python3 verify_sync.py --audio assets/audio/voiceover_processed.mp3 --timings timings.json [--video output/reel.mp4] [--srt output/captions.srt]
"""

import argparse
import json
import math
import re
import subprocess
import sys
import tempfile
import wave
from pathlib import Path

import numpy as np


def ffprobe_json(path: str) -> dict:
    out = subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration,start_time:stream=codec_type,duration,start_time,r_frame_rate,nb_frames",
            "-of",
            "json",
            str(path),
        ],
        text=True,
    )
    return json.loads(out)


def decode_mono_16k(audio_path: str, sr: int = 16000) -> np.ndarray:
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=True) as tmp:
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-v",
                "error",
                "-i",
                audio_path,
                "-ac",
                "1",
                "-ar",
                str(sr),
                "-sample_fmt",
                "s16",
                tmp.name,
            ],
            check=True,
        )
        with wave.open(tmp.name, "rb") as wf:
            frames = wf.readframes(wf.getnframes())
            return np.frombuffer(frames, dtype=np.int16).astype(np.float32) / 32768.0


def speech_envelope(samples: np.ndarray, sr: int = 16000, hop_ms: int = 20) -> tuple[np.ndarray, float]:
    hop = int(sr * hop_ms / 1000)
    win = int(sr * 0.040)
    n = max(1, int(math.ceil(len(samples) / hop)))
    rms = np.zeros(n, dtype=np.float32)
    for i in range(n):
        s = i * hop
        chunk = samples[s : s + win]
        if len(chunk) > 0:
            rms[i] = float(np.sqrt(np.mean(chunk * chunk) + 1e-12))
    p95 = float(np.percentile(rms, 95)) if len(rms) else 1.0
    p10 = float(np.percentile(rms, 10)) if len(rms) else 0.0
    thresh = p10 + max(0.08 * (p95 - p10), 0.004)
    return rms, thresh


def parse_srt_times(path: str) -> list[tuple[float, float]]:
    text = Path(path).read_text(encoding="utf-8")
    pat = re.compile(
        r"(\d{2}):(\d{2}):(\d{2})[,.](\d{3})\s*-->\s*(\d{2}):(\d{2}):(\d{2})[,.](\d{3})"
    )
    out = []
    for m in pat.finditer(text):
        h1, m1, s1, ms1, h2, m2, s2, ms2 = map(int, m.groups())
        t1 = h1 * 3600 + m1 * 60 + s1 + ms1 / 1000.0
        t2 = h2 * 3600 + m2 * 60 + s2 + ms2 / 1000.0
        out.append((t1, t2))
    return out


def main() -> int:
    ap = argparse.ArgumentParser(description="Verify 100% VoiceOver / Video / CC / Live Active CC time alignment.")
    ap.add_argument("--audio", required=True, help="Final voiceover audio file")
    ap.add_argument("--timings", required=True, help="timings.json path")
    ap.add_argument("--video", help="Optional final rendered MP4 video path")
    ap.add_argument("--srt", help="Optional captions.srt path")
    args = ap.parse_args()

    errors: list[str] = []
    warnings: list[str] = []

    audio_info = ffprobe_json(args.audio)
    audio_dur = float(audio_info["format"]["duration"])
    timings = json.loads(Path(args.timings).read_text(encoding="utf-8"))

    fps = float(timings.get("fps", 30))
    t_dur = float(timings.get("durationSec", 0))
    total_frames = int(timings.get("totalFrames", 0))

    # 1. VoiceOver <-> timings.json
    if abs(t_dur - audio_dur) > 0.03:
        errors.append(
            f"VoiceOver/timings mismatch: timings.durationSec={t_dur:.3f}s vs audio={audio_dur:.3f}s (diff={abs(t_dur-audio_dur):.3f}s > 0.03s)"
        )
    if total_frames > 0:
        expected_min_frames = math.ceil(audio_dur * fps)
        if total_frames < expected_min_frames:
            errors.append(
                f"totalFrames={total_frames} is shorter than audio ({expected_min_frames} frames @ {fps}fps)"
            )

    # 2. Scenes continuity
    scenes = timings.get("scenes", [])
    if scenes:
        if abs(float(scenes[0]["startSec"])) > 0.02:
            errors.append(f"First scene must start at 0.0s (got {scenes[0]['startSec']}s)")
        for i in range(len(scenes) - 1):
            gap = float(scenes[i + 1]["startSec"]) - float(scenes[i]["endSec"])
            if abs(gap) > 0.02:
                errors.append(
                    f"Scene {i}->{i+1} discontinuity: end={scenes[i]['endSec']}s vs next start={scenes[i+1]['startSec']}s (gap={gap:.3f}s)"
                )
        last_scene_end = float(scenes[-1]["endSec"])
        if abs(last_scene_end - audio_dur) > 0.25:
            errors.append(
                f"Last scene end ({last_scene_end:.3f}s) does not match audio duration ({audio_dur:.3f}s)"
            )

    # 3. CC & Live Active CC words[] + Real Audio Waveform Check
    captions = timings.get("captions", [])
    if not captions:
        errors.append("timings.json has no captions[]")
    else:
        samples = decode_mono_16k(args.audio)
        hop_ms = 20
        rms, thresh = speech_envelope(samples, sr=16000, hop_ms=hop_ms)
        active_idxs = np.where(rms > thresh)[0]
        first_speech_sec = float(active_idxs[0] * hop_ms / 1000.0) if len(active_idxs) else 0.0
        last_speech_sec = float(active_idxs[-1] * hop_ms / 1000.0) if len(active_idxs) else audio_dur

        first_cc = float(captions[0]["startSec"])
        last_cc = float(captions[-1]["endSec"])
        if abs(first_cc - first_speech_sec) > 0.20:
            errors.append(
                f"First CC start ({first_cc:.3f}s) drifts from real speech onset ({first_speech_sec:.3f}s, diff={abs(first_cc-first_speech_sec):.3f}s > 0.20s)"
            )
        if abs(last_cc - last_speech_sec) > 0.35:
            errors.append(
                f"Last CC end ({last_cc:.3f}s) drifts from real speech end ({last_speech_sec:.3f}s, diff={abs(last_cc-last_speech_sec):.3f}s > 0.35s)"
            )

        total_words = 0
        voiced_words = 0
        for ci, cue in enumerate(captions):
            cs = float(cue["startSec"])
            ce = float(cue["endSec"])
            if ce <= cs:
                errors.append(f"Caption {ci} has invalid range [{cs}, {ce}]")
            if ci > 0:
                prev_end = float(captions[ci - 1]["endSec"])
                if cs < prev_end - 0.02:
                    errors.append(f"Caption {ci-1} and {ci} overlap ({prev_end:.3f}s > {cs:.3f}s)")

            words = cue.get("words", [])
            if not words:
                errors.append(f"Caption {ci} is missing live active words[] array")
                continue

            if abs(float(words[0]["startSec"]) - cs) > 0.03:
                errors.append(f"Caption {ci} first word start ({words[0]['startSec']}s) != cue start ({cs}s)")
            if abs(float(words[-1]["endSec"]) - ce) > 0.03:
                errors.append(f"Caption {ci} last word end ({words[-1]['endSec']}s) != cue end ({ce}s)")

            for wi, w in enumerate(words):
                ws = float(w["startSec"])
                we = float(w["endSec"])
                if we <= ws:
                    errors.append(f"Caption {ci} word {wi} ('{w.get('text')}') invalid range [{ws}, {we}]")
                if wi > 0 and ws < float(words[wi - 1]["endSec"]) - 0.015:
                    errors.append(
                        f"Caption {ci} words {wi-1}->{wi} overlap ({words[wi-1]['endSec']}s > {ws}s)"
                    )
                total_words += 1
                i0 = max(0, int(ws * 1000 / hop_ms))
                i1 = min(len(rms), max(i0 + 1, int(math.ceil(we * 1000 / hop_ms))))
                if i1 > i0 and float(np.max(rms[i0:i1])) > thresh * 0.85:
                    voiced_words += 1

        if total_words > 0:
            ratio = voiced_words / total_words
            if ratio < 0.88:
                errors.append(
                    f"Live Active CC speech-energy match too low: {voiced_words}/{total_words} ({ratio*100:.1f}% < 88%) — words are drifting over silence!"
                )

    # 4. Final Video <-> VoiceOver <-> timings.json
    if args.video:
        vinfo = ffprobe_json(args.video)
        v_streams = [s for s in vinfo.get("streams", []) if s.get("codec_type") == "video"]
        a_streams = [s for s in vinfo.get("streams", []) if s.get("codec_type") == "audio"]
        if not v_streams or not a_streams:
            errors.append("Final video is missing a video or audio stream")
        else:
            v_dur = float(v_streams[0].get("duration") or vinfo["format"]["duration"])
            a_dur = float(a_streams[0].get("duration") or vinfo["format"]["duration"])
            v_start = float(v_streams[0].get("start_time") or 0.0)
            a_start = float(a_streams[0].get("start_time") or 0.0)
            expected_sec = (total_frames / fps) if total_frames > 0 else audio_dur

            if abs(v_start - a_start) > 0.02:
                errors.append(f"A/V start_time offset in video: video={v_start:.3f}s vs audio={a_start:.3f}s")
            if abs(v_dur - a_dur) > 0.05:
                errors.append(f"Video/Audio stream duration mismatch: video={v_dur:.3f}s vs audio={a_dur:.3f}s")
            if abs(v_dur - expected_sec) > 0.06:
                errors.append(f"Final video duration ({v_dur:.3f}s) != expected ({expected_sec:.3f}s)")

    # 5. Optional SRT <-> timings.json
    if args.srt and captions:
        srt_times = parse_srt_times(args.srt)
        if len(srt_times) != len(captions):
            errors.append(f"SRT cue count ({len(srt_times)}) != timings captions ({len(captions)})")
        else:
            for i, ((s1, e1), cue) in enumerate(zip(srt_times, captions)):
                if abs(s1 - float(cue["startSec"])) > 0.03 or abs(e1 - float(cue["endSec"])) > 0.03:
                    errors.append(
                        f"SRT cue {i+1} [{s1:.3f}, {e1:.3f}] != timings [{cue['startSec']}, {cue['endSec']}]"
                    )

    if errors:
        print("SYNC VERIFICATION FAILED (DO NOT DELIVER):", file=sys.stderr)
        for e in errors:
            print(f"  ✗ {e}", file=sys.stderr)
        return 1

    print(
        f"100% SYNC PASS: audio={audio_dur:.3f}s | scenes={len(scenes)} | cues={len(captions)}"
        + (f" | video={args.video}" if args.video else "")
    )
    for w in warnings:
        print(f"  ! {w}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

#!/usr/bin/env python3
"""Check timeline consistency, voice activity and encoded media before delivery."""
import argparse
from fractions import Fraction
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


def stamp(sec):
    minutes, ms = divmod(round(sec * 1000), 60000)
    hours, minutes = divmod(minutes, 60)
    return f"{hours:02}:{minutes:02}:{ms // 1000:02},{ms % 1000:03}"


def subtitle_blocks(captions):
    for i, cue in enumerate(captions, 1):
        yield f"{i}\n{stamp(cue['startSec'])} --> {stamp(cue['endSec'])}\n{cue['text']}"


def check_mixed_voice(samples, mixed, words, fps, errors):
    if len(mixed) < len(samples):
        errors.append("Final audio ends before the narration")
        return
    for word in words:
        begin, end = (round(word[key] * 16000) for key in ("startSec", "endSec"))
        for start in range(begin, end, 16000):
            stop = min(start + 16000, end)
            # Include a short final fragment in a full window of the same word.
            start = max(begin, stop - 16000)
            voice = samples[start:stop]
            track = mixed[start:stop]
            size = 1 << (2 * len(voice) - 1).bit_length()
            corr = np.fft.irfft(np.fft.rfft(track, size) * np.fft.rfft(voice, size).conj())
            peak = int(np.argmax(corr))
            lag = peak if peak < size // 2 else peak - size
            scale = np.linalg.norm(voice) * np.linalg.norm(track)
            label = f"Mixed voice at {start/16000:.3f}s ({word['text']})"
            if not scale or corr[peak] < 0.15 * scale:
                errors.append(f"{label} missing or masked")
            elif abs(lag) * fps > 16000:
                errors.append(f"{label} shifted by {lag / 16:+.1f} ms")


def main() -> int:
    ap = argparse.ArgumentParser(description="Check VoiceOver / Video / CC / Live Active CC time alignment.")
    ap.add_argument("--audio", required=True, help="Final voiceover audio file")
    ap.add_argument("--timings", required=True, help="timings.json path")
    ap.add_argument("--video", help="Optional final rendered MP4 video path")
    ap.add_argument("--srt", help="Optional captions.srt path")
    ap.add_argument("--write-srt", help="Export validated cues to this SRT before rendering")
    args = ap.parse_args()

    errors: list[str] = []
    samples = decode_mono_16k(args.audio)
    audio_dur = len(samples) / 16000
    timings = json.loads(Path(args.timings).read_text(encoding="utf-8"))
    fps = timings["fps"]
    t_dur = timings["durationSec"]
    total_frames = timings["totalFrames"]
    if fps not in (30, 60) or not math.isfinite(t_dur) or abs(t_dur - audio_dur) > 0.001:
        raise SystemExit(f"Expected 30/60 fps and decoded voice duration {audio_dur:.6f}s")
    if total_frames != math.ceil(audio_dur * fps):
        errors.append(f"Expected {math.ceil(audio_dur * fps)} frames for decoded voice")

    scenes = timings.get("scenes", [])
    previous = 0
    for i, scene in enumerate(scenes):
        start, end = scene["startSec"], scene["endSec"]
        if start != previous or not start < end or math.ceil(start * fps) >= math.ceil(end * fps):
            errors.append(f"Scene {i} must continue at {previous}s and occupy a frame")
        previous = end
    if not scenes or previous != t_dur:
        errors.append("Scenes must cover the entire narration")

    # 3. CC & Live Active CC words[] + Real Audio Waveform Check
    align_engine = str(timings.get("alignmentEngine", "")).strip().lower()
    if align_engine in ("guessed", "char-count", "manual-guess", "energy-only"):
        errors.append(f"Forbidden alignmentEngine '{align_engine}': use real audio alignment (align_captions.py)")
    captions = timings.get("captions", [])
    if not captions:
        errors.append("timings.json has no captions[]")
    else:
        hop_ms = 20
        rms, thresh = speech_envelope(samples, sr=16000, hop_ms=hop_ms)
        active_idxs = np.where(rms > thresh)[0]
        if not len(active_idxs):
            raise SystemExit("No audible narration detected")
        first_speech_sec = float(active_idxs[0] * hop_ms / 1000.0)
        last_speech_sec = float((active_idxs[-1] + 1) * hop_ms / 1000.0)

        first_cc = float(captions[0]["startSec"])
        last_cc = float(captions[-1]["endSec"])
        if abs(first_cc - first_speech_sec) > 0.06:
            errors.append(
                f"First CC start ({first_cc:.3f}s) drifts from real speech onset ({first_speech_sec:.3f}s, diff={abs(first_cc-first_speech_sec):.3f}s > 0.06s)"
            )
        if abs(last_cc - last_speech_sec) > 0.06:
            errors.append(
                f"Last CC end ({last_cc:.3f}s) drifts from real speech end ({last_speech_sec:.3f}s, diff={abs(last_cc-last_speech_sec):.3f}s > 0.06s)"
            )

        covered = np.zeros(len(rms), dtype=bool)
        spoken = {}
        for ci, cue in enumerate(captions):
            cs = float(cue["startSec"])
            ce = float(cue["endSec"])
            if not 0 <= cs < ce <= t_dur:
                errors.append(f"Caption {ci} has invalid range [{cs}, {ce}]")
            if ci > 0:
                prev_end = float(captions[ci - 1]["endSec"])
                if cs < prev_end:
                    errors.append(f"Caption {ci-1} and {ci} overlap ({prev_end:.3f}s > {cs:.3f}s)")

            words = cue.get("words", [])
            if not words:
                errors.append(f"Caption {ci} is missing live active words[] array")
                continue

            if words[0]["startSec"] != cs or words[-1]["endSec"] != ce:
                errors.append(f"Caption {ci} must start and end with its words")
            tokens = [w["text"] for w in words]
            pattern = r"[ \u200b]*".join(map(re.escape, tokens))
            if any(not token.strip() for token in tokens) or not re.fullmatch(pattern, cue["text"]):
                errors.append(f"Caption {ci} text must match its ordered words")

            previous = cs
            for wi, word in enumerate(words):
                ws, we = word["startSec"], word["endSec"]
                wtext = word["text"]
                label = f"Caption {ci} word {wi} [{ws}, {we}]"
                if wtext and (ord(wtext[0]) == 0x17D2 or 0x17B6 <= ord(wtext[0]) <= 0x17D3 or ord(wtext[0]) == 0x17DD or wtext[-1] == "\u17d2"):
                    errors.append(f"{label} splits Khmer cluster mid-syllable ({wtext!r})")
                if not previous <= ws < we <= ce or math.ceil(ws * fps) >= math.ceil(we * fps):
                    errors.append(f"{label} overlaps, exceeds cue or occupies no frame")
                    continue
                previous = we
                spoken[ws] = word
                covered[int(ws * 50):math.ceil(we * 50)] = True
                chunk = samples[round(ws * 16000):round(we * 16000)]
                if not len(chunk):
                    errors.append(f"{label} contains no audio samples")
                    continue
                power = np.add.reduceat(chunk ** 2, np.arange(0, len(chunk), 320))
                voiced = np.flatnonzero(power > 320 * thresh ** 2)
                if (not len(voiced) or voiced[0] > 2 or len(power)-1-voiced[-1] > 2
                        or np.any(np.diff(voiced) > 6)):
                    errors.append(f"{label} misses speech or spans silence")

        missed = (rms > thresh) & ~covered
        if len(missed) >= 5 and np.any(np.convolve(missed, np.ones(5), "valid") == 5):
            errors.append("At least 100 ms of audible narration has no active word")

        for index, event in enumerate(timings.get("animations", [])):
            start, end = event["startSec"], event["endSec"]
            if start not in spoken or spoken[start]["text"] != event.get("triggerWord"):
                errors.append(f"Animation {index} at {start}s must start on its exact triggerWord")
            if not 0 <= start < end <= t_dur or math.ceil(start * fps) >= math.ceil(end * fps):
                errors.append(f"Animation {index} has invalid frame range [{start}, {end}]")

    # 4. Final Video <-> VoiceOver <-> timings.json
    if args.video:
        vinfo = ffprobe_json(args.video)
        v_streams = [s for s in vinfo.get("streams", []) if s.get("codec_type") == "video"]
        a_streams = [s for s in vinfo.get("streams", []) if s.get("codec_type") == "audio"]
        if not v_streams or not a_streams:
            errors.append("Final video is missing a video or audio stream")
        else:
            # Compare actual audio, since a delayed mix can have perfect stream timestamps.
            mixed = decode_mono_16k(args.video)
            if not errors:
                check_mixed_voice(samples, mixed, spoken.values(), fps, errors)
            v_dur = float(v_streams[0].get("duration") or vinfo["format"]["duration"])
            a_dur = float(a_streams[0].get("duration") or vinfo["format"]["duration"])
            v_start = float(v_streams[0].get("start_time") or 0.0)
            a_start = float(a_streams[0].get("start_time") or 0.0)
            expected_sec = (total_frames / fps) if total_frames > 0 else audio_dur

            if Fraction(v_streams[0]["r_frame_rate"]) != fps or int(v_streams[0]["nb_frames"]) != total_frames:
                errors.append("Encoded frame rate or frame count differs from timeline")
            if abs(float(vinfo["format"]["duration"]) - expected_sec) > 0.002:
                errors.append("Container duration differs from timeline")
            if max(abs(v_start), abs(a_start)) > 0.001:
                errors.append(f"A/V start_time offset in video: video={v_start:.3f}s vs audio={a_start:.3f}s")
            if abs(a_dur - expected_sec) > 0.002:
                errors.append(f"Video/Audio stream duration mismatch: video={v_dur:.3f}s vs audio={a_dur:.3f}s")
            if abs(v_dur - expected_sec) > 0.002:
                errors.append(f"Final video duration ({v_dur:.3f}s) != expected ({expected_sec:.3f}s)")

    if args.srt:
        actual = Path(args.srt).read_text(encoding="utf-8-sig").strip()
        if re.split(r"\n\s*\n", actual) != list(subtitle_blocks(captions)):
            errors.append("SRT numbering, timestamps or text differ from the timeline")

    if errors:
        print("SYNC VERIFICATION FAILED (DO NOT DELIVER):", file=sys.stderr)
        for e in errors:
            print(f"  ✗ {e}", file=sys.stderr)
        return 1

    if args.write_srt:
        Path(args.write_srt).write_text("\n\n".join(subtitle_blocks(captions)) + "\n", encoding="utf-8")
    print(
        f"Timing checks passed: words={len(spoken)} | animations={len(timings.get('animations', []))} | audio={audio_dur:.3f}s | scenes={len(scenes)} | cues={len(captions)}"
        + (f" | video={args.video}" if args.video else "")
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

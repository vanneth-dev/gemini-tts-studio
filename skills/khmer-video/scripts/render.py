"""Run in a new project with assets/audio/voice.wav and assets/cues. macOS."""
import argparse
from contextlib import ExitStack
import json
import math
from pathlib import Path
import re
import shutil
import subprocess as sp
import sys
import tempfile

parser = argparse.ArgumentParser()
parser.add_argument('--reference', action='store_true', help='Replay the original 47.59 s Database Index example')
parser.add_argument('--scene', type=Path, help='Custom Cocoa animation source')
parser.add_argument('--avatar-pack', type=Path, help='Approved aligned talking-avatar PNG folder')
parser.add_argument('--no-sfx', action='store_true', help='Mute synthesized effects')
music = parser.add_mutually_exclusive_group()
music.add_argument('--no-bgm', action='store_true', help='Ignore background music in assets/audio')
music.add_argument('--bgm', type=Path, help='Optional background music (.mp3/.wav) mixed with sidechain voice ducking')
parser.add_argument('--draft', action='store_true', help='Fast 540x960 @ 15fps preview render to output/draft.mp4')
args = parser.parse_args()

here = Path(__file__).resolve().parent
audio = Path('assets/audio/voice.wav')
output = Path('output')
output.mkdir(exist_ok=True)


def duration(path):
    return float(sp.check_output([
        'ffprobe', '-v', 'error', '-show_entries', 'format=duration',
        '-of', 'csv=p=0', str(path)
    ]))


def measure_loudnorm(path):
    """Measure integrated LUFS and return a zero-latency linear gain filter (avoids loudnorm's 80ms buffer)."""
    try:
        res = sp.run([
            'ffmpeg', '-hide_banner', '-i', str(path),
            '-af', 'loudnorm=I=-16:TP=-2:LRA=9:print_format=json',
            '-f', 'null', '-'
        ], capture_output=True, text=True, check=True)
        m = re.search(r'\{[^{}]*"input_i"[^{}]*\}', res.stderr, re.S)
        if not m:
            return None
        data = json.loads(m.group(0))
        gain_db = max(-12.0, min(12.0, -16.0 - float(data['input_i'])))
        return f"volume={gain_db:.2f}dB"
    except Exception:
        return None


def pick_video_encoder(draft: bool):
    """Auto-select fastest hardware GPU encoder (VideoToolbox / NVENC) with clean libx264 fallback."""
    if draft:
        return ['-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '26', '-pix_fmt', 'yuv420p']
    try:
        encs = sp.check_output(['ffmpeg', '-hide_banner', '-encoders'], text=True, stderr=sp.DEVNULL)
    except Exception:
        encs = ''
    if sys.platform == 'darwin' and 'h264_videotoolbox' in encs:
        try:
            probe = sp.run(
                ['ffmpeg', '-v', 'error', '-f', 'lavfi', '-i', 'color=c=black:s=128x128:d=0.1',
                 '-frames:v', '1', '-c:v', 'h264_videotoolbox', '-f', 'null', '-'],
                stdout=sp.DEVNULL, stderr=sp.DEVNULL, timeout=5
            )
            if probe.returncode == 0:
                return ['-c:v', 'h264_videotoolbox', '-b:v', '8M', '-pix_fmt', 'yuv420p']
        except Exception:
            pass
    if 'h264_nvenc' in encs and shutil.which('nvidia-smi'):
        try:
            if sp.run(['nvidia-smi'], stdout=sp.DEVNULL, stderr=sp.DEVNULL).returncode == 0:
                return ['-c:v', 'h264_nvenc', '-preset', 'p4', '-cq', '18', '-pix_fmt', 'yuv420p']
        except Exception:
            pass
    return ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '16', '-pix_fmt', 'yuv420p']


seconds = duration(audio)
timeline = None
if not args.reference and (Path("timings.json").exists() or not args.draft):
    if not Path("timings.json").is_file():
        parser.error("Final render needs timings.json. See RENDER.md or use --draft for a preview.")
    timeline = json.loads(Path("timings.json").read_text(encoding="utf-8"))
    if timeline["fps"] != 30:
        parser.error("The bundled Cocoa renderer requires 30 fps")
    frames = timeline["totalFrames"]
    verify = [sys.executable, str(here / "verify_sync.py"), "--audio", str(audio),
              "--timings", "timings.json"]
else:
    frames = math.ceil(seconds * 30) + (12 if args.reference else 0)
if args.reference and abs(seconds - 47.59) > .01:
    parser.error('Reference requires the original second take. Align new audio separately.')

rows = Path('assets/cues').read_text().splitlines()
last = -1
for i, row in enumerate(rows):
    cells = row.split('|')
    start = float(cells[0])
    if not (last < start < seconds) or (not i and start != 0):
        parser.error('Cue times must start at 0 and increase within the narration')
    if not 3 <= len(cells) <= 4 or not all(x.strip() for x in cells):
        parser.error(f'Invalid cue {i+1}')
    last = start
if not rows:
    parser.error('Empty cue list')

if timeline and [float(row.split("|")[0]) for row in rows] != [s["startSec"] for s in timeline["scenes"]]:
    parser.error("assets/cues must match every scene start in timings.json")

has_shots = timeline and any("shot" in scene for scene in timeline["scenes"])
if has_shots:
    if args.scene:
        parser.error("Camera shots use the bundled compositor. Omit --scene.")
    if any("shot" in scene and "~" in row.split("|")[1] for row, scene in zip(rows, timeline["scenes"])):
        parser.error("Use a title without cards for camera shots")

if timeline and args.scene is None:
    cards = {f"scene:{i}/card:{j}": scene
             for i, (row, scene) in enumerate(zip(rows, timeline["scenes"]), 1)
             for j in range(1, len(row.split("|")[1].split("~")))}
    for event in timeline.get("animations", []):
        target = event.get("target")
        scene = cards.pop(target, None)
        if not scene:
            parser.error(f"Unknown or duplicate card target {target}. Use --scene for custom animations.")
        if not scene["startSec"] <= event["startSec"] < event["endSec"] <= scene["endSec"]:
            parser.error(f"Animation {target} falls outside its scene")
    if cards:
        parser.error(f"Missing spoken triggers for {', '.join(cards)}. See RENDER.md.")

if args.reference:
    ref = here.parent / 'references/database-index'
    if not ref.exists():
        parser.error('Reference fixture directory references/database-index is not installed.')
    if rows != (ref / 'assets/cues').read_text().splitlines():
        parser.error('Use the original cues for reference mode')
    scene, mix = ref / 'frame.m', ref / 'cmd/mix.go'
else:
    scene, mix = args.scene or here / 'scene.m', here / 'mixer/mix.go'

with tempfile.TemporaryDirectory(dir=output) as temp:
    staging = Path(temp)
    srt = staging / ("draft.srt" if args.draft else "captions.srt")
    if timeline:
        sp.run(verify + ["--write-srt", str(srt)], check=True)
    exe = str(staging / 'frames')
    sp.run(['clang', '-O2', '-fobjc-arc', '-framework', 'Cocoa', '-framework', 'CoreText', str(scene), '-o', exe], check=True)
    mix_args = ['go', 'run', str(mix), str(frames)]
    if not args.reference:
        mix_args.append("--timed" if timeline else str(srt))
    sp.run(mix_args, check=True)

    target = staging / ('draft.mp4' if args.draft else 'reel.mp4')
    bgm = args.bgm
    if bgm is not None and not bgm.is_file():
        parser.error(f"Missing background track: {bgm}")
    if bgm is None and not args.no_bgm:
        for cand in (Path('assets/audio/bgm.mp3'), Path('assets/audio/bgm.wav')):
            if cand.exists():
                bgm = cand
                break

    total_sec = frames / 30.0
    fade_out_start = max(0.0, total_sec - 1.2)
    loudnorm_filter = measure_loudnorm(audio)
    voice_chain = (loudnorm_filter + ',' if loudnorm_filter else '') + f'aresample=48000,apad=whole_len={frames * 1600}'

    ff_inputs = [
        '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', '1080x1920',
        '-r', '30', '-i', '-', '-i', str(audio), '-f', 's16le', '-ar', '48000', '-ac', '1',
        '-i', 'assets/audio/sfx.pcm'
    ]
    effects = '[2:a]volume=0[s];' if args.no_sfx else '[2:a]volume=0.55[s];'
    if bgm is not None:
        ff_inputs += ['-stream_loop', '-1', '-i', str(bgm)]
        filters = (
            f'[1:a]{voice_chain},asplit=2[v][vsc];'
            f'{effects}'
            f'[3:a]aresample=48000,atrim=0:{total_sec:.6f},afade=t=in:st=0:d=1.0,afade=t=out:st={fade_out_start:.3f}:d=1.2,volume=0.14[braw];'
            '[braw][vsc]sidechaincompress=threshold=0.03:ratio=5:attack=25:release=250:makeup=1[b];'
            f'[v][s][b]amix=inputs=3:normalize=0,alimiter=limit=0.9:level=false:latency=false,atrim=0:{total_sec:.6f}[a]'
        )
    else:
        filters = (
            f'[1:a]{voice_chain}[v];'
            f'{effects}'
            f'[v][s]amix=inputs=2:normalize=0,alimiter=limit=0.9:level=false:latency=false,atrim=0:{total_sec:.6f}[a]'
        )

    video = "0:v"
    if args.avatar_pack:
        from avatar import render_avatar
        presenter = staging / "presenter.mov"
        render_avatar(args.avatar_pack, audio, presenter)
        avatar_index = 4 if bgm is not None else 3
        ff_inputs += ["-i", str(presenter)]
        filters += (f";[{avatar_index}:v]scale=320:-2[host];"
                    "[0:v][host]overlay=54:1410-h:eof_action=pass[composite]")
        video = "[composite]"
    if args.draft:
        filters += f";{video if args.avatar_pack else '[0:v]'}scale=540:960,fps=15[preview]"
        video = "[preview]"
    venc_args = pick_video_encoder(args.draft)

    with ExitStack() as processes:
        source = None
        if has_shots:
            source = processes.enter_context(sp.Popen(
                [sys.executable, here / "shots.py", staging / "camera"], stdout=sp.PIPE))
        proc = processes.enter_context(sp.Popen(
            [exe, str(frames)] + (["timings.json"] if timeline else []),
            stdin=source.stdout if source else None, stdout=sp.PIPE))
        if source:
            source.stdout.close()
        sp.run(
            ['ffmpeg', '-v', 'error', '-y'] + ff_inputs +
            ['-filter_complex', filters, '-map', video, '-map', '[a]'] +
            venc_args +
            ['-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', str(target)],
            stdin=proc.stdout, check=True
        )
        if proc.wait() or (source and source.wait()):
            raise RuntimeError('Frame renderer failed')

    tolerance = 0.12 if args.draft else 0.05
    if abs(duration(target) - total_sec) > tolerance:
        raise RuntimeError('Duration mismatch')
    if timeline and not args.draft:
        sp.run(verify + ["--srt", str(srt), "--video", str(target)], check=True)
    target.replace(output / target.name)
    if not args.reference:
        srt.replace(output / srt.name)
    print(output / target.name, frames, 'frames', '(draft)' if args.draft else f"({venc_args[1]})")

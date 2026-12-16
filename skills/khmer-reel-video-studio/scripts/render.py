"""Run in a new project with assets/audio/voice.wav and assets/cues. macOS."""
import argparse
import math
from pathlib import Path
import subprocess as sp
import tempfile

parser = argparse.ArgumentParser()
parser.add_argument('--reference', action='store_true', help='Replay the original 47.59 s Database Index example')
parser.add_argument('--scene', type=Path, help='Custom Cocoa animation source')
parser.add_argument('--bgm', type=Path, help='Optional background music (.mp3/.wav) mixed at low ducked level')
args = parser.parse_args()
here = Path(__file__).resolve().parent
audio = Path('assets/audio/voice.wav')
output = Path('output')
output.mkdir(exist_ok=True)
def duration(path):
    return float(sp.check_output(['ffprobe','-v','error','-show_entries','format=duration',
                                  '-of','csv=p=0',str(path)]))
seconds = duration(audio)
frames = math.ceil(seconds * 30) + 12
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
if args.reference:
    ref = here.parent/'references/database-index'
    if rows != (ref/'assets/cues').read_text().splitlines():
        parser.error('Use the original cues for reference mode')
    scene, mix = ref/'frame.m', ref/'cmd/mix.go'
else:
    scene, mix = args.scene or here/'scene.m', here/'mixer/mix.go'
with tempfile.TemporaryDirectory() as temp:
    exe = str(Path(temp)/'frames')
    sp.run(['clang','-O2','-fobjc-arc','-framework','Cocoa',str(scene),'-o',exe],check=True)
    sp.run(['go','run',str(mix),str(frames)],check=True)
    target = output/'reel.mp4'
    bgm = args.bgm
    if bgm is None:
        for cand in (Path('assets/audio/bgm.mp3'), Path('assets/audio/bgm.wav')):
            if cand.exists():
                bgm = cand
                break
    total_sec = frames / 30.0
    fade_out_start = max(0.0, total_sec - 1.2)
    ff_inputs = ['-f','rawvideo','-pix_fmt','rgba','-s','1080x1920',
                 '-r','30','-i','-','-i',str(audio),'-f','s16le','-ar','48000','-ac','1',
                 '-i','assets/audio/sfx.pcm']
    if bgm is not None and bgm.exists():
        ff_inputs += ['-stream_loop','-1','-i',str(bgm)]
        filters = (
            '[1:a]loudnorm=I=-16:TP=-2:LRA=9,aresample=48000,apad=whole_len=' + str(frames*1600) + '[v];'
            '[2:a]volume=0.55[s];'
            f'[3:a]aresample=48000,atrim=0:{total_sec:.3f},afade=t=in:st=0:d=1.0,afade=t=out:st={fade_out_start:.3f}:d=1.2,volume=0.09[b];'
            '[v][s][b]amix=inputs=3:normalize=0,alimiter=limit=0.9:level=false:latency=true[a]'
        )
    else:
        filters = ('[1:a]loudnorm=I=-16:TP=-2:LRA=9,aresample=48000,apad=whole_len='
                   + str(frames*1600) + '[v];[2:a]volume=0.55[s];[v][s]amix=inputs=2:normalize=0,'
                   'alimiter=limit=0.9:level=false:latency=true[a]')
    with sp.Popen([exe,str(frames)],stdout=sp.PIPE) as proc:
        sp.run(['ffmpeg','-v','error','-y'] + ff_inputs + [
                '-filter_complex',filters,'-map','0:v','-map','[a]',
                '-c:v','libx264','-preset','veryfast','-crf','16','-pix_fmt','yuv420p',
                '-c:a','aac','-b:a','160k','-movflags','+faststart',str(target)],
               stdin=proc.stdout,check=True)
        if proc.wait():
            raise RuntimeError('Frame renderer failed')
    if abs(duration(target)-frames/30) > .05:
        raise RuntimeError('Duration mismatch')
    print(target, frames, 'frames')

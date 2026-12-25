"""Render an aligned avatar pack to a transparent video on the narration clock."""
import argparse
from pathlib import Path
import subprocess

import numpy as np
from PIL import Image

from lipsync_curve import generate_lipsync


def mouth_region(closed, soft):
    changed = np.max(np.abs(closed.astype(np.int16) - soft), axis=2) > 35
    y, x = np.where(changed)
    if not len(x):
        raise ValueError("Closed and talking poses must have distinct lips")
    left, right = np.percentile(x, [0.5, 99.5])
    width = right - left
    cx, cy = round((left + right) / 2), round(float(np.median(y)))
    if width < 12 or width > closed.shape[1] * 0.5 or np.ptp(y) > width:
        raise ValueError("Use aligned poses with changes confined to the mouth")
    if not width/2 < cy < len(closed)-width/2:
        raise ValueError("Mouth must be fully inside the avatar frame")
    return cx, cy, width


def jaw_pose(soft, cx, cy, width, amount):
    """Keep upper teeth fixed and lower the lip around the mouth corners."""
    h, w = soft.shape[:2]
    left, right = max(0, int(cx-width)), min(w, int(cx+width))
    top, bottom = max(0, int(cy-width/3)), min(h, int(cy+width))
    y, x = np.mgrid[top:bottom, left:right]
    u = (x - cx) / (width / 2)
    # Anchor the hinge inside the dark seam just below the front teeth.
    band = max(2, round(width * 0.06))
    center = soft[cy-band:cy+band+1, cx-band:cx+band+1, :3]
    seam = cy - band + np.argmin(center.mean(axis=(1, 2)))
    edge = seam - 0.085 * width * u**2
    drop = amount * width * 0.205 * np.maximum(0, 1-u**2)**1.35
    falloff = np.clip(1-(y-edge-drop-width*0.2)/(width*0.67), 0, 1)
    src = np.where(y > edge, np.maximum(edge, y-drop*falloff), y)
    lo = np.floor(src).astype(int)
    alpha = (src-lo)[..., None]
    patch = soft[lo, x]*(1-alpha) + soft[np.minimum(lo+1,h-1), x]*alpha
    # The cavity opens behind the lower lip, with a softly lit tongue near its base.
    inside = np.clip(np.minimum(y-edge, edge+drop-y), 0, 1)[..., None]
    tongue = np.clip((y-edge-drop*0.57)/(width*0.08) - u**2, 0, 1)[..., None]
    cavity = np.array([44, 12, 16]) + tongue*np.array([78, 33, 31])
    patch[..., :3] = patch[..., :3]*(1-inside) + cavity*inside
    result = soft.copy()
    result[top:bottom, left:right] = patch
    return result


def render_avatar(pack, audio, output, fps=30):
    def load(name):
        with Image.open(pack / f"avatar_{name}.png") as image:
            return np.array(image.convert("RGBA"))

    closed, soft = load("closed"), load("talk_soft")
    blink = load("blink") if (pack / "avatar_blink.png").exists() else closed
    mid = load("talk_mid") if (pack / "avatar_talk_mid.png").exists() else soft
    if any(p.shape != closed.shape for p in (soft, mid, blink)):
        raise ValueError("All avatar poses need identical framing and dimensions")
    cx, cy, width = mouth_region(closed, soft)
    lower = slice(max(0, int(cy-width*0.4)), min(len(closed), int(cy+width)))
    use_jaw = np.max(np.abs(mid[lower].astype(np.int16) - soft[lower])) < 12
    poses = {"avatar_closed": closed, "avatar_talk_soft": soft, "avatar_talk_mid": mid}
    curve = generate_lipsync(str(audio), fps)
    h, w = closed.shape[:2]
    cmd = ["ffmpeg", "-v", "error", "-n", "-f", "rawvideo", "-pix_fmt", "rgba",
           "-s", f"{w}x{h}", "-r", str(fps), "-i", "-", "-c:v", "qtrle", str(output)]
    with subprocess.Popen(cmd, stdin=subprocess.PIPE) as proc:
        for frame in curve["frames"]:
            a, b = frame["fromSprite"], frame["toSprite"]
            alpha = frame["blendAlpha"]
            if use_jaw and b == "avatar_talk_mid":
                image = jaw_pose(soft, cx, cy, width, alpha)
            else:
                image = closed.copy()
                image[lower] = (1-alpha)*poses[a][lower] + alpha*poses[b][lower]
            if frame["blink"]:
                eyes = slice(0, lower.start)
                k = frame["blink"]
                image[eyes] = (1-k)*closed[eyes] + k*blink[eyes]
            proc.stdin.write(image.tobytes())
        proc.stdin.close()
        if proc.wait():
            raise RuntimeError("Avatar encoding failed")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pack", type=Path)
    parser.add_argument("audio", type=Path)
    parser.add_argument("output", type=Path, help="New transparent .mov file")
    parser.add_argument("--fps", type=int, choices=(30, 60), default=30)
    args = parser.parse_args()
    render_avatar(args.pack, args.audio, args.output, args.fps)

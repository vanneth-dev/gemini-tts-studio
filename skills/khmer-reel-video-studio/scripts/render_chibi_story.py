#!/usr/bin/env python3
"""
Chibi Story Stick-Cartoon Renderer (9:16, 1080x1920 @ 30fps).
Combines Flat 2D Vector Chibi characters with full-bleed multi-scene Story
Stick-Cartoon backdrops, rigged stick limbs, 180-2400 Hz Khmer vowel-band
lip-sync, comic speech bubbles, and bold outlined Khmer+English captions.
"""
import argparse
import json
import math
import os
import subprocess
import wave
import numpy as np
from PIL import Image, ImageDraw, ImageFont

W, H = 1080, 1920
FPS = 30

def _pick_font(candidates):
    for p in candidates:
        if os.path.exists(p):
            return p
    return candidates[-1]

KHMER_FONT = _pick_font([
    "/Users/vannethtak/Library/Fonts/NotoSansKhmer-Bold.ttf",
    "/Library/Fonts/NotoSansKhmer-Bold.ttf",
    "/System/Library/Fonts/Supplemental/Khmer Sangam MN.ttf",
    "/usr/share/fonts/truetype/noto/NotoSansKhmer-Bold.ttf",
])
LATIN_FONT = _pick_font([
    "/Users/vannethtak/Library/Fonts/NotoSans-Bold.ttf",
    "/Library/Fonts/NotoSans-Bold.ttf",
    "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
    "/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf",
])

C_NAVY = (13, 21, 38)
C_SKIN = (253, 224, 197)
C_BLUSH = (244, 151, 142)
C_YELLOW = (250, 204, 21)
C_TEAL = (45, 212, 191)
C_WHITE = (255, 255, 255)
C_AMBER = (245, 176, 65)

_FONTS = {}

def get_font(path, size):
    k = (path, size)
    if k not in _FONTS:
        _FONTS[k] = ImageFont.truetype(path, size)
    return _FONTS[k]

def is_khmer(ch):
    o = ord(ch)
    return (0x1780 <= o <= 0x17FF) or (0x19E0 <= o <= 0x19FF)

def split_runs(text):
    runs, cur, cur_k = [], [], None
    for ch in text:
        if ch.isspace():
            cur.append(ch)
            if cur_k is None:
                cur_k = False
            continue
        k = is_khmer(ch)
        if cur_k is None or k == cur_k:
            cur_k = k
            cur.append(ch)
        else:
            runs.append((cur_k, "".join(cur)))
            cur, cur_k = [ch], k
    if cur:
        runs.append((cur_k if cur_k is not None else False, "".join(cur)))
    return runs

def measure_mixed(draw, text, size):
    total = 0
    for k, seg in split_runs(text):
        f = get_font(KHMER_FONT if k else LATIN_FONT, size)
        bb = draw.textbbox((0, 0), seg, font=f)
        total += (bb[2] - bb[0])
    return total

def draw_mixed(draw, x, y, text, size, fill, anchor="mm", stroke_width=0, stroke_fill=None):
    total = measure_mixed(draw, text, size)
    cx = x - total / 2.0 if anchor.startswith("m") else (x - total if anchor.startswith("r") else x)
    for k, seg in split_runs(text):
        f = get_font(KHMER_FONT if k else LATIN_FONT, size)
        dy = 0 if k else int(size * 0.04)
        kw = {"font": f, "fill": fill, "anchor": "lm"}
        if stroke_width > 0 and stroke_fill is not None:
            kw["stroke_width"] = stroke_width
            kw["stroke_fill"] = stroke_fill
        draw.text((cx, y + dy), seg, **kw)
        bb = draw.textbbox((0, 0), seg, font=f)
        cx += (bb[2] - bb[0])

def wrap_mixed(draw, text, size, max_w):
    lines, cur = [], ""
    for w in text.split(" "):
        cand = (cur + " " + w).strip()
        if measure_mixed(draw, cand, size) <= max_w or not cur:
            cur = cand
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines

def compute_lip_envelope(wav_path, total_frames, fps):
    with wave.open(wav_path, "rb") as wf:
        sr, nch = wf.getframerate(), wf.getnchannels()
        raw = wf.readframes(wf.getnframes())
    samples = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
    if nch > 1:
        samples = samples.reshape(-1, nch).mean(axis=1)
    win = int(sr / fps)
    freqs = np.fft.rfftfreq(win, 1.0 / sr)
    band = (freqs >= 180.0) & (freqs <= 2400.0)
    env = np.zeros(total_frames, dtype=np.float32)
    for i in range(total_frames):
        seg = samples[i * win:(i + 1) * win]
        if len(seg) < win:
            seg = np.pad(seg, (0, win - len(seg)))
        spec = np.abs(np.fft.rfft(seg * np.hanning(win)))
        env[i] = float(np.sqrt(np.mean(spec[band] ** 2)))
    p95 = np.percentile(env, 95) if np.max(env) > 0 else 1.0
    env = np.clip(env / max(p95, 1e-5), 0.0, 1.0)
    out = np.zeros_like(env)
    for i in range(total_frames):
        a = env[i - 1] if i > 0 else env[i]
        c = env[i + 1] if i + 1 < total_frames else env[i]
        out[i] = 0.25 * a + 0.5 * env[i] + 0.25 * c
    return out

def load_bg(path):
    if path and os.path.exists(path):
        im = Image.open(path).convert("RGB")
        iw, ih = im.size
        scale = max(W / iw, H / ih)
        nw, nh = int(iw * scale), int(ih * scale)
        im = im.resize((nw, nh), Image.LANCZOS)
        x0, y0 = (nw - W) // 2, (nh - H) // 2
        return im.crop((x0, y0, x0 + W, y0 + H))
    return Image.new("RGB", (W, H), (29, 41, 69))

def apply_camera(bg_img, zoom, pan_x, pan_y):
    if abs(zoom - 1.0) < 1e-3 and abs(pan_x) < 1e-3 and abs(pan_y) < 1e-3:
        return bg_img.copy()
    nw, nh = int(W * zoom), int(H * zoom)
    scaled = bg_img.resize((nw, nh), Image.BILINEAR)
    cx = max(0, min(nw - W, (nw - W) // 2 + int(pan_x * W)))
    cy = max(0, min(nh - H, (nh - H) // 2 + int(pan_y * H)))
    return scaled.crop((cx, cy, cx + W, cy + H))

def draw_chibi_character(draw, cx, base_y, t, lip_v, mood, shirt_color=C_YELLOW,
                         glasses=True, scale=1.0, label=None):
    bob = int(math.sin(t * 5.2) * (10 if mood in ("rant", "angry", "happy") else 5) * scale)
    cy = int(base_y + bob)
    s = scale

    # Rigged stick legs
    hip_y, foot_y = cy + int(310 * s), cy + int(455 * s)
    step = int(math.sin(t * 6.0) * 14 * s) if mood in ("rant", "happy") else 0
    draw.line([cx - int(55 * s), hip_y, cx - int(65 * s), foot_y - step], fill=C_NAVY, width=max(4, int(11 * s)))
    draw.line([cx + int(55 * s), hip_y, cx + int(65 * s), foot_y + step], fill=C_NAVY, width=max(4, int(11 * s)))
    draw.ellipse([cx - int(95 * s), foot_y - step - int(14 * s), cx - int(38 * s), foot_y - step + int(16 * s)], fill=C_NAVY)
    draw.ellipse([cx + int(38 * s), foot_y + step - int(14 * s), cx + int(95 * s), foot_y + step + int(16 * s)], fill=C_NAVY)

    # Pill torso
    tw, th = int(145 * s), int(215 * s)
    draw.rounded_rectangle([cx - tw, cy + int(115 * s), cx + tw, cy + int(115 * s) + th],
                           radius=int(95 * s), fill=shirt_color, outline=C_NAVY, width=max(4, int(9 * s)))

    # Rigged stick arms
    arm_w, hr_hand, sh_y = max(4, int(10 * s)), int(26 * s), cy + int(205 * s)
    if mood in ("rant", "angry", "shocked", "happy"):
        wave = int(math.sin(t * 13.0) * 26 * s)
        lx, ly = cx - int(255 * s), cy + int(45 * s) + wave
        rx, ry = cx + int(255 * s), cy + int(45 * s) - wave
        draw.line([cx - int(130 * s), sh_y, lx, ly], fill=C_NAVY, width=arm_w)
        draw.line([cx + int(130 * s), sh_y, rx, ry], fill=C_NAVY, width=arm_w)
        draw.ellipse([lx - hr_hand, ly - hr_hand, lx + hr_hand, ly + hr_hand], fill=C_WHITE, outline=C_NAVY, width=max(3, int(7 * s)))
        draw.ellipse([rx - hr_hand, ry - hr_hand, rx + hr_hand, ry + hr_hand], fill=C_WHITE, outline=C_NAVY, width=max(3, int(7 * s)))
    elif mood == "point":
        px, py = cx - int(240 * s), cy + int(75 * s) + int(math.sin(t * 5.0) * 10 * s)
        draw.line([cx - int(125 * s), sh_y, px, py], fill=C_NAVY, width=arm_w)
        draw.ellipse([px - hr_hand, py - hr_hand, px + hr_hand, py + hr_hand], fill=C_WHITE, outline=C_NAVY, width=max(3, int(7 * s)))
        draw.line([cx + int(125 * s), sh_y, cx + int(175 * s), sh_y + int(95 * s)], fill=C_NAVY, width=arm_w)
    elif mood == "praying":
        hy = cy + int(220 * s) + int(math.sin(t * 6.0) * 6 * s)
        draw.ellipse([cx - int(48 * s), hy - int(32 * s), cx + int(6 * s), hy + int(32 * s)], fill=C_SKIN, outline=C_NAVY, width=max(3, int(7 * s)))
        draw.ellipse([cx - int(6 * s), hy - int(32 * s), cx + int(48 * s), hy + int(32 * s)], fill=C_SKIN, outline=C_NAVY, width=max(3, int(7 * s)))
    else:
        sway = int(math.sin(t * 4.0) * 12 * s)
        draw.line([cx - int(130 * s), sh_y, cx - int(185 * s), sh_y + int(115 * s) + sway], fill=C_NAVY, width=arm_w)
        draw.line([cx + int(130 * s), sh_y, cx + int(185 * s), sh_y + int(115 * s) - sway], fill=C_NAVY, width=arm_w)
        draw.ellipse([cx - int(185 * s) - hr_hand, sh_y + int(115 * s) + sway - hr_hand,
                      cx - int(185 * s) + hr_hand, sh_y + int(115 * s) + sway + hr_hand], fill=C_WHITE, outline=C_NAVY, width=max(3, int(7 * s)))
        draw.ellipse([cx + int(185 * s) - hr_hand, sh_y + int(115 * s) - sway - hr_hand,
                      cx + int(185 * s) + hr_hand, sh_y + int(115 * s) - sway + hr_hand], fill=C_WHITE, outline=C_NAVY, width=max(3, int(7 * s)))

    # Chibi head + ears
    hw, hh = int(172 * s), int(156 * s)
    draw.ellipse([cx - hw - int(22 * s), cy - int(22 * s), cx - hw + int(22 * s), cy + int(30 * s)], fill=C_SKIN, outline=C_NAVY, width=max(4, int(8 * s)))
    draw.ellipse([cx + hw - int(22 * s), cy - int(22 * s), cx + hw + int(22 * s), cy + int(30 * s)], fill=C_SKIN, outline=C_NAVY, width=max(4, int(8 * s)))
    draw.ellipse([cx - hw, cy - hh, cx + hw, cy + hh], fill=C_SKIN, outline=C_NAVY, width=max(4, int(9 * s)))

    # Spiky flat-vector hair
    pts = [
        (cx - int(176 * s), cy - int(24 * s)), (cx - int(188 * s), cy - int(145 * s)),
        (cx - int(95 * s), cy - int(214 * s)), (cx - int(48 * s), cy - int(170 * s)),
        (cx + int(16 * s), cy - int(228 * s)), (cx + int(78 * s), cy - int(176 * s)),
        (cx + int(170 * s), cy - int(196 * s)), (cx + int(184 * s), cy - int(38 * s)),
        (cx + int(136 * s), cy - int(82 * s)), (cx + int(95 * s), cy - int(48 * s)),
        (cx + int(45 * s), cy - int(96 * s)), (cx - int(10 * s), cy - int(45 * s)),
        (cx - int(66 * s), cy - int(98 * s)), (cx - int(128 * s), cy - int(50 * s)),
    ]
    draw.polygon(pts, fill=C_NAVY)

    # Cheek blushes
    draw.ellipse([cx - int(134 * s), cy + int(38 * s), cx - int(84 * s), cy + int(62 * s)], fill=C_BLUSH)
    draw.ellipse([cx + int(84 * s), cy + int(38 * s), cx + int(134 * s), cy + int(62 * s)], fill=C_BLUSH)

    # Glasses + eyes
    lx, rx, gy, gl_r = cx - int(68 * s), cx + int(68 * s), cy + int(4 * s), int(60 * s)
    if glasses:
        draw.ellipse([lx - gl_r, gy - gl_r, lx + gl_r, gy + gl_r], fill=C_WHITE, outline=C_NAVY, width=max(4, int(8 * s)))
        draw.ellipse([rx - gl_r, gy - gl_r, rx + gl_r, gy + gl_r], fill=C_WHITE, outline=C_NAVY, width=max(4, int(8 * s)))
        draw.line([lx + gl_r - 3, gy, rx - gl_r + 3, gy], fill=C_NAVY, width=max(4, int(8 * s)))

    blink = ((t % 3.4) > 3.24) and mood not in ("shocked", "horror")
    if blink or mood == "praying":
        for ex in (lx, rx):
            draw.arc([ex - int(25 * s), gy - int(12 * s), ex + int(25 * s), gy + int(20 * s)], start=10, end=170, fill=C_NAVY, width=max(3, int(7 * s)))
    elif mood == "happy":
        for ex in (lx, rx):
            draw.arc([ex - int(25 * s), gy - int(18 * s), ex + int(25 * s), gy + int(18 * s)], start=190, end=350, fill=C_NAVY, width=max(3, int(7 * s)))
    elif mood == "horror":
        for ex in (lx, rx):
            draw.ellipse([ex - int(8 * s), gy - int(8 * s), ex + int(8 * s), gy + int(8 * s)], fill=C_NAVY)
    else:
        pr = int(12 * s)
        for ex in (lx, rx):
            draw.ellipse([ex - pr, gy - pr, ex + pr, gy + pr], fill=C_NAVY)

    # Eyebrows
    if mood in ("angry", "rant"):
        draw.line([lx - int(36 * s), gy - int(72 * s), lx + int(26 * s), gy - int(46 * s)], fill=C_NAVY, width=max(4, int(9 * s)))
        draw.line([rx + int(36 * s), gy - int(72 * s), rx - int(26 * s), gy - int(46 * s)], fill=C_NAVY, width=max(4, int(9 * s)))
    elif mood in ("shocked", "horror", "praying"):
        draw.line([lx - int(32 * s), gy - int(58 * s), lx + int(26 * s), gy - int(74 * s)], fill=C_NAVY, width=max(4, int(8 * s)))
        draw.line([rx + int(32 * s), gy - int(58 * s), rx - int(26 * s), gy - int(74 * s)], fill=C_NAVY, width=max(4, int(8 * s)))

    # Vowel-synced mouth
    my = cy + int(94 * s)
    if lip_v > 0.14:
        mw, mh = int((20 + lip_v * 20) * s), int((10 + lip_v * 30) * s)
        draw.ellipse([cx - mw, my - mh, cx + mw, my + mh], fill=C_NAVY)
        if mh > int(18 * s):
            draw.ellipse([cx - mw // 2, my + mh // 4, cx + mw // 2, my + mh - 2], fill=(239, 108, 108))
    elif mood == "horror":
        draw.ellipse([cx - int(26 * s), my - int(24 * s), cx + int(26 * s), my + int(28 * s)], fill=C_NAVY)
    elif mood == "happy":
        draw.arc([cx - int(38 * s), my - int(22 * s), cx + int(38 * s), my + int(26 * s)], start=15, end=165, fill=C_NAVY, width=max(4, int(8 * s)))
    else:
        draw.line([cx - int(24 * s), my + 4, cx + int(24 * s), my + 4], fill=C_NAVY, width=max(4, int(8 * s)))

    if mood in ("shocked", "rant", "horror"):
        q_bob = int(math.sin(t * 10.0) * 8)
        f_q = get_font(LATIN_FONT, int(68 * s))
        draw.text((cx + int(180 * s), cy - int(120 * s) + q_bob), "?!", font=f_q, fill=C_AMBER, stroke_width=5, stroke_fill=C_NAVY)

    if label:
        f_lb = get_font(LATIN_FONT, 26)
        bw = measure_mixed(draw, label, 26) + 40
        by = cy - int(258 * s)
        draw.rounded_rectangle([cx - bw // 2, by - 26, cx + bw // 2, by + 26], radius=16, fill=shirt_color, outline=C_NAVY, width=5)
        draw.text((cx, by), label, font=f_lb, fill=C_NAVY, anchor="mm")

def draw_speech_bubble(draw, text, cx, cy):
    if not text:
        return
    sz = 36
    lines = wrap_mixed(draw, text, sz, 560)
    max_w = max(measure_mixed(draw, ln, sz) for ln in lines)
    pad_x, pad_y, line_h = 36, 24, int(sz * 1.38)
    bw, bh = int(max_w + pad_x * 2), int(len(lines) * line_h + pad_y * 2)
    x0, y0, x1, y1 = cx - bw // 2, cy - bh // 2, cx + bw // 2, cy + bh // 2
    draw.rounded_rectangle([x0, y0, x1, y1], radius=28, fill=C_WHITE, outline=C_NAVY, width=7)
    tail = [(cx - 18, y1 - 2), (cx + 18, y1 - 2), (cx - 4, y1 + 32)]
    draw.polygon(tail, fill=C_WHITE)
    draw.line([tail[0], tail[2], tail[1]], fill=C_NAVY, width=7)
    start_y = y0 + pad_y + line_h // 2
    for idx, ln in enumerate(lines):
        draw_mixed(draw, cx, start_y + idx * line_h, ln, sz, C_NAVY, anchor="mm")

def draw_outlined_caption(draw, text, progress):
    if text:
        sz = 50
        lines = wrap_mixed(draw, text, sz, W - 120)
        while len(lines) > 2 and sz > 32:
            sz -= 2
            lines = wrap_mixed(draw, text, sz, W - 120)
        line_h = int(sz * 1.44)
        base_y = 1665 if len(lines) == 1 else 1630
        for idx, ln in enumerate(lines):
            draw_mixed(draw, W // 2, base_y + idx * line_h, ln, sz, C_WHITE, anchor="mm",
                       stroke_width=7, stroke_fill=C_NAVY)
    bx0, by0, bx1, by1 = 120, 1795, W - 120, 1808
    draw.rounded_rectangle([bx0, by0, bx1, by1], radius=6, fill=C_NAVY)
    fx = bx0 + int((bx1 - bx0) * max(0.0, min(1.0, progress)))
    if fx > bx0 + 8:
        draw.rounded_rectangle([bx0, by0, fx, by1], radius=6, fill=C_YELLOW)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--storyboard", required=True)
    ap.add_argument("--timings", required=True)
    ap.add_argument("--voice", required=True)
    ap.add_argument("--audio", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--previews", default="")
    args = ap.parse_args()

    with open(args.storyboard, "r", encoding="utf-8") as f:
        sb = json.load(f)
    with open(args.timings, "r", encoding="utf-8") as f:
        timings = json.load(f)

    total_frames, duration = timings["totalFrames"], timings["durationSec"]
    captions, scenes = timings["captions"], sb["scenes"]
    lip_env = compute_lip_envelope(args.voice, total_frames, FPS)

    bg_cache = {sc.get("background", ""): load_bg(sc.get("background", "")) for sc in scenes}
    if args.previews:
        os.makedirs(args.previews, exist_ok=True)
    preview_map = {
        min(total_frames - 1, max(0, int(((sc["startSec"] + sc["endSec"]) / 2.0) * FPS))): f"scene_{i + 1:02d}.png"
        for i, sc in enumerate(scenes)
    }

    cmd = [
        "ffmpeg", "-y",
        "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS),
        "-i", "-", "-i", args.audio,
        "-map", "0:v:0", "-map", "1:a:0",
        "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
        "-movflags", "+faststart", "-t", f"{duration:.3f}", args.out,
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)

    for fi in range(total_frames):
        t, lip_v = fi / FPS, float(lip_env[fi])
        sc = next((c for c in scenes if c["startSec"] <= t < c["endSec"]), scenes[-1])
        sc_p = max(0.0, min(1.0, (t - sc["startSec"]) / max(0.001, sc["endSec"] - sc["startSec"])))
        z0, z1 = sc.get("zoom", [1.0, 1.06])
        px0, px1 = sc.get("panX", [0.0, 0.0])

        img = apply_camera(bg_cache[sc.get("background", "")], z0 + (z1 - z0) * sc_p, px0 + (px1 - px0) * sc_p, 0.0)
        draw = ImageDraw.Draw(img)

        badge = sc.get("badge", "")
        if badge:
            f_b = get_font(LATIN_FONT, 28)
            bw = measure_mixed(draw, badge, 28) + 54
            draw.rounded_rectangle([W // 2 - bw // 2, 115, W // 2 + bw // 2, 175], radius=28, fill=C_NAVY, outline=C_YELLOW, width=4)
            draw.text((W // 2, 145), badge, font=f_b, fill=C_YELLOW, anchor="mm")

        second = sc.get("secondChar")
        if second:
            draw_chibi_character(draw, 335, 960, t, lip_v, sc.get("mood", "horror"), C_YELLOW, True, 0.88, sc.get("label"))
            draw_chibi_character(draw, 765, 975, t, 0.0, second.get("mood", "point"), C_TEAL, False, 0.84, second.get("label"))
        else:
            draw_chibi_character(draw, 540, 955, t, lip_v, sc.get("mood", "rant"), C_YELLOW, True, 1.0, sc.get("label"))

        if sc.get("bubble"):
            draw_speech_bubble(draw, sc["bubble"], 540, 490)

        cap_txt = next((c["text"] for c in captions if c["startSec"] <= t <= c["endSec"]), "")
        draw_outlined_caption(draw, cap_txt, t / duration)

        if args.previews and fi in preview_map:
            img.save(os.path.join(args.previews, preview_map[fi]))
        proc.stdin.write(img.tobytes())

    proc.stdin.close()
    if proc.wait() != 0:
        raise RuntimeError("ffmpeg encode failed")

if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""
Stickman Animation Video Renderer (Local, Zero-API, Deterministic)
Renders a storyboard JSON into an MP4 video with articulated stickman rigs,
expressive faces, props, speech bubbles, camera motion, captions, and SFX.

Dependencies: Python 3, Pillow (PIL), NumPy, FFmpeg.
"""

import argparse
import json
import math
import os
import subprocess
import sys
import tempfile
import wave
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
from PIL import Image, ImageDraw, ImageFont

# ---------------------------------------------------------------------------
# Themes & Color Palettes
# ---------------------------------------------------------------------------
THEMES: Dict[str, Dict[str, Any]] = {
    "whiteboard": {
        "bg": (250, 250, 247),
        "grid": (235, 236, 232),
        "ground": (210, 212, 208),
        "ink": (30, 32, 38),
        "accent": (37, 99, 235),
        "accent2": (239, 68, 68),
        "accent3": (16, 185, 129),
        "bubble_bg": (255, 255, 255),
        "bubble_border": (30, 32, 38),
        "caption_bg": (20, 22, 28, 215),
        "caption_fg": (255, 255, 255),
    },
    "dark": {
        "bg": (18, 21, 28),
        "grid": (30, 35, 46),
        "ground": (52, 60, 76),
        "ink": (242, 245, 250),
        "accent": (56, 189, 248),
        "accent2": (248, 113, 113),
        "accent3": (52, 211, 153),
        "bubble_bg": (30, 36, 48),
        "bubble_border": (220, 228, 240),
        "caption_bg": (0, 0, 0, 210),
        "caption_fg": (255, 255, 255),
    },
    "notebook": {
        "bg": (253, 251, 242),
        "grid": (214, 228, 245),
        "margin": (238, 175, 175),
        "ground": (165, 180, 200),
        "ink": (28, 42, 74),
        "accent": (220, 38, 38),
        "accent2": (217, 119, 6),
        "accent3": (22, 163, 74),
        "bubble_bg": (255, 254, 248),
        "bubble_border": (28, 42, 74),
        "caption_bg": (24, 34, 58, 220),
        "caption_fg": (255, 255, 255),
    },
}

NAMED_COLORS: Dict[str, Tuple[int, int, int]] = {
    "black": (30, 32, 38),
    "white": (245, 247, 250),
    "blue": (37, 99, 235),
    "red": (220, 38, 38),
    "green": (22, 163, 74),
    "orange": (234, 88, 12),
    "purple": (124, 58, 237),
    "cyan": (8, 145, 178),
    "yellow": (234, 179, 8),
    "pink": (219, 39, 119),
    "gray": (107, 114, 128),
}


def parse_color(val: Any, default: Tuple[int, int, int]) -> Tuple[int, int, int]:
    if val is None:
        return default
    if isinstance(val, (list, tuple)) and len(val) >= 3:
        return (int(val[0]), int(val[1]), int(val[2]))
    if isinstance(val, str):
        s = val.strip().lower()
        if s in NAMED_COLORS:
            return NAMED_COLORS[s]
        if s.startswith("#") and len(s) in (4, 7):
            if len(s) == 4:
                return tuple(int(c * 2, 16) for c in s[1:])  # type: ignore
            return (int(s[1:3], 16), int(s[3:5], 16), int(s[5:7], 16))
    return default


# ---------------------------------------------------------------------------
# Easing & Math Helpers
# ---------------------------------------------------------------------------
def clamp(x: float, lo: float = 0.0, hi: float = 1.0) -> float:
    return max(lo, min(hi, x))


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def ease_val(t: float, mode: str = "ease_in_out") -> float:
    t = clamp(t, 0.0, 1.0)
    if mode == "linear":
        return t
    if mode == "ease_out":
        return 1.0 - (1.0 - t) ** 3
    if mode == "ease_in":
        return t ** 3
    if mode == "ease_out_back":
        c1 = 1.70158
        c3 = c1 + 1.0
        return 1.0 + c3 * ((t - 1.0) ** 3) + c1 * ((t - 1.0) ** 2)
    # default ease_in_out
    return 3 * t * t - 2 * t * t * t


def has_khmer(text: str) -> bool:
    return any("\u1780" <= ch <= "\u17ff" for ch in text)


# ---------------------------------------------------------------------------
# Font Discovery & Caching
# ---------------------------------------------------------------------------
_FONT_CACHE: Dict[Tuple[str, int], ImageFont.FreeTypeFont] = {}


def find_font_path(khmer: bool = False) -> Optional[str]:
    home = str(Path.home())
    if khmer:
        candidates = [
            f"{home}/Library/Fonts/KantumruyPro-Bold.ttf",
            f"{home}/Library/Fonts/KantumruyPro-SemiBold.ttf",
            f"{home}/Library/Fonts/KantumruyPro-Regular.ttf",
            "/Library/Fonts/KantumruyPro-Bold.ttf",
            "/Library/Fonts/KantumruyPro-Regular.ttf",
            "/System/Library/Fonts/Supplemental/Khmer OS Siemreap Regular.ttf",
            "/System/Library/Fonts/Supplemental/Khmer Sangam MN.ttf",
            "/Library/Fonts/Khmer OS Siemreap Regular.ttf",
            f"{home}/Library/Fonts/Khmer OS Siemreap Regular.ttf",
            "/usr/share/fonts/truetype/noto/NotoSansKhmer-Bold.ttf",
            "/usr/share/fonts/truetype/noto/NotoSansKhmer-Regular.ttf",
        ]
    else:
        candidates = [
            "/System/Library/Fonts/SFNSRounded.ttf",
            "/System/Library/Fonts/HelveticaNeue.ttc",
            "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
            "/System/Library/Fonts/Supplemental/Arial Unicode.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
            "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
        ]
    for path in candidates:
        if os.path.exists(path):
            return path
    return None


def get_font(size: int, text: str = "") -> ImageFont.FreeTypeFont:
    kh = has_khmer(text)
    key = ("km" if kh else "en", size)
    if key in _FONT_CACHE:
        return _FONT_CACHE[key]
    path = find_font_path(khmer=kh) or find_font_path(khmer=False)
    if path:
        try:
            font = ImageFont.truetype(path, size)
            _FONT_CACHE[key] = font
            return font
        except Exception:
            pass
    return ImageFont.load_default()  # type: ignore


def wrap_text(draw: ImageDraw.ImageDraw, text: str, font: ImageFont.FreeTypeFont, max_w: int) -> List[str]:
    if not text:
        return []
    lines: List[str] = []
    for para in text.split("\n"):
        words = para.split(" ")
        cur = ""
        for w in words:
            test = f"{cur} {w}".strip()
            bbox = draw.textbbox((0, 0), test, font=font)
            if bbox[2] - bbox[0] <= max_w or not cur:
                cur = test
            else:
                lines.append(cur)
                cur = w
        if cur:
            lines.append(cur)
    return lines


# ---------------------------------------------------------------------------
# Articulated Stickman Pose Library
# Angles in degrees relative to downward vertical (0 = straight down, + = forward/right, - = backward/left)
# ---------------------------------------------------------------------------
def get_pose_angles(pose: str, t: float) -> Dict[str, float]:
    """Return joint angles and hip offset for a named pose at time t (seconds)."""
    breath = math.sin(t * 2.8) * 2.5
    p: Dict[str, float] = {
        "hip_dy": 0.0,
        "torso": 0.0,       # tilt of spine (+ leans forward)
        "head": 0.0,        # extra head tilt
        "l_sh": -18.0,      # back arm shoulder
        "l_el": -10.0,      # back forearm relative to upper arm
        "r_sh": 18.0,       # front arm shoulder
        "r_el": 12.0,       # front forearm
        "l_hip": -10.0,     # back leg thigh
        "l_knee": 4.0,      # back shin
        "r_hip": 10.0,      # front leg thigh
        "r_knee": -4.0,     # front shin
    }

    if pose == "idle":
        p["torso"] = breath * 0.6
        p["l_sh"] = -16.0 - breath
        p["r_sh"] = 16.0 + breath
        p["l_el"] = 10.0
        p["r_el"] = 15.0

    elif pose == "walk":
        cyc = t * 7.5
        s = math.sin(cyc)
        c = math.cos(cyc)
        p["hip_dy"] = -abs(s) * 10.0
        p["torso"] = 6.0
        p["l_hip"] = s * 32.0
        p["l_knee"] = max(0.0, -c) * 40.0
        p["r_hip"] = -s * 32.0
        p["r_knee"] = max(0.0, c) * 40.0
        p["l_sh"] = -s * 28.0
        p["l_el"] = 22.0
        p["r_sh"] = s * 28.0
        p["r_el"] = 22.0

    elif pose == "run":
        cyc = t * 12.5
        s = math.sin(cyc)
        c = math.cos(cyc)
        p["hip_dy"] = -abs(s) * 20.0
        p["torso"] = 20.0
        p["l_hip"] = s * 52.0
        p["l_knee"] = max(0.0, -c) * 75.0
        p["r_hip"] = -s * 52.0
        p["r_knee"] = max(0.0, c) * 75.0
        p["l_sh"] = -s * 55.0
        p["l_el"] = 70.0
        p["r_sh"] = s * 55.0
        p["r_el"] = 70.0

    elif pose == "jump":
        j = abs(math.sin(t * 5.0))
        p["hip_dy"] = -j * 75.0
        p["torso"] = -4.0
        p["l_sh"] = -140.0 - j * 15.0
        p["r_sh"] = 140.0 + j * 15.0
        p["l_el"] = -15.0
        p["r_el"] = 15.0
        p["l_hip"] = -25.0
        p["l_knee"] = 45.0
        p["r_hip"] = 25.0
        p["r_knee"] = 45.0

    elif pose == "wave":
        w = math.sin(t * 11.0) * 22.0
        p["torso"] = -3.0 + breath * 0.4
        p["r_sh"] = 135.0
        p["r_el"] = 25.0 + w
        p["l_sh"] = -18.0
        p["l_el"] = 12.0

    elif pose in ("point_right", "point"):
        p["torso"] = 6.0
        p["r_sh"] = 86.0 + math.sin(t * 4.0) * 4.0
        p["r_el"] = 4.0
        p["l_sh"] = -22.0
        p["l_el"] = 18.0

    elif pose == "point_left":
        p["torso"] = -6.0
        p["l_sh"] = -86.0 - math.sin(t * 4.0) * 4.0
        p["l_el"] = -4.0
        p["r_sh"] = 22.0
        p["r_el"] = -18.0

    elif pose == "think":
        p["torso"] = 4.0
        p["head"] = -8.0 + math.sin(t * 2.0) * 3.0
        p["r_sh"] = 42.0
        p["r_el"] = 105.0
        p["l_sh"] = -28.0
        p["l_el"] = 55.0

    elif pose == "shrug":
        b = math.sin(t * 4.0) * 5.0
        p["head"] = 8.0
        p["l_sh"] = -48.0 - b
        p["l_el"] = -62.0
        p["r_sh"] = 48.0 + b
        p["r_el"] = 62.0

    elif pose == "celebrate":
        b = abs(math.sin(t * 8.0))
        p["hip_dy"] = -b * 28.0
        p["torso"] = math.sin(t * 8.0) * 5.0
        p["l_sh"] = -148.0 - math.sin(t * 10.0) * 12.0
        p["r_sh"] = 148.0 + math.sin(t * 10.0) * 12.0
        p["l_el"] = -15.0
        p["r_el"] = 15.0
        p["l_hip"] = -16.0
        p["r_hip"] = 16.0

    elif pose == "facepalm":
        p["torso"] = 10.0
        p["head"] = 16.0
        p["r_sh"] = 62.0
        p["r_el"] = 95.0
        p["l_sh"] = -18.0
        p["l_el"] = 15.0

    elif pose == "panic":
        sh = math.sin(t * 22.0)
        p["hip_dy"] = -abs(sh) * 10.0
        p["torso"] = sh * 7.0
        p["head"] = -sh * 8.0
        p["l_sh"] = -135.0 + sh * 20.0
        p["r_sh"] = 135.0 + sh * 20.0
        p["l_el"] = 45.0
        p["r_el"] = -45.0
        p["l_hip"] = -20.0 + sh * 8.0
        p["r_hip"] = 20.0 - sh * 8.0

    elif pose in ("sit_desk", "typing"):
        p["hip_dy"] = 36.0
        p["torso"] = 10.0 + breath * 0.4
        p["l_hip"] = 78.0
        p["l_knee"] = -78.0
        p["r_hip"] = 85.0
        p["r_knee"] = -82.0
        if pose == "typing":
            tp = math.sin(t * 20.0) * 10.0
            p["l_sh"] = 36.0 + tp
            p["l_el"] = 58.0 - tp
            p["r_sh"] = 46.0 - tp
            p["r_el"] = 50.0 + tp
        else:
            p["l_sh"] = 25.0
            p["l_el"] = 55.0
            p["r_sh"] = 32.0
            p["r_el"] = 50.0

    elif pose == "kick":
        k = max(0.0, math.sin(t * 8.0))
        p["torso"] = -15.0 * k
        p["r_hip"] = 15.0 + 78.0 * k
        p["r_knee"] = -10.0 * (1.0 - k)
        p["l_hip"] = -12.0
        p["l_sh"] = -45.0
        p["r_sh"] = 45.0

    elif pose == "punch":
        k = max(0.0, math.sin(t * 9.0))
        p["torso"] = 14.0 * k
        p["r_sh"] = 30.0 + 62.0 * k
        p["r_el"] = 60.0 * (1.0 - k)
        p["l_sh"] = -35.0
        p["l_el"] = 65.0
        p["l_hip"] = -22.0
        p["r_hip"] = 24.0

    elif pose == "fall":
        p["hip_dy"] = 82.0
        p["torso"] = -78.0
        p["l_sh"] = -120.0
        p["r_sh"] = -60.0
        p["l_hip"] = 45.0
        p["r_hip"] = 70.0

    elif pose == "bow":
        p["torso"] = 48.0
        p["head"] = 15.0
        p["l_sh"] = 15.0
        p["r_sh"] = 18.0

    return p


# ---------------------------------------------------------------------------
# Drawing Primitives (Smooth Caps, Joints, Optional Hand-Drawn Boil)
# ---------------------------------------------------------------------------
def jitter(seed: int, amp: float) -> float:
    if amp <= 0.0:
        return 0.0
    # Deterministic hash-based jitter
    x = math.sin(seed * 12.9898 + 78.233) * 43758.5453
    return ((x - math.floor(x)) * 2.0 - 1.0) * amp


def draw_limb(
    draw: ImageDraw.ImageDraw,
    p1: Tuple[float, float],
    p2: Tuple[float, float],
    color: Tuple[int, int, int],
    width: int,
    wobble_seed: int = 0,
    wobble_amp: float = 0.0,
) -> None:
    x1, y1 = p1
    x2, y2 = p2
    if wobble_amp > 0:
        mx = (x1 + x2) * 0.5 + jitter(wobble_seed, wobble_amp)
        my = (y1 + y2) * 0.5 + jitter(wobble_seed + 17, wobble_amp)
        draw.line([(x1, y1), (mx, my), (x2, y2)], fill=color, width=width, joint="curve")
    else:
        draw.line([(x1, y1), (x2, y2)], fill=color, width=width)
    r = max(1, width // 2)
    draw.ellipse((x1 - r, y1 - r, x1 + r, y1 + r), fill=color)
    draw.ellipse((x2 - r, y2 - r, x2 + r, y2 + r), fill=color)


def draw_stickman(
    draw: ImageDraw.ImageDraw,
    x: float,
    ground_y: float,
    scale: float,
    pose: str,
    expression: str,
    t: float,
    frame_idx: int,
    color: Tuple[int, int, int],
    bg_color: Tuple[int, int, int],
    facing: str = "right",
    accessory: Optional[str] = None,
    talking: bool = False,
    wobble: bool = True,
    label: Optional[str] = None,
    accent: Tuple[int, int, int] = (37, 99, 235),
) -> Tuple[float, float]:
    """Draw a stickman standing on ground_y at horizontal x. Returns (head_cx, head_top_y)."""
    dir_sign = 1.0 if facing != "left" else -1.0
    ang = get_pose_angles(pose, t)
    s = scale

    # Proportions (base height ~ 260px at scale 1.0)
    leg_upper = 54.0 * s
    leg_lower = 54.0 * s
    torso_len = 76.0 * s
    arm_upper = 44.0 * s
    arm_lower = 42.0 * s
    head_r = 28.0 * s
    stroke = max(3, int(round(6.5 * s)))

    boil_step = frame_idx // 3  # 10fps boiling line feel
    wamp = 1.3 * s if wobble else 0.0

    hip_x = x
    hip_y = ground_y - (leg_upper + leg_lower) + ang["hip_dy"] * s

    def vec_down(origin: Tuple[float, float], deg: float, length: float) -> Tuple[float, float]:
        rad = math.radians(deg * dir_sign)
        return (origin[0] + math.sin(rad) * length, origin[1] + math.cos(rad) * length)

    def vec_up(origin: Tuple[float, float], deg: float, length: float) -> Tuple[float, float]:
        rad = math.radians(deg * dir_sign)
        return (origin[0] + math.sin(rad) * length, origin[1] - math.cos(rad) * length)

    hip = (hip_x, hip_y)
    shoulder = vec_up(hip, ang["torso"], torso_len)
    neck = vec_up(shoulder, ang["torso"] + ang["head"] * 0.4, 8.0 * s)
    head_c = vec_up(neck, ang["torso"] + ang["head"], head_r)

    # Legs
    l_knee = vec_down(hip, ang["l_hip"], leg_upper)
    l_foot = vec_down(l_knee, ang["l_hip"] + ang["l_knee"], leg_lower)
    r_knee = vec_down(hip, ang["r_hip"], leg_upper)
    r_foot = vec_down(r_knee, ang["r_hip"] + ang["r_knee"], leg_lower)

    # Arms
    l_elbow = vec_down(shoulder, ang["l_sh"], arm_upper)
    l_hand = vec_down(l_elbow, ang["l_sh"] + ang["l_el"], arm_lower)
    r_elbow = vec_down(shoulder, ang["r_sh"], arm_upper)
    r_hand = vec_down(r_elbow, ang["r_sh"] + ang["r_el"], arm_lower)

    # Soft ground shadow
    sh_rx = 34.0 * s
    sh_ry = 7.0 * s
    shadow_col = tuple(max(0, c - 26) for c in bg_color)
    draw.ellipse(
        (x - sh_rx, ground_y - sh_ry, x + sh_rx, ground_y + sh_ry),
        fill=shadow_col,
    )

    # Back limbs
    draw_limb(draw, hip, l_knee, color, stroke, boil_step * 11 + 1, wamp)
    draw_limb(draw, l_knee, l_foot, color, stroke, boil_step * 11 + 2, wamp)
    draw_limb(draw, shoulder, l_elbow, color, stroke, boil_step * 11 + 3, wamp)
    draw_limb(draw, l_elbow, l_hand, color, stroke, boil_step * 11 + 4, wamp)

    # Torso
    draw_limb(draw, hip, shoulder, color, stroke, boil_step * 11 + 5, wamp)

    # Optional tie accessory on torso
    if accessory == "tie":
        t_mid = (lerp(shoulder[0], hip[0], 0.52), lerp(shoulder[1], hip[1], 0.52))
        t_tip = (lerp(shoulder[0], hip[0], 0.72), lerp(shoulder[1], hip[1], 0.72))
        poly = [
            (shoulder[0], shoulder[1] + 4 * s),
            (t_mid[0] - 6 * s, t_mid[1]),
            t_tip,
            (t_mid[0] + 6 * s, t_mid[1]),
        ]
        draw.polygon(poly, fill=accent)

    # Front limbs
    draw_limb(draw, hip, r_knee, color, stroke, boil_step * 11 + 6, wamp)
    draw_limb(draw, r_knee, r_foot, color, stroke, boil_step * 11 + 7, wamp)
    draw_limb(draw, shoulder, r_elbow, color, stroke, boil_step * 11 + 8, wamp)
    draw_limb(draw, r_elbow, r_hand, color, stroke, boil_step * 11 + 9, wamp)

    # Head circle (filled with bg so lines don't poke through)
    hx, hy = head_c
    draw.ellipse(
        (hx - head_r, hy - head_r, hx + head_r, hy + head_r),
        fill=bg_color,
        outline=color,
        width=stroke,
    )

    # Facial features (shifted slightly toward facing direction)
    fx = hx + 5.0 * s * dir_sign
    ey = hy - 4.0 * s
    eye_dx = 9.0 * s
    eye_r = max(2.2, 3.2 * s)

    # Automatic blink every ~3.4s for 0.12s
    blink = (t % 3.4) > 3.28 and expression not in ("shocked", "surprised", "dead", "angry")

    def draw_eye(ex: float, ey_pos: float) -> None:
        if expression == "dead":
            d = 4.5 * s
            draw.line([(ex - d, ey_pos - d), (ex + d, ey_pos + d)], fill=color, width=max(2, stroke // 2))
            draw.line([(ex - d, ey_pos + d), (ex + d, ey_pos - d)], fill=color, width=max(2, stroke // 2))
        elif blink or expression == "laugh":
            draw.arc(
                (ex - 5 * s, ey_pos - 3 * s, ex + 5 * s, ey_pos + 5 * s),
                start=190,
                end=350,
                fill=color,
                width=max(2, stroke // 2),
            )
        elif expression in ("shocked", "surprised"):
            er = 5.5 * s
            draw.ellipse((ex - er, ey_pos - er, ex + er, ey_pos + er), outline=color, width=max(2, stroke // 2))
            pr = 2.0 * s
            draw.ellipse((ex - pr, ey_pos - pr, ex + pr, ey_pos + pr), fill=color)
        else:
            draw.ellipse((ex - eye_r, ey_pos - eye_r, ex + eye_r, ey_pos + eye_r), fill=color)

    draw_eye(fx - eye_dx, ey)
    draw_eye(fx + eye_dx, ey)

    # Eyebrows
    brow_w = max(2, int(round(3.0 * s)))
    if expression == "angry":
        draw.line([(fx - eye_dx - 5 * s, ey - 10 * s), (fx - eye_dx + 6 * s, ey - 5 * s)], fill=color, width=brow_w)
        draw.line([(fx + eye_dx - 6 * s, ey - 5 * s), (fx + eye_dx + 5 * s, ey - 10 * s)], fill=color, width=brow_w)
    elif expression in ("sad", "sweat"):
        draw.line([(fx - eye_dx - 5 * s, ey - 5 * s), (fx - eye_dx + 5 * s, ey - 10 * s)], fill=color, width=brow_w)
        draw.line([(fx + eye_dx - 5 * s, ey - 10 * s), (fx + eye_dx + 5 * s, ey - 5 * s)], fill=color, width=brow_w)
    elif expression == "confused":
        draw.line([(fx - eye_dx - 5 * s, ey - 8 * s), (fx - eye_dx + 5 * s, ey - 8 * s)], fill=color, width=brow_w)
        draw.arc((fx + eye_dx - 6 * s, ey - 14 * s, fx + eye_dx + 6 * s, ey - 4 * s), 190, 350, fill=color, width=brow_w)
    elif expression == "smug":
        draw.line([(fx - eye_dx - 5 * s, ey - 9 * s), (fx - eye_dx + 5 * s, ey - 7 * s)], fill=color, width=brow_w)
        draw.line([(fx + eye_dx - 5 * s, ey - 7 * s), (fx + eye_dx + 5 * s, ey - 11 * s)], fill=color, width=brow_w)

    # Mouth
    my = hy + 10.0 * s
    mw = max(2, int(round(3.2 * s)))
    if talking and int(t * 10) % 2 == 0 and expression not in ("dead",):
        draw.ellipse((fx - 6 * s, my - 4 * s, fx + 6 * s, my + 6 * s), outline=color, width=mw)
    elif expression in ("happy", "smile", "laugh"):
        if expression == "laugh":
            draw.chord((fx - 10 * s, my - 6 * s, fx + 10 * s, my + 10 * s), 0, 180, fill=color)
        else:
            draw.arc((fx - 10 * s, my - 8 * s, fx + 10 * s, my + 8 * s), 15, 165, fill=color, width=mw)
    elif expression in ("shocked", "surprised"):
        draw.ellipse((fx - 6 * s, my - 5 * s, fx + 6 * s, my + 8 * s), outline=color, width=mw)
    elif expression in ("sad", "angry", "sweat"):
        draw.arc((fx - 9 * s, my - 2 * s, fx + 9 * s, my + 12 * s), 195, 345, fill=color, width=mw)
    elif expression == "confused":
        draw.line([(fx - 7 * s, my + 2 * s), (fx + 7 * s, my - 2 * s)], fill=color, width=mw)
    elif expression == "smug":
        draw.arc((fx - 6 * s, my - 5 * s, fx + 11 * s, my + 7 * s), 10, 145, fill=color, width=mw)
    elif expression == "dead":
        draw.line([(fx - 7 * s, my + 2 * s), (fx + 7 * s, my + 2 * s)], fill=color, width=mw)
    else:
        draw.line([(fx - 7 * s, my + 1 * s), (fx + 7 * s, my + 1 * s)], fill=color, width=mw)

    # Sweat drop accent
    if expression == "sweat" or pose == "panic":
        drop_y = hy - 14 * s + (t * 28 % 12) * s
        drop_x = hx - 22 * s * dir_sign
        draw.polygon(
            [(drop_x, drop_y - 8 * s), (drop_x - 5 * s, drop_y + 4 * s), (drop_x + 5 * s, drop_y + 4 * s)],
            fill=(56, 189, 248),
        )
        draw.ellipse((drop_x - 5 * s, drop_y, drop_x + 5 * s, drop_y + 9 * s), fill=(56, 189, 248))

    # Head Accessories
    if accessory == "glasses":
        gr = 8.0 * s
        draw.ellipse((fx - eye_dx - gr, ey - gr, fx - eye_dx + gr, ey + gr), outline=accent, width=max(2, int(2.6 * s)))
        draw.ellipse((fx + eye_dx - gr, ey - gr, fx + eye_dx + gr, ey + gr), outline=accent, width=max(2, int(2.6 * s)))
        draw.line([(fx - eye_dx + gr, ey), (fx + eye_dx - gr, ey)], fill=accent, width=max(2, int(2.6 * s)))
    elif accessory == "cap":
        draw.chord((hx - head_r * 1.05, hy - head_r * 1.15, hx + head_r * 1.05, hy - head_r * 0.1), 180, 360, fill=accent)
        brim_x2 = hx + head_r * 1.45 * dir_sign
        draw.line([(hx - head_r * 0.9 * dir_sign, hy - head_r * 0.62), (brim_x2, hy - head_r * 0.62)], fill=accent, width=max(4, int(6 * s)))
    elif accessory == "crown":
        cy = hy - head_r - 2 * s
        pts = [
            (hx - 18 * s, cy),
            (hx - 20 * s, cy - 18 * s),
            (hx - 8 * s, cy - 8 * s),
            (hx, cy - 22 * s),
            (hx + 8 * s, cy - 8 * s),
            (hx + 20 * s, cy - 18 * s),
            (hx + 18 * s, cy),
        ]
        draw.polygon(pts, fill=(234, 179, 8), outline=color)
    elif accessory == "headband":
        draw.line([(hx - head_r, hy - 12 * s), (hx + head_r, hy - 12 * s)], fill=accent, width=max(4, int(6 * s)))

    # Optional name tag below feet
    if label:
        fnt = get_font(max(16, int(20 * s)), label)
        tb = draw.textbbox((0, 0), label, font=fnt)
        tw = tb[2] - tb[0]
        draw.text((x - tw * 0.5, ground_y + 12 * s), label, fill=color, font=fnt)

    return (hx, hy - head_r)


# ---------------------------------------------------------------------------
# Props & Bubbles
# ---------------------------------------------------------------------------
def draw_prop(
    draw: ImageDraw.ImageDraw,
    prop: Dict[str, Any],
    w: int,
    h: int,
    ground_y: float,
    t: float,
    theme: Dict[str, Any],
) -> None:
    ptype = prop.get("type", "box")
    x = float(prop.get("x", 0.5)) * w
    y_val = prop.get("y")
    y = ground_y if y_val is None else float(y_val) * h
    s = float(prop.get("scale", 1.0))
    col = parse_color(prop.get("color"), theme["ink"])
    acc = parse_color(prop.get("accent"), theme["accent"])
    sw = max(3, int(round(5 * s)))

    # Optional bob animation
    if prop.get("bob", False):
        y += math.sin(t * 4.5) * 8.0 * s

    if ptype == "desk":
        dw, dh = 190 * s, 90 * s
        draw.line([(x - dw / 2, y - dh), (x + dw / 2, y - dh)], fill=col, width=sw + 2)
        draw.line([(x - dw / 2 + 16 * s, y - dh), (x - dw / 2 + 16 * s, y)], fill=col, width=sw)
        draw.line([(x + dw / 2 - 16 * s, y - dh), (x + dw / 2 - 16 * s, y)], fill=col, width=sw)

    elif ptype == "laptop":
        lw, lh = 68 * s, 44 * s
        # Screen
        draw.polygon(
            [(x - lw * 0.55, y - lh), (x + lw * 0.35, y - lh), (x + lw * 0.45, y - 6 * s), (x - lw * 0.45, y - 6 * s)],
            fill=theme["bg"],
            outline=col,
            width=sw,
        )
        # Base
        draw.line([(x - lw * 0.5, y - 4 * s), (x + lw * 0.65, y - 4 * s)], fill=col, width=sw + 2)
        # Blinking code lines
        if int(t * 4) % 2 == 0:
            draw.line([(x - lw * 0.3, y - lh * 0.65), (x + lw * 0.1, y - lh * 0.65)], fill=acc, width=max(2, int(3 * s)))
            draw.line([(x - lw * 0.3, y - lh * 0.4), (x + lw * 0.22, y - lh * 0.4)], fill=theme["accent3"], width=max(2, int(3 * s)))

    elif ptype == "coffee":
        cw, ch = 26 * s, 32 * s
        draw.rectangle((x - cw / 2, y - ch, x + cw / 2, y), fill=theme["bg"], outline=col, width=sw)
        draw.arc((x + cw / 2 - 6 * s, y - ch * 0.8, x + cw / 2 + 12 * s, y - ch * 0.2), 270, 90, fill=col, width=sw)
        # Steam
        st = math.sin(t * 5.0) * 4 * s
        draw.line([(x - 5 * s, y - ch - 6 * s), (x - 5 * s + st, y - ch - 22 * s)], fill=col, width=max(2, int(2.5 * s)))
        draw.line([(x + 5 * s, y - ch - 10 * s), (x + 5 * s - st, y - ch - 26 * s)], fill=col, width=max(2, int(2.5 * s)))

    elif ptype == "lightbulb":
        r = 26 * s
        pulse = 1.0 + 0.08 * math.sin(t * 10.0)
        # Glow rays
        for deg in range(0, 360, 45):
            rad = math.radians(deg)
            r1 = r * 1.35 * pulse
            r2 = r * 1.85 * pulse
            draw.line(
                [(x + math.cos(rad) * r1, y + math.sin(rad) * r1), (x + math.cos(rad) * r2, y + math.sin(rad) * r2)],
                fill=(234, 179, 8),
                width=max(3, int(4 * s)),
            )
        draw.ellipse((x - r, y - r, x + r, y + r), fill=(254, 240, 138), outline=col, width=sw)
        draw.rectangle((x - r * 0.42, y + r * 0.8, x + r * 0.42, y + r * 1.35), fill=(156, 163, 175), outline=col, width=max(2, sw - 1))

    elif ptype == "bug":
        r = 22 * s
        bx = x + math.sin(t * 16.0) * 4 * s
        by = y + math.cos(t * 12.0) * 3 * s
        draw.ellipse((bx - r, by - r * 0.75, bx + r, by + r * 0.75), fill=theme["accent2"], outline=col, width=sw)
        for side in (-1, 1):
            for dy in (-10, 0, 10):
                draw.line([(bx + side * r * 0.8, by + dy * s), (bx + side * r * 1.5, by + (dy + 6) * s)], fill=col, width=max(2, int(3 * s)))

    elif ptype in ("exclamation", "question_mark"):
        sym = "!" if ptype == "exclamation" else "?"
        fnt = get_font(max(36, int(68 * s)), sym)
        tb = draw.textbbox((0, 0), sym, font=fnt)
        tw, th = tb[2] - tb[0], tb[3] - tb[1]
        draw.text((x - tw / 2, y - th / 2), sym, fill=acc, font=fnt)

    elif ptype == "heart":
        r = 18 * s * (1.0 + 0.1 * abs(math.sin(t * 6.0)))
        hc = theme["accent2"]
        draw.ellipse((x - r * 1.1, y - r, x + r * 0.1, y + r * 0.2), fill=hc)
        draw.ellipse((x - r * 0.1, y - r, x + r * 1.1, y + r * 0.2), fill=hc)
        draw.polygon([(x - r * 1.05, y - r * 0.15), (x + r * 1.05, y - r * 0.15), (x, y + r * 1.3)], fill=hc)

    elif ptype == "text_card":
        txt = str(prop.get("text", ""))
        fnt = get_font(max(24, int(38 * s)), txt)
        lines = wrap_text(draw, txt, fnt, int(w * 0.78))
        pad_x, pad_y = int(28 * s), int(18 * s)
        line_h = int(48 * s)
        max_lw = max((draw.textbbox((0, 0), ln, font=fnt)[2] for ln in lines), default=100)
        bw = max_lw + pad_x * 2
        bh = len(lines) * line_h + pad_y * 2
        draw.rounded_rectangle(
            (x - bw / 2, y - bh / 2, x + bw / 2, y + bh / 2),
            radius=int(14 * s),
            fill=theme["bubble_bg"],
            outline=acc,
            width=sw,
        )
        cur_y = y - bh / 2 + pad_y
        for ln in lines:
            lw = draw.textbbox((0, 0), ln, font=fnt)[2]
            draw.text((x - lw / 2, cur_y), ln, fill=col, font=fnt)
            cur_y += line_h

    elif ptype == "arrow":
        x2 = float(prop.get("x2", prop.get("x", 0.5) + 0.15)) * w
        y2 = float(prop.get("y2", prop.get("y", 0.5))) * h
        draw.line([(x, y), (x2, y2)], fill=acc, width=sw)
        ang = math.atan2(y2 - y, x2 - x)
        hl = 18 * s
        p_left = (x2 - hl * math.cos(ang - 0.45), y2 - hl * math.sin(ang - 0.45))
        p_right = (x2 - hl * math.cos(ang + 0.45), y2 - hl * math.sin(ang + 0.45))
        draw.polygon([(x2, y2), p_left, p_right], fill=acc)

    elif ptype == "explosion":
        prog = clamp((t % 1.2) / 1.2, 0.1, 1.0)
        pts = []
        for i in range(16):
            rad = math.radians(i * 22.5)
            rr = (70 if i % 2 == 0 else 32) * s * prog
            pts.append((x + math.cos(rad) * rr, y + math.sin(rad) * rr))
        draw.polygon(pts, fill=(251, 146, 60), outline=(220, 38, 38), width=sw)

    else:  # generic box
        bw, bh = 80 * s, 80 * s
        draw.rectangle((x - bw / 2, y - bh, x + bw / 2, y), fill=theme["bg"], outline=col, width=sw)


def draw_speech_bubble(
    draw: ImageDraw.ImageDraw,
    anchor: Tuple[float, float],
    text: str,
    w: int,
    theme: Dict[str, Any],
    thought: bool = False,
) -> None:
    if not text:
        return
    fnt = get_font(max(24, int(w * 0.026)), text)
    max_tw = int(w * 0.44)
    lines = wrap_text(draw, text, fnt, max_tw)
    if not lines:
        return
    line_h = int(fnt.size * 1.45)
    pad_x, pad_y = 24, 16
    text_w = max(draw.textbbox((0, 0), ln, font=fnt)[2] for ln in lines)
    bw = text_w + pad_x * 2
    bh = len(lines) * line_h + pad_y * 2

    ax, ay = anchor
    bx = clamp(ax - bw / 2, 24, w - bw - 24)
    by = max(24, ay - bh - 34)

    draw.rounded_rectangle(
        (bx, by, bx + bw, by + bh),
        radius=20,
        fill=theme["bubble_bg"],
        outline=theme["bubble_border"],
        width=4,
    )
    if thought:
        draw.ellipse((ax - 8, by + bh + 4, ax + 8, by + bh + 20), fill=theme["bubble_bg"], outline=theme["bubble_border"], width=3)
        draw.ellipse((ax - 4, by + bh + 24, ax + 6, by + bh + 34), fill=theme["bubble_bg"], outline=theme["bubble_border"], width=3)
    else:
        tx = clamp(ax, bx + 28, bx + bw - 28)
        draw.polygon([(tx - 14, by + bh - 2), (tx + 14, by + bh - 2), (ax, ay - 8)], fill=theme["bubble_bg"])
        draw.line([(tx - 14, by + bh), (ax, ay - 8), (tx + 14, by + bh)], fill=theme["bubble_border"], width=4)

    cy = by + pad_y
    for ln in lines:
        lw = draw.textbbox((0, 0), ln, font=fnt)[2]
        draw.text((bx + (bw - lw) / 2, cy), ln, fill=theme["ink"], font=fnt)
        cy += line_h


def draw_caption(img: Image.Image, text: str, theme: Dict[str, Any], vertical: bool) -> None:
    if not text:
        return
    w, h = img.size
    overlay = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    od = ImageDraw.Draw(overlay)
    fsize = max(30, int(w * (0.044 if vertical else 0.028)))
    fnt = get_font(fsize, text)
    lines = wrap_text(od, text, fnt, int(w * 0.84))
    line_h = int(fsize * 1.48)
    pad_x, pad_y = 32, 18
    tw = max(od.textbbox((0, 0), ln, font=fnt)[2] for ln in lines)
    bw = tw + pad_x * 2
    bh = len(lines) * line_h + pad_y * 2
    bx = (w - bw) / 2
    by = h * (0.80 if vertical else 0.84) - bh / 2

    od.rounded_rectangle((bx, by, bx + bw, by + bh), radius=16, fill=theme["caption_bg"])
    cy = by + pad_y
    for ln in lines:
        lw = od.textbbox((0, 0), ln, font=fnt)[2]
        od.text((bx + (bw - lw) / 2, cy), ln, fill=theme["caption_fg"], font=fnt)
        cy += line_h

    img.alpha_composite(overlay) if img.mode == "RGBA" else img.paste(overlay, (0, 0), overlay)


# ---------------------------------------------------------------------------
# Procedural Comic SFX Synthesizer (48 kHz Mono PCM -> WAV)
# ---------------------------------------------------------------------------
def synth_sfx(kind: str, sr: int = 48000) -> np.ndarray:
    if kind == "pop":
        dur = 0.12
        t = np.linspace(0, dur, int(sr * dur), endpoint=False)
        freq = np.linspace(260, 780, len(t))
        env = np.exp(-t * 28.0)
        return 0.45 * np.sin(2 * np.pi * np.cumsum(freq) / sr) * env
    if kind == "whoosh":
        dur = 0.28
        t = np.linspace(0, dur, int(sr * dur), endpoint=False)
        noise = np.random.default_rng(42).uniform(-1, 1, len(t))
        # simple moving average low-pass
        kernel = np.ones(18) / 18.0
        filt = np.convolve(noise, kernel, mode="same")
        env = np.sin(np.pi * t / dur) ** 2
        return 0.35 * filt * env
    if kind == "boing":
        dur = 0.42
        t = np.linspace(0, dur, int(sr * dur), endpoint=False)
        freq = 180 + 160 * np.sin(2 * np.pi * 7.0 * t) * np.exp(-t * 4.0) + 220 * t
        env = np.exp(-t * 5.0)
        return 0.4 * np.sin(2 * np.pi * np.cumsum(freq) / sr) * env
    if kind == "ding":
        dur = 0.55
        t = np.linspace(0, dur, int(sr * dur), endpoint=False)
        sig = np.sin(2 * np.pi * 1046.5 * t) + 0.5 * np.sin(2 * np.pi * 1568.0 * t)
        return 0.35 * sig * np.exp(-t * 6.0)
    if kind == "buzz":
        dur = 0.35
        t = np.linspace(0, dur, int(sr * dur), endpoint=False)
        sig = np.sign(np.sin(2 * np.pi * 115.0 * t)) * 0.5 + np.sin(2 * np.pi * 110.0 * t) * 0.5
        return 0.28 * sig * np.exp(-t * 4.0)
    if kind == "impact":
        dur = 0.25
        t = np.linspace(0, dur, int(sr * dur), endpoint=False)
        freq = np.linspace(150, 42, len(t))
        boom = np.sin(2 * np.pi * np.cumsum(freq) / sr)
        noise = np.random.default_rng(7).uniform(-1, 1, len(t)) * np.exp(-t * 35.0)
        return 0.5 * (boom * np.exp(-t * 14.0) + 0.35 * noise)
    if kind == "typing":
        dur = 0.06
        t = np.linspace(0, dur, int(sr * dur), endpoint=False)
        noise = np.random.default_rng(11).uniform(-1, 1, len(t))
        return 0.25 * noise * np.exp(-t * 90.0)
    # default soft click
    dur = 0.08
    t = np.linspace(0, dur, int(sr * dur), endpoint=False)
    return 0.3 * np.sin(2 * np.pi * 600 * t) * np.exp(-t * 40.0)


def build_sfx_track(storyboard: Dict[str, Any], total_dur: float, out_wav: str, sr: int = 48000) -> bool:
    n_samples = int(math.ceil(total_dur * sr))
    buf = np.zeros(n_samples, dtype=np.float32)
    has_any = False

    cur_t = 0.0
    for sc in storyboard.get("scenes", []):
        dur = float(sc.get("duration", 3.0))
        sfx_list = sc.get("sfx", [])
        if isinstance(sfx_list, str):
            sfx_list = [{"type": sfx_list, "at": 0.0}]
        for ev in sfx_list:
            kind = ev.get("type", "pop") if isinstance(ev, dict) else str(ev)
            at = float(ev.get("at", 0.0)) if isinstance(ev, dict) else 0.0
            vol = float(ev.get("volume", 1.0)) if isinstance(ev, dict) else 1.0
            idx = int((cur_t + at) * sr)
            clip = synth_sfx(kind, sr) * vol
            end = min(n_samples, idx + len(clip))
            if idx >= 0 and end > idx:
                buf[idx:end] += clip[: end - idx]
                has_any = True
        cur_t += dur

    if not has_any:
        return False

    buf = np.clip(buf, -0.95, 0.95)
    pcm = (buf * 32767.0).astype(np.int16)
    with wave.open(out_wav, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(pcm.tobytes())
    return True


# ---------------------------------------------------------------------------
# Background & Frame Rendering
# ---------------------------------------------------------------------------
def draw_background(draw: ImageDraw.ImageDraw, w: int, h: int, ground_y: float, theme_name: str, theme: Dict[str, Any]) -> None:
    draw.rectangle((0, 0, w, h), fill=theme["bg"])
    if theme_name == "notebook":
        step = max(36, h // 28)
        for yy in range(step, h, step):
            draw.line([(0, yy), (w, yy)], fill=theme["grid"], width=2)
        mx = int(w * 0.11)
        draw.line([(mx, 0), (mx, h)], fill=theme.get("margin", (238, 175, 175)), width=3)
    else:
        step = max(48, min(w, h) // 16)
        for xx in range(0, w, step):
            draw.line([(xx, 0), (xx, h)], fill=theme["grid"], width=1)
        for yy in range(0, h, step):
            draw.line([(0, yy), (w, yy)], fill=theme["grid"], width=1)

    # Clean horizon / floor line
    draw.line([(0, ground_y), (w, ground_y)], fill=theme["ground"], width=4)


def render_scene_frame(
    scene: Dict[str, Any],
    scene_t: float,
    global_t: float,
    frame_idx: int,
    w: int,
    h: int,
    res_scale: float,
    theme_name: str,
    theme: Dict[str, Any],
    wobble: bool,
    vertical: bool,
    title_badge: Optional[str],
) -> Image.Image:
    dur = max(0.1, float(scene.get("duration", 3.0)))
    prog = clamp(scene_t / dur, 0.0, 1.0)
    ground_y = h * float(scene.get("ground_y", 0.68 if vertical else 0.74))

    img = Image.new("RGB", (w, h), theme["bg"])
    draw = ImageDraw.Draw(img)
    draw_background(draw, w, h, ground_y, theme_name, theme)

    # Draw props behind characters
    for prop in scene.get("props", []):
        if prop.get("layer", "back") == "back":
            p_scaled = dict(prop, scale=float(prop.get("scale", 1.0)) * res_scale)
            draw_prop(draw, p_scaled, w, h, ground_y, global_t, theme)

    # Draw stickman characters
    bubbles_to_draw: List[Tuple[Tuple[float, float], str, bool]] = []
    for ch in scene.get("characters", []):
        x0 = float(ch.get("x", 0.5))
        x1 = float(ch.get("x_end", x0))
        ease_mode = ch.get("ease", "ease_in_out")
        cx = lerp(x0, x1, ease_val(prog, ease_mode)) * w

        sc0 = float(ch.get("scale", 1.15 if vertical else 1.1)) * res_scale
        sc1 = float(ch.get("scale_end", ch.get("scale", 1.15 if vertical else 1.1))) * res_scale
        sc = lerp(sc0, sc1, ease_val(prog, ease_mode))

        pose = ch.get("pose", "idle")
        expr = ch.get("expression", "neutral")
        facing = ch.get("facing", "right")
        col = parse_color(ch.get("color"), theme["ink"])
        acc_col = parse_color(ch.get("accent"), theme["accent"])
        speech = ch.get("speech") or ""
        thought = ch.get("thought") or ""

        head_top = draw_stickman(
            draw=draw,
            x=cx,
            ground_y=ground_y,
            scale=sc,
            pose=pose,
            expression=expr,
            t=global_t,
            frame_idx=frame_idx,
            color=col,
            bg_color=theme["bg"],
            facing=facing,
            accessory=ch.get("accessory"),
            talking=bool(speech),
            wobble=wobble,
            label=ch.get("label"),
            accent=acc_col,
        )
        if speech:
            bubbles_to_draw.append((head_top, speech, False))
        elif thought:
            bubbles_to_draw.append((head_top, thought, True))

    # Draw foreground props
    for prop in scene.get("props", []):
        if prop.get("layer", "back") == "front":
            p_scaled = dict(prop, scale=float(prop.get("scale", 1.0)) * res_scale)
            draw_prop(draw, p_scaled, w, h, ground_y, global_t, theme)

    # Draw speech/thought bubbles on top
    for anchor, txt, is_thought in bubbles_to_draw:
        draw_speech_bubble(draw, anchor, txt, w, theme, thought=is_thought)

    # Camera zoom / pan / shake
    cam = scene.get("camera", {})
    zoom0 = float(cam.get("zoom", 1.0))
    zoom1 = float(cam.get("zoom_end", zoom0))
    zoom = lerp(zoom0, zoom1, ease_val(prog, cam.get("ease", "ease_in_out")))
    shake = float(cam.get("shake", 0.0))
    if zoom != 1.0 or shake > 0.0:
        sx = jitter(frame_idx * 13 + 3, shake) if shake > 0 else 0.0
        sy = jitter(frame_idx * 13 + 7, shake) if shake > 0 else 0.0
        cw = w / max(1.0, zoom)
        ch_h = h / max(1.0, zoom)
        focus_x = float(cam.get("focus_x", 0.5)) * w + sx
        focus_y = float(cam.get("focus_y", 0.5)) * h + sy
        left = clamp(focus_x - cw / 2, 0, w - cw)
        top = clamp(focus_y - ch_h / 2, 0, h - ch_h)
        img = img.crop((left, top, left + cw, top + ch_h)).resize((w, h), Image.Resampling.BILINEAR)

    # Optional scene title header (always sharp, never clipped by camera zoom)
    header = scene.get("title") or title_badge
    if header:
        hdr_draw = ImageDraw.Draw(img)
        hf = get_font(max(26, int(w * (0.038 if vertical else 0.026))), header)
        tb = hdr_draw.textbbox((0, 0), header, font=hf)
        tw = tb[2] - tb[0]
        hdr_draw.text(((w - tw) / 2, h * 0.06), header, fill=theme["ink"], font=hf)

    # Bottom caption overlay (always sharp, unaffected by camera shake)
    caption = scene.get("caption")
    if caption:
        draw_caption(img, caption, theme, vertical=vertical)

    return img


# ---------------------------------------------------------------------------
# SRT Export
# ---------------------------------------------------------------------------
def fmt_srt_time(sec: float) -> str:
    ms = int(round(sec * 1000))
    hh = ms // 3600000
    mm = (ms % 3600000) // 60000
    ss = (ms % 60000) // 1000
    rem = ms % 1000
    return f"{hh:02d}:{mm:02d}:{ss:02d},{rem:03d}"


def write_srt(storyboard: Dict[str, Any], srt_path: str) -> None:
    cur = 0.0
    idx = 1
    out_lines: List[str] = []
    for sc in storyboard.get("scenes", []):
        dur = float(sc.get("duration", 3.0))
        cap = (sc.get("caption") or "").strip()
        if cap:
            out_lines.append(f"{idx}\n{fmt_srt_time(cur)} --> {fmt_srt_time(cur + dur)}\n{cap}\n")
            idx += 1
        cur += dur
    Path(srt_path).write_text("\n".join(out_lines), encoding="utf-8")


# ---------------------------------------------------------------------------
# Main Pipeline
# ---------------------------------------------------------------------------
def main() -> None:
    parser = argparse.ArgumentParser(description="Render stickman animation MP4 from storyboard JSON.")
    parser.add_argument("storyboard", help="Path to storyboard JSON file")
    parser.add_argument("-o", "--output", default="output/stickman.mp4", help="Output MP4 path")
    parser.add_argument("--audio", help="Optional voiceover audio file (wav/mp3)")
    parser.add_argument("--bgm", help="Optional background music file (wav/mp3)")
    parser.add_argument("--write-srt", help="Optional output SRT caption path")
    parser.add_argument("--snapshots", help="Optional directory to save 1 preview PNG per scene")
    parser.add_argument("--scale", type=float, default=1.0, help="Resolution scale (e.g. 0.5 for fast preview)")
    args = parser.parse_args()

    sb = json.loads(Path(args.storyboard).read_text(encoding="utf-8"))
    aspect = sb.get("aspect", "9:16")
    vertical = aspect != "16:9"
    base_w, base_h = (1080, 1920) if vertical else (1920, 1080)
    w = int(round(base_w * args.scale)) // 2 * 2
    h = int(round(base_h * args.scale)) // 2 * 2
    fps = int(sb.get("fps", 30))
    theme_name = sb.get("theme", "whiteboard")
    theme = THEMES.get(theme_name, THEMES["whiteboard"])
    wobble = bool(sb.get("wobble", True))
    title_badge = sb.get("title")
    scenes = sb.get("scenes", [])
    if not scenes:
        print("Error: storyboard has no scenes.", file=sys.stderr)
        sys.exit(1)

    total_dur = sum(float(s.get("duration", 3.0)) for s in scenes)
    out_path = Path(args.output)
    out_path.parent.mkdir(parents=True, exist_ok=True)

    if args.write_srt:
        Path(args.write_srt).parent.mkdir(parents=True, exist_ok=True)
        write_srt(sb, args.write_srt)

    snap_dir = Path(args.snapshots) if args.snapshots else None
    if snap_dir:
        snap_dir.mkdir(parents=True, exist_ok=True)

    with tempfile.TemporaryDirectory() as tmpdir:
        sfx_wav = os.path.join(tmpdir, "sfx.wav")
        has_sfx = build_sfx_track(sb, total_dur, sfx_wav)

        # Build FFmpeg command
        cmd = [
            "ffmpeg", "-y", "-loglevel", "error",
            "-f", "rawvideo", "-vcodec", "rawvideo",
            "-pix_fmt", "rgb24", "-s", f"{w}x{h}", "-r", str(fps),
            "-i", "-",
        ]

        audio_inputs: List[str] = []
        filter_parts: List[str] = []
        idx = 1

        if args.audio and os.path.exists(args.audio):
            cmd += ["-i", args.audio]
            filter_parts.append(f"[{idx}:a]volume=1.0[a{idx}]")
            audio_inputs.append(f"[a{idx}]")
            idx += 1

        if has_sfx:
            cmd += ["-i", sfx_wav]
            filter_parts.append(f"[{idx}:a]volume=0.85[a{idx}]")
            audio_inputs.append(f"[a{idx}]")
            idx += 1

        if args.bgm and os.path.exists(args.bgm):
            cmd += ["-stream_loop", "-1", "-i", args.bgm]
            filter_parts.append(f"[{idx}:a]volume=0.16[a{idx}]")
            audio_inputs.append(f"[a{idx}]")
            idx += 1

        if len(audio_inputs) > 1:
            mix = "".join(audio_inputs) + f"amix=inputs={len(audio_inputs)}:duration=first:normalize=0[aout]"
            cmd += ["-filter_complex", ";".join(filter_parts + [mix]), "-map", "0:v", "-map", "[aout]"]
        elif len(audio_inputs) == 1:
            cmd += ["-filter_complex", filter_parts[0], "-map", "0:v", "-map", audio_inputs[0]]
        else:
            cmd += ["-map", "0:v"]

        cmd += [
            "-c:v", "libx264", "-preset", "fast", "-crf", "18",
            "-pix_fmt", "yuv420p", "-movflags", "+faststart",
        ]
        if audio_inputs:
            cmd += ["-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-shortest"]
        cmd.append(str(out_path))

        proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
        assert proc.stdin is not None

        global_frame = 0
        for s_idx, sc in enumerate(scenes):
            dur = float(sc.get("duration", 3.0))
            n_frames = max(1, int(round(dur * fps)))
            snap_frame = n_frames // 2

            for f in range(n_frames):
                scene_t = f / fps
                global_t = global_frame / fps
                img = render_scene_frame(
                    scene=sc,
                    scene_t=scene_t,
                    global_t=global_t,
                    frame_idx=global_frame,
                    w=w,
                    h=h,
                    res_scale=w / base_w,
                    theme_name=theme_name,
                    theme=theme,
                    wobble=wobble,
                    vertical=vertical,
                    title_badge=title_badge,
                )
                if snap_dir and f == snap_frame:
                    img.save(snap_dir / f"scene_{s_idx + 1:02d}.png")
                proc.stdin.write(img.tobytes())
                global_frame += 1

        proc.stdin.close()
        ret = proc.wait()
        if ret != 0:
            print(f"FFmpeg failed with exit code {ret}", file=sys.stderr)
            sys.exit(ret)

    print(f"Rendered: {out_path} ({w}x{h} @ {fps}fps, {total_dur:.2f}s, {len(scenes)} scenes)")


if __name__ == "__main__":
    main()

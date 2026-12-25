#!/usr/bin/env python3
"""
Stickman Animation Video Renderer (Local, Zero-API, Deterministic)
Supports two styles:
  - "story" (default): Viral Story Stick-Cartoon (big round ivory heads, thick
    charcoal outlines, expressive cartoon eyes/brows, hair & colored outfits,
    thin stick limbs, illustrated scene backgrounds, bold outlined captions).
  - "classic": Minimal whiteboard / dark / notebook line-drawn stickman.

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
    "story_warm": {
        "bg": (38, 28, 32),
        "bg_top": (74, 52, 46),
        "bg_bot": (28, 20, 26),
        "grid": (56, 44, 48),
        "ground": (64, 46, 42),
        "ink": (24, 24, 28),
        "skin": (252, 243, 232),
        "accent": (234, 179, 8),
        "accent2": (220, 38, 38),
        "accent3": (16, 185, 129),
        "bubble_bg": (255, 253, 248),
        "bubble_border": (24, 24, 28),
        "caption_bg": (16, 16, 20, 205),
        "caption_fg": (255, 255, 255),
        "caption_hi": (250, 204, 21),
    },
    "whiteboard": {
        "bg": (250, 250, 247),
        "grid": (235, 236, 232),
        "ground": (210, 212, 208),
        "ink": (30, 32, 38),
        "skin": (252, 246, 238),
        "accent": (37, 99, 235),
        "accent2": (239, 68, 68),
        "accent3": (16, 185, 129),
        "bubble_bg": (255, 255, 255),
        "bubble_border": (30, 32, 38),
        "caption_bg": (20, 22, 28, 215),
        "caption_fg": (255, 255, 255),
        "caption_hi": (250, 204, 21),
    },
    "dark": {
        "bg": (18, 21, 28),
        "grid": (30, 35, 46),
        "ground": (52, 60, 76),
        "ink": (242, 245, 250),
        "skin": (248, 242, 234),
        "accent": (56, 189, 248),
        "accent2": (248, 113, 113),
        "accent3": (52, 211, 153),
        "bubble_bg": (30, 36, 48),
        "bubble_border": (220, 228, 240),
        "caption_bg": (0, 0, 0, 210),
        "caption_fg": (255, 255, 255),
        "caption_hi": (250, 204, 21),
    },
    "notebook": {
        "bg": (253, 251, 242),
        "grid": (214, 228, 245),
        "margin": (238, 175, 175),
        "ground": (165, 180, 200),
        "ink": (28, 42, 74),
        "skin": (252, 246, 238),
        "accent": (220, 38, 38),
        "accent2": (217, 119, 6),
        "accent3": (22, 163, 74),
        "bubble_bg": (255, 254, 248),
        "bubble_border": (28, 42, 74),
        "caption_bg": (24, 34, 58, 220),
        "caption_fg": (255, 255, 255),
        "caption_hi": (250, 204, 21),
    },
}

NAMED_COLORS: Dict[str, Tuple[int, int, int]] = {
    "black": (26, 28, 34),
    "white": (248, 249, 252),
    "ivory": (252, 243, 232),
    "blue": (37, 99, 235),
    "navy": (30, 58, 138),
    "red": (185, 28, 52),
    "crimson": (153, 27, 56),
    "burgundy": (136, 32, 58),
    "green": (22, 163, 74),
    "teal": (15, 118, 110),
    "orange": (217, 95, 32),
    "amber": (217, 119, 6),
    "purple": (109, 40, 217),
    "cyan": (8, 145, 178),
    "yellow": (234, 179, 8),
    "gold": (234, 179, 8),
    "pink": (190, 24, 93),
    "brown": (110, 56, 36),
    "blonde": (226, 205, 152),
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


def darken(col: Tuple[int, int, int], amt: int = 28) -> Tuple[int, int, int]:
    return (max(0, col[0] - amt), max(0, col[1] - amt), max(0, col[2] - amt))


def lighten(col: Tuple[int, int, int], amt: int = 28) -> Tuple[int, int, int]:
    return (min(255, col[0] + amt), min(255, col[1] + amt), min(255, col[2] + amt))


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
    return 3 * t * t - 2 * t * t * t


def has_khmer(text: str) -> bool:
    return any("\u1780" <= ch <= "\u17ff" for ch in text)


# ---------------------------------------------------------------------------
# Font & Image Caching
# ---------------------------------------------------------------------------
_FONT_CACHE: Dict[Tuple[str, int], ImageFont.FreeTypeFont] = {}
_BG_CACHE: Dict[Tuple[str, int, int], Image.Image] = {}
_TEXT_IMG_CACHE: Dict[Tuple[str, int, int, int, str, str], Optional[Image.Image]] = {}
_SWIFT_TEXT_HELPER = Path(__file__).resolve().parent / "render_text_macos.swift"


def rgb_to_hex(col: Tuple[int, int, int]) -> str:
    return f"#{col[0]:02x}{col[1]:02x}{col[2]:02x}"


def render_khmer_block(
    text: str,
    max_w: int,
    font_size: int,
    stroke_w: int,
    fill_col: Tuple[int, int, int],
    stroke_col: Tuple[int, int, int],
) -> Optional[Image.Image]:
    """Use macOS CoreText via Swift for 100% intact Khmer shaping (cached per unique text)."""
    if sys.platform != "darwin" or not _SWIFT_TEXT_HELPER.exists():
        return None
    fhex = rgb_to_hex(fill_col)
    shex = rgb_to_hex(stroke_col)
    key = (text, max_w, font_size, stroke_w, fhex, shex)
    if key in _TEXT_IMG_CACHE:
        return _TEXT_IMG_CACHE[key]
    try:
        with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as tf:
            tmp_png = tf.name
        res = subprocess.run(
            ["swift", str(_SWIFT_TEXT_HELPER), tmp_png, str(max_w), str(font_size), str(stroke_w), fhex, shex, text],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            check=False,
        )
        if res.returncode == 0 and os.path.exists(tmp_png):
            im = Image.open(tmp_png).convert("RGBA")
            im.load()
            os.unlink(tmp_png)
            _TEXT_IMG_CACHE[key] = im
            return im
        if os.path.exists(tmp_png):
            os.unlink(tmp_png)
    except Exception:
        pass
    _TEXT_IMG_CACHE[key] = None
    return None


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


def load_bg_image(path: str, w: int, h: int, base_dir: Path) -> Optional[Image.Image]:
    p = Path(path)
    if not p.is_absolute():
        p = base_dir / p
    resolved = str(p)
    key = (resolved, w, h)
    if key in _BG_CACHE:
        return _BG_CACHE[key].copy()
    if not p.exists():
        return None
    src = Image.open(p).convert("RGB")
    sw, sh = src.size
    scale = max(w / sw, h / sh)
    nw, nh = int(round(sw * scale)), int(round(sh * scale))
    src = src.resize((nw, nh), Image.Resampling.LANCZOS)
    left = (nw - w) // 2
    top = (nh - h) // 2
    cropped = src.crop((left, top, left + w, top + h))
    _BG_CACHE[key] = cropped
    return cropped.copy()


# ---------------------------------------------------------------------------
# Articulated Pose Library
# ---------------------------------------------------------------------------
def get_pose_angles(pose: str, t: float) -> Dict[str, float]:
    breath = math.sin(t * 2.8) * 2.5
    p: Dict[str, float] = {
        "hip_dy": 0.0,
        "torso": 0.0,
        "head": 0.0,
        "l_sh": -18.0,
        "l_el": -10.0,
        "r_sh": 18.0,
        "r_el": 12.0,
        "l_hip": -10.0,
        "l_knee": 4.0,
        "r_hip": 10.0,
        "r_knee": -4.0,
    }

    if pose == "idle":
        p["torso"] = breath * 0.5
        p["l_sh"] = -16.0 - breath
        p["r_sh"] = 16.0 + breath
        p["l_el"] = 10.0
        p["r_el"] = 15.0
    elif pose == "walk":
        cyc = t * 7.5
        s, c = math.sin(cyc), math.cos(cyc)
        p["hip_dy"] = -abs(s) * 10.0
        p["torso"] = 6.0
        p["l_hip"], p["l_knee"] = s * 32.0, max(0.0, -c) * 40.0
        p["r_hip"], p["r_knee"] = -s * 32.0, max(0.0, c) * 40.0
        p["l_sh"], p["l_el"] = -s * 28.0, 22.0
        p["r_sh"], p["r_el"] = s * 28.0, 22.0
    elif pose == "run":
        cyc = t * 12.5
        s, c = math.sin(cyc), math.cos(cyc)
        p["hip_dy"] = -abs(s) * 20.0
        p["torso"] = 20.0
        p["l_hip"], p["l_knee"] = s * 52.0, max(0.0, -c) * 75.0
        p["r_hip"], p["r_knee"] = -s * 52.0, max(0.0, c) * 75.0
        p["l_sh"], p["l_el"] = -s * 55.0, 70.0
        p["r_sh"], p["r_el"] = s * 55.0, 70.0
    elif pose == "jump":
        j = abs(math.sin(t * 5.0))
        p["hip_dy"] = -j * 75.0
        p["torso"] = -4.0
        p["l_sh"], p["r_sh"] = -140.0 - j * 15.0, 140.0 + j * 15.0
        p["l_el"], p["r_el"] = -15.0, 15.0
        p["l_hip"], p["l_knee"] = -25.0, 45.0
        p["r_hip"], p["r_knee"] = 25.0, 45.0
    elif pose == "wave":
        w = math.sin(t * 11.0) * 22.0
        p["torso"] = -3.0 + breath * 0.4
        p["r_sh"], p["r_el"] = 135.0, 25.0 + w
        p["l_sh"], p["l_el"] = -18.0, 12.0
    elif pose in ("point_right", "point"):
        p["torso"] = 6.0
        p["r_sh"], p["r_el"] = 86.0 + math.sin(t * 4.0) * 4.0, 4.0
        p["l_sh"], p["l_el"] = -22.0, 18.0
    elif pose == "point_left":
        p["torso"] = -6.0
        p["l_sh"], p["l_el"] = -86.0 - math.sin(t * 4.0) * 4.0, -4.0
        p["r_sh"], p["r_el"] = 22.0, -18.0
    elif pose == "think":
        p["torso"] = 4.0
        p["head"] = -8.0 + math.sin(t * 2.0) * 3.0
        p["r_sh"], p["r_el"] = 42.0, 105.0
        p["l_sh"], p["l_el"] = -28.0, 55.0
    elif pose == "shrug":
        b = math.sin(t * 4.0) * 5.0
        p["head"] = 8.0
        p["l_sh"], p["l_el"] = -48.0 - b, -62.0
        p["r_sh"], p["r_el"] = 48.0 + b, 62.0
    elif pose == "celebrate":
        b = abs(math.sin(t * 8.0))
        p["hip_dy"] = -b * 28.0
        p["torso"] = math.sin(t * 8.0) * 5.0
        p["l_sh"], p["r_sh"] = -148.0 - math.sin(t * 10.0) * 12.0, 148.0 + math.sin(t * 10.0) * 12.0
        p["l_el"], p["r_el"] = -15.0, 15.0
        p["l_hip"], p["r_hip"] = -16.0, 16.0
    elif pose == "facepalm":
        p["torso"], p["head"] = 10.0, 16.0
        p["r_sh"], p["r_el"] = 62.0, 95.0
        p["l_sh"], p["l_el"] = -18.0, 15.0
    elif pose == "panic":
        sh = math.sin(t * 22.0)
        p["hip_dy"] = -abs(sh) * 10.0
        p["torso"], p["head"] = sh * 7.0, -sh * 8.0
        p["l_sh"], p["r_sh"] = -135.0 + sh * 20.0, 135.0 + sh * 20.0
        p["l_el"], p["r_el"] = 45.0, -45.0
        p["l_hip"], p["r_hip"] = -20.0 + sh * 8.0, 20.0 - sh * 8.0
    elif pose in ("sit_desk", "typing"):
        p["hip_dy"] = 36.0
        p["torso"] = 10.0 + breath * 0.4
        p["l_hip"], p["l_knee"] = 78.0, -78.0
        p["r_hip"], p["r_knee"] = 85.0, -82.0
        if pose == "typing":
            tp = math.sin(t * 20.0) * 10.0
            p["l_sh"], p["l_el"] = 36.0 + tp, 58.0 - tp
            p["r_sh"], p["r_el"] = 46.0 - tp, 50.0 + tp
        else:
            p["l_sh"], p["l_el"] = 25.0, 55.0
            p["r_sh"], p["r_el"] = 32.0, 50.0
    elif pose == "hold_both":
        b = math.sin(t * 3.5) * 4.0
        p["l_sh"], p["l_el"] = -65.0 - b, -30.0
        p["r_sh"], p["r_el"] = 65.0 + b, 30.0
    elif pose == "kick":
        k = max(0.0, math.sin(t * 8.0))
        p["torso"] = -15.0 * k
        p["r_hip"], p["r_knee"] = 15.0 + 78.0 * k, -10.0 * (1.0 - k)
        p["l_hip"], p["l_sh"], p["r_sh"] = -12.0, -45.0, 45.0
    elif pose == "punch":
        k = max(0.0, math.sin(t * 9.0))
        p["torso"] = 14.0 * k
        p["r_sh"], p["r_el"] = 30.0 + 62.0 * k, 60.0 * (1.0 - k)
        p["l_sh"], p["l_el"] = -35.0, 65.0
        p["l_hip"], p["r_hip"] = -22.0, 24.0
    elif pose == "fall":
        p["hip_dy"], p["torso"] = 82.0, -78.0
        p["l_sh"], p["r_sh"] = -120.0, -60.0
        p["l_hip"], p["r_hip"] = 45.0, 70.0
    elif pose == "bow":
        p["torso"], p["head"] = 48.0, 15.0
        p["l_sh"], p["r_sh"] = 15.0, 18.0

    return p


# ---------------------------------------------------------------------------
# Drawing Primitives
# ---------------------------------------------------------------------------
def jitter(seed: int, amp: float) -> float:
    if amp <= 0.0:
        return 0.0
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


def draw_hair(
    draw: ImageDraw.ImageDraw,
    hx: float,
    hy: float,
    head_r: float,
    s: float,
    dir_sign: float,
    hair: Optional[str],
    hair_col: Tuple[int, int, int],
    outline: Tuple[int, int, int],
    sw: int,
    layer: str = "front",
) -> None:
    if not hair or hair == "bald":
        return
    if hair == "bob":
        if layer == "back":
            draw.rounded_rectangle(
                (hx - head_r * 1.18, hy - head_r * 1.12, hx + head_r * 1.18, hy + head_r * 1.15),
                radius=int(head_r * 0.75),
                fill=hair_col,
                outline=outline,
                width=sw,
            )
        else:
            # Top bangs + side sweep
            draw.chord(
                (hx - head_r * 1.12, hy - head_r * 1.12, hx + head_r * 1.12, hy + head_r * 0.15),
                180, 360, fill=hair_col, outline=outline, width=sw,
            )
            # Cute hair clip
            cx = hx + head_r * 0.45 * dir_sign
            cy = hy - head_r * 0.55
            draw.rounded_rectangle((cx - 10 * s, cy - 4 * s, cx + 10 * s, cy + 4 * s), radius=3, fill=(250, 204, 21), outline=outline, width=max(2, sw // 2))
    elif hair == "bun":
        if layer == "back":
            bx = hx - head_r * 0.15 * dir_sign
            by = hy - head_r * 1.22
            br = head_r * 0.45
            draw.ellipse((bx - br, by - br, bx + br, by + br), fill=hair_col, outline=outline, width=sw)
        else:
            draw.chord(
                (hx - head_r * 1.06, hy - head_r * 1.08, hx + head_r * 1.06, hy - head_r * 0.05),
                180, 360, fill=hair_col, outline=outline, width=sw,
            )
    elif hair == "curly":
        if layer == "front":
            for deg in range(190, 355, 26):
                rad = math.radians(deg)
                px = hx + math.cos(rad) * head_r * 0.96
                py = hy + math.sin(rad) * head_r * 0.96
                pr = head_r * 0.34
                draw.ellipse((px - pr, py - pr, px + pr, py + pr), fill=hair_col, outline=outline, width=max(2, sw - 1))
    elif hair == "spiky":
        if layer == "front":
            pts = [
                (hx - head_r * 0.95, hy - head_r * 0.3),
                (hx - head_r * 0.75, hy - head_r * 1.18),
                (hx - head_r * 0.3, hy - head_r * 0.85),
                (hx, hy - head_r * 1.32),
                (hx + head_r * 0.35, hy - head_r * 0.85),
                (hx + head_r * 0.8, hy - head_r * 1.15),
                (hx + head_r * 0.95, hy - head_r * 0.3),
            ]
            draw.polygon(pts, fill=hair_col, outline=outline)
            draw.line(pts, fill=outline, width=sw)
    elif hair == "short":
        if layer == "front":
            draw.chord(
                (hx - head_r * 1.05, hy - head_r * 1.08, hx + head_r * 1.05, hy - head_r * 0.15),
                185, 355, fill=hair_col, outline=outline, width=sw,
            )



def draw_character(
    draw: ImageDraw.ImageDraw,
    x: float,
    ground_y: float,
    scale: float,
    style: str,
    pose: str,
    expression: str,
    t: float,
    frame_idx: int,
    color: Tuple[int, int, int],
    bg_color: Tuple[int, int, int],
    skin_color: Tuple[int, int, int],
    outfit_color: Optional[Tuple[int, int, int]],
    hair: Optional[str],
    hair_color: Tuple[int, int, int],
    facing: str = "right",
    accessory: Optional[str] = None,
    mouth_open: float = 0.0,
    mouth_wide: float = 0.5,
    wobble: bool = True,
    label: Optional[str] = None,
    accent: Tuple[int, int, int] = (37, 99, 235),
    img: Optional[Image.Image] = None,
    base_scale: Optional[float] = None,
) -> Tuple[float, float]:
    """Draw a stickman ('classic') or dressed story stick-cartoon ('story'). Returns (head_cx, head_top_y)."""
    dir_sign = 1.0 if facing != "left" else -1.0
    ang = dict(get_pose_angles(pose, t))
    # Natural speaking head nod & subtle torso emphasis (stops cleanly on silence)
    if mouth_open >= 0.14 and expression not in ("dead",):
        ang["head"] += mouth_open * 3.4 * math.sin(t * 7.2)
        ang["torso"] += mouth_open * 1.1 * math.sin(t * 3.6)
    # Subtle Disney-style squash-and-stretch on vertical bounce poses
    stretch = 1.0 + clamp(-ang["hip_dy"] / 320.0, -0.05, 0.08)
    s = scale
    is_story = style == "story"

    # Proportions: Story style has larger round head (~1/3 total height) & dressed torso
    if is_story:
        leg_upper, leg_lower = 46.0 * s * stretch, 46.0 * s * stretch
        torso_len = 86.0 * s * stretch
        arm_upper, arm_lower = 44.0 * s, 42.0 * s
        head_r = 52.0 * s
        stroke = max(3, int(round(6.5 * s)))
        outline = (24, 24, 28)
        limb_col = (24, 24, 28)
    else:
        leg_upper, leg_lower = 54.0 * s * stretch, 54.0 * s * stretch
        torso_len = 76.0 * s * stretch
        arm_upper, arm_lower = 44.0 * s, 42.0 * s
        head_r = 28.0 * s
        stroke = max(3, int(round(6.5 * s)))
        outline = color
        limb_col = color

    boil_step = frame_idx // 3
    wamp = (0.8 * s if is_story else 1.3 * s) if wobble else 0.0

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
    neck = vec_up(shoulder, ang["torso"] + ang["head"] * 0.4, 6.0 * s)
    head_c = vec_up(neck, ang["torso"] + ang["head"], head_r * 0.92)

    l_knee = vec_down(hip, ang["l_hip"], leg_upper)
    l_foot = vec_down(l_knee, ang["l_hip"] + ang["l_knee"], leg_lower)
    r_knee = vec_down(hip, ang["r_hip"], leg_upper)
    r_foot = vec_down(r_knee, ang["r_hip"] + ang["r_knee"], leg_lower)

    l_sh_pt = (shoulder[0] - (22.0 * s if is_story else 0.0), shoulder[1] + (10.0 * s if is_story else 0.0))
    r_sh_pt = (shoulder[0] + (22.0 * s if is_story else 0.0), shoulder[1] + (10.0 * s if is_story else 0.0))
    l_elbow = vec_down(l_sh_pt, ang["l_sh"], arm_upper)
    l_hand = vec_down(l_elbow, ang["l_sh"] + ang["l_el"], arm_lower)
    r_elbow = vec_down(r_sh_pt, ang["r_sh"], arm_upper)
    r_hand = vec_down(r_elbow, ang["r_sh"] + ang["r_el"], arm_lower)

    # Contact shadow
    sh_rx = (44.0 if is_story else 34.0) * s
    sh_ry = 8.0 * s
    draw.ellipse((x - sh_rx, ground_y - sh_ry, x + sh_rx, ground_y + sh_ry), fill=darken(bg_color, 26))

    # Back hair (behind head/torso)
    if is_story:
        draw_hair(draw, head_c[0], head_c[1], head_r, s, dir_sign, hair, hair_color, outline, stroke, layer="back")

    # Back limbs
    draw_limb(draw, hip, l_knee, limb_col, stroke, boil_step * 11 + 1, wamp)
    draw_limb(draw, l_knee, l_foot, limb_col, stroke, boil_step * 11 + 2, wamp)
    draw_limb(draw, l_sh_pt, l_elbow, limb_col, stroke, boil_step * 11 + 3, wamp)
    draw_limb(draw, l_elbow, l_hand, limb_col, stroke, boil_step * 11 + 4, wamp)

    # Torso: dressed tunic/coat for story style, classic line for classic style
    if is_story:
        body_col = outfit_color or accent
        top_w = 28.0 * s
        bot_w = 38.0 * s
        # Rounded trapezoid coat/tunic
        body_poly = [
            (shoulder[0] - top_w, shoulder[1] - 4 * s),
            (shoulder[0] + top_w, shoulder[1] - 4 * s),
            (hip[0] + bot_w, hip[1] + 10 * s),
            (hip[0] - bot_w, hip[1] + 10 * s),
        ]
        draw.polygon(body_poly, fill=body_col)
        # Subtle side shading
        shade_poly = [
            (shoulder[0] + top_w * 0.25, shoulder[1] - 2 * s),
            (shoulder[0] + top_w, shoulder[1] - 2 * s),
            (hip[0] + bot_w, hip[1] + 10 * s),
            (hip[0] + bot_w * 0.35, hip[1] + 10 * s),
        ]
        draw.polygon(shade_poly, fill=darken(body_col, 24))
        # Collar / lapel V
        v_tip = (lerp(shoulder[0], hip[0], 0.42), lerp(shoulder[1], hip[1], 0.42))
        draw.polygon(
            [(shoulder[0] - 14 * s, shoulder[1] - 2 * s), (shoulder[0] + 14 * s, shoulder[1] - 2 * s), v_tip],
            fill=lighten(body_col, 42),
        )
        # Crisp outline
        draw.line(body_poly + [body_poly[0]], fill=outline, width=stroke, joint="curve")
    else:
        draw_limb(draw, hip, shoulder, limb_col, stroke, boil_step * 11 + 5, wamp)

    if accessory == "tie":
        t_mid = (lerp(shoulder[0], hip[0], 0.52), lerp(shoulder[1], hip[1], 0.52))
        t_tip = (lerp(shoulder[0], hip[0], 0.72), lerp(shoulder[1], hip[1], 0.72))
        draw.polygon(
            [(shoulder[0], shoulder[1] + 4 * s), (t_mid[0] - 6 * s, t_mid[1]), t_tip, (t_mid[0] + 6 * s, t_mid[1])],
            fill=accent,
            outline=outline if is_story else None,
        )
    elif accessory == "krama":
        # Traditional checked scarf around neck
        draw.rounded_rectangle(
            (shoulder[0] - 26 * s, shoulder[1] - 8 * s, shoulder[0] + 26 * s, shoulder[1] + 10 * s),
            radius=int(6 * s),
            fill=(185, 28, 52),
            outline=outline,
            width=max(2, stroke // 2),
        )

    # Front limbs
    draw_limb(draw, hip, r_knee, limb_col, stroke, boil_step * 11 + 6, wamp)
    draw_limb(draw, r_knee, r_foot, limb_col, stroke, boil_step * 11 + 7, wamp)
    draw_limb(draw, r_sh_pt, r_elbow, limb_col, stroke, boil_step * 11 + 8, wamp)
    draw_limb(draw, r_elbow, r_hand, limb_col, stroke, boil_step * 11 + 9, wamp)

    # Head circle
    hx, hy = head_c
    head_fill = skin_color if is_story else bg_color
    draw.ellipse((hx - head_r, hy - head_r, hx + head_r, hy + head_r), fill=head_fill, outline=outline, width=stroke)
    if is_story:
        # Subtle warm shading arc at bottom-right of face
        draw.arc(
            (hx - head_r + stroke, hy - head_r + stroke, hx + head_r - stroke, hy + head_r - stroke),
            start=15,
            end=135,
            fill=darken(head_fill, 18),
            width=max(3, int(6 * s)),
        )

    # Facial features
    face_scale = (1.55 if is_story else 1.0) * s
    fx = hx + (6.0 if is_story else 5.0) * s * dir_sign
    ey = hy - (3.0 if is_story else 4.0) * face_scale
    eye_dx = 10.5 * face_scale
    eye_r = max(2.5, (5.8 if is_story else 3.2) * face_scale)
    blink = (t % 3.4) > 3.28 and expression not in ("shocked", "surprised", "dead", "angry", "squint")

    def draw_eye(ex: float, ey_pos: float, is_left: bool) -> None:
        if expression == "dead":
            d = 5.0 * face_scale
            draw.line([(ex - d, ey_pos - d), (ex + d, ey_pos + d)], fill=outline, width=max(2, int(3 * s)))
            draw.line([(ex - d, ey_pos + d), (ex + d, ey_pos - d)], fill=outline, width=max(2, int(3 * s)))
        elif expression == "squint":
            d = 6.0 * face_scale
            if is_left:
                draw.line([(ex - d, ey_pos - d * 0.7), (ex + d, ey_pos), (ex - d, ey_pos + d * 0.7)], fill=outline, width=max(3, int(3.8 * s)))
            else:
                draw.line([(ex + d, ey_pos - d * 0.7), (ex - d, ey_pos), (ex + d, ey_pos + d * 0.7)], fill=outline, width=max(3, int(3.8 * s)))
        elif blink or expression == "laugh":
            draw.arc((ex - 6 * face_scale, ey_pos - 4 * face_scale, ex + 6 * face_scale, ey_pos + 6 * face_scale), 190, 350, fill=outline, width=max(2, int(3.2 * s)))
        elif is_story:
            # Cartoon expressive sclera + pupil + catchlight
            er = eye_r * (1.2 if expression in ("shocked", "surprised") else 1.0)
            draw.ellipse((ex - er, ey_pos - er * 1.1, ex + er, ey_pos + er * 1.1), fill=(255, 255, 255), outline=outline, width=max(2, int(2.8 * s)))
            pr = er * (0.38 if expression in ("shocked", "surprised") else 0.56)
            px = ex + 1.5 * s * dir_sign
            draw.ellipse((px - pr, ey_pos - pr, px + pr, ey_pos + pr), fill=outline)
            # White shine dot
            sr_dot = max(1.2, pr * 0.35)
            draw.ellipse((px - pr * 0.4 - sr_dot, ey_pos - pr * 0.4 - sr_dot, px - pr * 0.4 + sr_dot, ey_pos - pr * 0.4 + sr_dot), fill=(255, 255, 255))
        elif expression in ("shocked", "surprised"):
            er = 5.5 * s
            draw.ellipse((ex - er, ey_pos - er, ex + er, ey_pos + er), outline=outline, width=max(2, stroke // 2))
            draw.ellipse((ex - 2 * s, ey_pos - 2 * s, ex + 2 * s, ey_pos + 2 * s), fill=outline)
        else:
            draw.ellipse((ex - eye_r, ey_pos - eye_r, ex + eye_r, ey_pos + eye_r), fill=outline)

    draw_eye(fx - eye_dx, ey, True)
    draw_eye(fx + eye_dx, ey, False)

    # Eyebrows
    brow_w = max(2, int(round((4.2 if is_story else 3.0) * s)))
    by_off = 10.5 * face_scale
    if expression == "angry":
        draw.line([(fx - eye_dx - 6 * face_scale, ey - by_off - 2 * s), (fx - eye_dx + 7 * face_scale, ey - by_off + 5 * s)], fill=outline, width=brow_w)
        draw.line([(fx + eye_dx - 7 * face_scale, ey - by_off + 5 * s), (fx + eye_dx + 6 * face_scale, ey - by_off - 2 * s)], fill=outline, width=brow_w)
    elif expression in ("sad", "sweat"):
        draw.line([(fx - eye_dx - 6 * face_scale, ey - by_off + 4 * s), (fx - eye_dx + 6 * face_scale, ey - by_off - 3 * s)], fill=outline, width=brow_w)
        draw.line([(fx + eye_dx - 6 * face_scale, ey - by_off - 3 * s), (fx + eye_dx + 6 * face_scale, ey - by_off + 4 * s)], fill=outline, width=brow_w)
    elif expression == "confused":
        draw.line([(fx - eye_dx - 5 * face_scale, ey - by_off), (fx - eye_dx + 5 * face_scale, ey - by_off)], fill=outline, width=brow_w)
        draw.arc((fx + eye_dx - 6 * face_scale, ey - by_off - 6 * s, fx + eye_dx + 6 * face_scale, ey - by_off + 4 * s), 190, 350, fill=outline, width=brow_w)
    elif expression == "smug":
        draw.line([(fx - eye_dx - 6 * face_scale, ey - by_off), (fx - eye_dx + 6 * face_scale, ey - by_off + 2 * s)], fill=outline, width=brow_w)
        draw.line([(fx + eye_dx - 6 * face_scale, ey - by_off + 2 * s), (fx + eye_dx + 6 * face_scale, ey - by_off - 4 * s)], fill=outline, width=brow_w)
    elif is_story and expression not in ("squint", "dead"):
        draw.line([(fx - eye_dx - 5 * face_scale, ey - by_off), (fx - eye_dx + 5 * face_scale, ey - by_off)], fill=outline, width=brow_w)
        draw.line([(fx + eye_dx - 5 * face_scale, ey - by_off), (fx + eye_dx + 5 * face_scale, ey - by_off)], fill=outline, width=brow_w)

    # Mouth (strict voice-synced lip-sync: opens/closes on active speech, strictly closed when silent/not talking)
    my = hy + 11.5 * face_scale
    mw = max(2, int(round((3.8 if is_story else 3.2) * s)))
    if mouth_open >= 0.14 and expression not in ("dead",):
        m_lvl = clamp((mouth_open - 0.14) / 0.86, 0.0, 1.0)
        # mouth_wide: 0.0 = rounder back vowel (ូ/ោ/ុ), 1.0 = wider front vowel (ា/ែ/េ/ី)
        w_factor = 0.78 + 0.44 * clamp(mouth_wide, 0.0, 1.0)
        rx = (4.6 + 4.0 * m_lvl) * w_factor * face_scale
        ry = (2.0 + 6.0 * m_lvl) * (1.12 - 0.20 * clamp(mouth_wide, 0.0, 1.0)) * face_scale
        draw.ellipse((fx - rx, my - ry * 0.72, fx + rx, my + ry * 1.15), fill=(120, 30, 40) if is_story else None, outline=outline, width=mw)
        # Subtle inner tongue hint on wide open Khmer vowels in story style
        if is_story and m_lvl > 0.42:
            draw.arc((fx - rx * 0.55, my + ry * 0.15, fx + rx * 0.55, my + ry * 1.05), 195, 345, fill=(224, 112, 120), width=max(2, int(2.4 * s)))
    elif expression in ("happy", "smile", "laugh"):
        draw.arc((fx - 9 * face_scale, my - 7 * face_scale, fx + 9 * face_scale, my + 7 * face_scale), 15, 165, fill=outline, width=mw)
    elif expression in ("shocked", "surprised"):
        draw.arc((fx - 6 * face_scale, my, fx + 6 * face_scale, my + 8 * face_scale), 200, 340, fill=outline, width=mw)
    elif expression in ("sad", "angry", "sweat", "squint"):
        draw.arc((fx - 8 * face_scale, my - 1 * face_scale, fx + 8 * face_scale, my + 11 * face_scale), 195, 345, fill=outline, width=mw)
    elif expression == "confused":
        draw.line([(fx - 7 * face_scale, my + 2 * s), (fx + 7 * face_scale, my - 2 * s)], fill=outline, width=mw)
    elif expression == "smug":
        draw.arc((fx - 6 * face_scale, my - 5 * face_scale, fx + 10 * face_scale, my + 6 * face_scale), 10, 145, fill=outline, width=mw)
    else:
        draw.line([(fx - 7 * face_scale, my + 1 * s), (fx + 7 * face_scale, my + 1 * s)], fill=outline, width=mw)

    # Sweat drop
    if expression == "sweat" or pose == "panic":
        drop_y = hy - 14 * face_scale + (t * 28 % 12) * s
        drop_x = hx - 26 * face_scale * dir_sign
        draw.polygon([(drop_x, drop_y - 8 * s), (drop_x - 5 * s, drop_y + 4 * s), (drop_x + 5 * s, drop_y + 4 * s)], fill=(56, 189, 248))
        draw.ellipse((drop_x - 5 * s, drop_y, drop_x + 5 * s, drop_y + 9 * s), fill=(56, 189, 248))

    # Front hair
    if is_story:
        draw_hair(draw, hx, hy, head_r, s, dir_sign, hair, hair_color, outline, stroke, layer="front")

    # Head accessories
    if accessory == "glasses":
        gr = 8.5 * face_scale
        gw = max(2, int(3.0 * s))
        draw.ellipse((fx - eye_dx - gr, ey - gr, fx - eye_dx + gr, ey + gr), outline=accent, width=gw)
        draw.ellipse((fx + eye_dx - gr, ey - gr, fx + eye_dx + gr, ey + gr), outline=accent, width=gw)
        draw.line([(fx - eye_dx + gr, ey), (fx + eye_dx - gr, ey)], fill=accent, width=gw)
    elif accessory == "cap":
        draw.chord((hx - head_r * 1.06, hy - head_r * 1.15, hx + head_r * 1.06, hy - head_r * 0.1), 180, 360, fill=accent, outline=outline if is_story else None, width=max(2, stroke // 2))
        brim_x2 = hx + head_r * 1.42 * dir_sign
        draw.line([(hx - head_r * 0.9 * dir_sign, hy - head_r * 0.62), (brim_x2, hy - head_r * 0.62)], fill=accent, width=max(4, int(6.5 * s)))
    elif accessory == "crown":
        cy = hy - head_r - 2 * s
        pts = [
            (hx - 20 * s, cy), (hx - 22 * s, cy - 20 * s), (hx - 9 * s, cy - 9 * s),
            (hx, cy - 24 * s), (hx + 9 * s, cy - 9 * s), (hx + 22 * s, cy - 20 * s), (hx + 20 * s, cy),
        ]
        draw.polygon(pts, fill=(234, 179, 8), outline=outline)
    elif accessory == "headband":
        draw.line([(hx - head_r, hy - 14 * s), (hx + head_r, hy - 14 * s)], fill=accent, width=max(4, int(6 * s)))

    if label:
        kh_drawn = False
        if img is not None and has_khmer(label):
            bs = float(base_scale) if base_scale is not None else s
            base_fsize = max(18, int(round(22 * bs)))
            l_sw = 3 if is_story else 0
            l_fg = (255, 255, 255) if is_story else outline
            lbl_im = render_khmer_block(label, 420, base_fsize, l_sw, l_fg, (20, 20, 24))
            if lbl_im is not None:
                ratio = s / max(bs, 1e-4)
                if abs(ratio - 1.0) > 0.015:
                    lbl_im = lbl_im.resize(
                        (max(1, int(round(lbl_im.width * ratio))), max(1, int(round(lbl_im.height * ratio)))),
                        Image.Resampling.LANCZOS,
                    )
                img.paste(lbl_im, (int(round(x - lbl_im.width * 0.5)), int(round(ground_y + 10 * s))), lbl_im)
                kh_drawn = True
        if not kh_drawn:
            fnt = get_font(max(18, int(22 * s)), label)
            tb = draw.textbbox((0, 0), label, font=fnt)
            tw = tb[2] - tb[0]
            if is_story:
                draw.text((x - tw * 0.5, ground_y + 12 * s), label, fill=(255, 255, 255), font=fnt, stroke_width=3, stroke_fill=(20, 20, 24))
            else:
                draw.text((x - tw * 0.5, ground_y + 12 * s), label, fill=outline, font=fnt)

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
    img: Optional[Image.Image] = None,
    base_scale: Optional[float] = None,
) -> None:
    ptype = prop.get("type", "box")
    x = float(prop.get("x", 0.5)) * w
    y_val = prop.get("y")
    y = ground_y if y_val is None else float(y_val) * h
    s = float(prop.get("scale", 1.0))
    col = parse_color(prop.get("color"), theme["ink"])
    acc = parse_color(prop.get("accent"), theme["accent"])
    sw = max(3, int(round(5 * s)))

    if prop.get("bob", False):
        y += math.sin(t * 4.5) * 8.0 * s

    if ptype == "desk":
        dw, dh = 190 * s, 90 * s
        draw.line([(x - dw / 2, y - dh), (x + dw / 2, y - dh)], fill=col, width=sw + 2)
        draw.line([(x - dw / 2 + 16 * s, y - dh), (x - dw / 2 + 16 * s, y)], fill=col, width=sw)
        draw.line([(x + dw / 2 - 16 * s, y - dh), (x + dw / 2 - 16 * s, y)], fill=col, width=sw)
    elif ptype == "laptop":
        lw, lh = 68 * s, 44 * s
        draw.polygon(
            [(x - lw * 0.55, y - lh), (x + lw * 0.35, y - lh), (x + lw * 0.45, y - 6 * s), (x - lw * 0.45, y - 6 * s)],
            fill=theme["bubble_bg"], outline=col, width=sw,
        )
        draw.line([(x - lw * 0.5, y - 4 * s), (x + lw * 0.65, y - 4 * s)], fill=col, width=sw + 2)
        if int(t * 4) % 2 == 0:
            draw.line([(x - lw * 0.3, y - lh * 0.65), (x + lw * 0.1, y - lh * 0.65)], fill=acc, width=max(2, int(3 * s)))
            draw.line([(x - lw * 0.3, y - lh * 0.4), (x + lw * 0.22, y - lh * 0.4)], fill=theme["accent3"], width=max(2, int(3 * s)))
    elif ptype == "coffee":
        cw, ch = 26 * s, 32 * s
        draw.rectangle((x - cw / 2, y - ch, x + cw / 2, y), fill=theme["bubble_bg"], outline=col, width=sw)
        draw.arc((x + cw / 2 - 6 * s, y - ch * 0.8, x + cw / 2 + 12 * s, y - ch * 0.2), 270, 90, fill=col, width=sw)
        st = math.sin(t * 5.0) * 4 * s
        draw.line([(x - 5 * s, y - ch - 6 * s), (x - 5 * s + st, y - ch - 22 * s)], fill=col, width=max(2, int(2.5 * s)))
        draw.line([(x + 5 * s, y - ch - 10 * s), (x + 5 * s - st, y - ch - 26 * s)], fill=col, width=max(2, int(2.5 * s)))
    elif ptype == "lightbulb":
        r = 26 * s
        pulse = 1.0 + 0.08 * math.sin(t * 10.0)
        for deg in range(0, 360, 45):
            rad = math.radians(deg)
            draw.line(
                [(x + math.cos(rad) * r * 1.35 * pulse, y + math.sin(rad) * r * 1.35 * pulse),
                 (x + math.cos(rad) * r * 1.85 * pulse, y + math.sin(rad) * r * 1.85 * pulse)],
                fill=(234, 179, 8), width=max(3, int(4 * s)),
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
    elif ptype == "tire":
        r = 34 * s
        draw.ellipse((x - r, y - r, x + r, y + r), fill=(38, 40, 46), outline=(16, 18, 22), width=sw)
        draw.ellipse((x - r * 0.48, y - r * 0.48, x + r * 0.48, y + r * 0.48), fill=(196, 202, 210), outline=(16, 18, 22), width=max(2, sw - 1))
    elif ptype in ("exclamation", "question_mark"):
        sym = "!" if ptype == "exclamation" else "?"
        fnt = get_font(max(36, int(68 * s)), sym)
        tb = draw.textbbox((0, 0), sym, font=fnt)
        tw, th = tb[2] - tb[0], tb[3] - tb[1]
        draw.text((x - tw / 2, y - th / 2), sym, fill=acc, font=fnt, stroke_width=3, stroke_fill=(20, 20, 24))
    elif ptype == "heart":
        r = 18 * s * (1.0 + 0.1 * abs(math.sin(t * 6.0)))
        hc = theme["accent2"]
        draw.ellipse((x - r * 1.1, y - r, x + r * 0.1, y + r * 0.2), fill=hc)
        draw.ellipse((x - r * 0.1, y - r, x + r * 1.1, y + r * 0.2), fill=hc)
        draw.polygon([(x - r * 1.05, y - r * 0.15), (x + r * 1.05, y - r * 0.15), (x, y + r * 1.3)], fill=hc)
    elif ptype == "text_card":
        txt = str(prop.get("text", ""))
        if img is not None and has_khmer(txt):
            bs = float(base_scale) if base_scale is not None else s
            base_fsize = max(24, int(round(38 * bs)))
            txt_im = render_khmer_block(txt, int(w * 0.78), base_fsize, 0, col, col)
            if txt_im is not None:
                bbox = txt_im.getbbox()
                if bbox:
                    txt_im = txt_im.crop(bbox)
                ratio = s / max(bs, 1e-4)
                if abs(ratio - 1.0) > 0.015:
                    txt_im = txt_im.resize(
                        (max(1, int(round(txt_im.width * ratio))), max(1, int(round(txt_im.height * ratio)))),
                        Image.Resampling.LANCZOS,
                    )
                pad_x, pad_y = int(30 * s), int(18 * s)
                bw, bh = txt_im.width + pad_x * 2, txt_im.height + pad_y * 2
                draw.rounded_rectangle(
                    (x - bw / 2, y - bh / 2, x + bw / 2, y + bh / 2),
                    radius=int(14 * s),
                    fill=theme["bubble_bg"],
                    outline=acc,
                    width=sw,
                )
                img.paste(txt_im, (int(round(x - txt_im.width / 2)), int(round(y - txt_im.height / 2))), txt_im)
                return
        fnt = get_font(max(24, int(38 * s)), txt)
        lines = wrap_text(draw, txt, fnt, int(w * 0.78))
        pad_x, pad_y = int(28 * s), int(18 * s)
        line_h = int(48 * s)
        max_lw = max((draw.textbbox((0, 0), ln, font=fnt)[2] for ln in lines), default=100)
        bw, bh = max_lw + pad_x * 2, len(lines) * line_h + pad_y * 2
        draw.rounded_rectangle((x - bw / 2, y - bh / 2, x + bw / 2, y + bh / 2), radius=int(14 * s), fill=theme["bubble_bg"], outline=acc, width=sw)
        cur_y = y - bh / 2 + pad_y
        for ln in lines:
            lw = draw.textbbox((0, 0), ln, font=fnt)[2]
            draw.text((x - lw / 2, cur_y), ln, fill=col, font=fnt)
            cur_y += line_h
    elif ptype == "arrow":
        x2, y2 = float(prop.get("x2", prop.get("x", 0.5) + 0.15)) * w, float(prop.get("y2", prop.get("y", 0.5))) * h
        draw.line([(x, y), (x2, y2)], fill=acc, width=sw)
        ang = math.atan2(y2 - y, x2 - x)
        hl = 18 * s
        draw.polygon([(x2, y2), (x2 - hl * math.cos(ang - 0.45), y2 - hl * math.sin(ang - 0.45)), (x2 - hl * math.cos(ang + 0.45), y2 - hl * math.sin(ang + 0.45))], fill=acc)
    elif ptype == "explosion":
        prog = clamp((t % 1.2) / 1.2, 0.1, 1.0)
        pts = [(x + math.cos(math.radians(i * 22.5)) * (70 if i % 2 == 0 else 32) * s * prog,
                y + math.sin(math.radians(i * 22.5)) * (70 if i % 2 == 0 else 32) * s * prog) for i in range(16)]
        draw.polygon(pts, fill=(251, 146, 60), outline=(220, 38, 38), width=sw)
    else:
        bw, bh = 80 * s, 80 * s
        draw.rectangle((x - bw / 2, y - bh, x + bw / 2, y), fill=theme["bubble_bg"], outline=col, width=sw)


def draw_speech_bubble(
    draw: ImageDraw.ImageDraw,
    anchor: Tuple[float, float],
    text: str,
    w: int,
    theme: Dict[str, Any],
    thought: bool = False,
    pop_prog: float = 1.0,
    img: Optional[Image.Image] = None,
) -> None:
    if not text or pop_prog <= 0.05:
        return
    pop = clamp(ease_val(pop_prog, "ease_out_back"), 0.2, 1.08)
    sc_pop = min(1.0, pop)
    if img is not None and has_khmer(text):
        base_fsize = max(20, int(round(w * 0.028)))
        txt_im = render_khmer_block(text, int(w * 0.46), base_fsize, 0, theme["ink"], theme["ink"])
        if txt_im is not None:
            if abs(sc_pop - 1.0) > 0.015:
                txt_im = txt_im.resize(
                    (max(1, int(round(txt_im.width * sc_pop))), max(1, int(round(txt_im.height * sc_pop)))),
                    Image.Resampling.LANCZOS,
                )
            pad_x, pad_y = int(22 * sc_pop), int(12 * sc_pop)
            bw, bh = txt_im.width + pad_x * 2, txt_im.height + pad_y * 2
            ax, ay = anchor
            bx = clamp(ax - bw / 2, 24, w - bw - 24)
            rise = (1.0 - sc_pop) * 22.0
            by = max(24, ay - bh - 34 + rise)
            draw.rounded_rectangle((bx, by, bx + bw, by + bh), radius=20, fill=theme["bubble_bg"], outline=theme["bubble_border"], width=4)
            if thought:
                draw.ellipse((ax - 8, by + bh + 4, ax + 8, by + bh + 20), fill=theme["bubble_bg"], outline=theme["bubble_border"], width=3)
                draw.ellipse((ax - 4, by + bh + 24, ax + 6, by + bh + 34), fill=theme["bubble_bg"], outline=theme["bubble_border"], width=3)
            else:
                tx = clamp(ax, bx + 28, bx + bw - 28)
                draw.polygon([(tx - 14, by + bh - 2), (tx + 14, by + bh - 2), (ax, ay - 8)], fill=theme["bubble_bg"])
                draw.line([(tx - 14, by + bh), (ax, ay - 8), (tx + 14, by + bh)], fill=theme["bubble_border"], width=4)
            img.paste(txt_im, (int(round(bx + pad_x)), int(round(by + pad_y))), txt_im)
            return
    fnt = get_font(max(20, int(w * 0.028 * sc_pop)), text)
    lines = wrap_text(draw, text, fnt, int(w * 0.46))
    if not lines:
        return
    line_h = int(fnt.size * 1.48)
    pad_x, pad_y = int(24 * min(1.0, pop)), int(16 * min(1.0, pop))
    text_w = max(draw.textbbox((0, 0), ln, font=fnt)[2] for ln in lines)
    bw, bh = text_w + pad_x * 2, len(lines) * line_h + pad_y * 2
    ax, ay = anchor
    bx = clamp(ax - bw / 2, 24, w - bw - 24)
    rise = (1.0 - min(1.0, pop)) * 22.0
    by = max(24, ay - bh - 34 + rise)

    draw.rounded_rectangle((bx, by, bx + bw, by + bh), radius=20, fill=theme["bubble_bg"], outline=theme["bubble_border"], width=4)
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


def draw_caption(
    img: Image.Image,
    text: str,
    theme: Dict[str, Any],
    vertical: bool,
    caption_style: str = "box",
) -> None:
    if not text:
        return
    w, h = img.size
    fsize = max(28, int(w * (0.048 if caption_style == "outline" else 0.044) if vertical else 0.03))
    max_w = int(w * 0.86)

    if has_khmer(text):
        sw = max(4, int(fsize * 0.14)) if caption_style == "outline" else 0
        txt_im = render_khmer_block(text, max_w, fsize, sw, theme["caption_fg"], (14, 14, 18))
        if txt_im is not None:
            tw, th = txt_im.size
            if caption_style == "outline":
                bx = int((w - tw) / 2)
                by = int(h * (0.76 if vertical else 0.82) - th / 2)
                img.paste(txt_im, (bx, by), txt_im)
            else:
                pad_x, pad_y = 24, 12
                bw, bh = tw + pad_x * 2, th + pad_y * 2
                bx, by = int((w - bw) / 2), int(h * (0.80 if vertical else 0.84) - bh / 2)
                ov = Image.new("RGBA", (w, h), (0, 0, 0, 0))
                ImageDraw.Draw(ov).rounded_rectangle((bx, by, bx + bw, by + bh), radius=16, fill=theme["caption_bg"])
                img.paste(ov, (0, 0), ov)
                img.paste(txt_im, (bx + pad_x, by + pad_y), txt_im)
            return

    fnt = get_font(fsize, text)

    if caption_style == "outline":
        # Viral Shorts style: bold white text with thick black outline (no heavy box)
        d = ImageDraw.Draw(img)
        lines = wrap_text(d, text, fnt, max_w)
        line_h = int(fsize * 1.52)
        total_h = len(lines) * line_h
        cy = h * (0.76 if vertical else 0.82) - total_h / 2
        sw = max(4, int(fsize * 0.14))
        for ln in lines:
            lw = d.textbbox((0, 0), ln, font=fnt)[2]
            d.text(((w - lw) / 2, cy), ln, fill=theme["caption_fg"], font=fnt, stroke_width=sw, stroke_fill=(14, 14, 18))
            cy += line_h
        return

    overlay = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    od = ImageDraw.Draw(overlay)
    lines = wrap_text(od, text, fnt, int(w * 0.84))
    line_h = int(fsize * 1.52)
    pad_x, pad_y = 32, 18
    tw = max(od.textbbox((0, 0), ln, font=fnt)[2] for ln in lines)
    bw, bh = tw + pad_x * 2, len(lines) * line_h + pad_y * 2
    bx, by = (w - bw) / 2, h * (0.80 if vertical else 0.84) - bh / 2

    od.rounded_rectangle((bx, by, bx + bw, by + bh), radius=16, fill=theme["caption_bg"])
    cy = by + pad_y
    for ln in lines:
        lw = od.textbbox((0, 0), ln, font=fnt)[2]
        od.text((bx + (bw - lw) / 2, cy), ln, fill=theme["caption_fg"], font=fnt)
        cy += line_h
    img.paste(overlay, (0, 0), overlay)


# ---------------------------------------------------------------------------
# Procedural Comic SFX Synthesizer (48 kHz Mono PCM -> WAV)
# ---------------------------------------------------------------------------
def synth_sfx(kind: str, sr: int = 48000) -> np.ndarray:
    if kind == "pop":
        dur = 0.12
        t = np.linspace(0, dur, int(sr * dur), endpoint=False)
        freq = np.linspace(260, 780, len(t))
        return 0.45 * np.sin(2 * np.pi * np.cumsum(freq) / sr) * np.exp(-t * 28.0)
    if kind == "whoosh":
        dur = 0.28
        t = np.linspace(0, dur, int(sr * dur), endpoint=False)
        noise = np.random.default_rng(42).uniform(-1, 1, len(t))
        filt = np.convolve(noise, np.ones(18) / 18.0, mode="same")
        return 0.35 * filt * (np.sin(np.pi * t / dur) ** 2)
    if kind == "boing":
        dur = 0.42
        t = np.linspace(0, dur, int(sr * dur), endpoint=False)
        freq = 180 + 160 * np.sin(2 * np.pi * 7.0 * t) * np.exp(-t * 4.0) + 220 * t
        return 0.4 * np.sin(2 * np.pi * np.cumsum(freq) / sr) * np.exp(-t * 5.0)
    if kind == "ding":
        dur = 0.55
        t = np.linspace(0, dur, int(sr * dur), endpoint=False)
        return 0.35 * (np.sin(2 * np.pi * 1046.5 * t) + 0.5 * np.sin(2 * np.pi * 1568.0 * t)) * np.exp(-t * 6.0)
    if kind == "buzz":
        dur = 0.35
        t = np.linspace(0, dur, int(sr * dur), endpoint=False)
        sig = np.sign(np.sin(2 * np.pi * 115.0 * t)) * 0.5 + np.sin(2 * np.pi * 110.0 * t) * 0.5
        return 0.28 * sig * np.exp(-t * 4.0)
    if kind == "impact":
        dur = 0.25
        t = np.linspace(0, dur, int(sr * dur), endpoint=False)
        boom = np.sin(2 * np.pi * np.cumsum(np.linspace(150, 42, len(t))) / sr)
        noise = np.random.default_rng(7).uniform(-1, 1, len(t)) * np.exp(-t * 35.0)
        return 0.5 * (boom * np.exp(-t * 14.0) + 0.35 * noise)
    if kind == "typing":
        dur = 0.06
        t = np.linspace(0, dur, int(sr * dur), endpoint=False)
        return 0.25 * np.random.default_rng(11).uniform(-1, 1, len(t)) * np.exp(-t * 90.0)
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
    pcm = (np.clip(buf, -0.95, 0.95) * 32767.0).astype(np.int16)
    with wave.open(out_wav, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(pcm.tobytes())
    return True


# ---------------------------------------------------------------------------
# Background & Frame Rendering
# ---------------------------------------------------------------------------
def draw_procedural_bg(img: Image.Image, draw: ImageDraw.ImageDraw, w: int, h: int, ground_y: float, style: str, theme_name: str, theme: Dict[str, Any]) -> None:
    if style == "story" and theme_name == "story_warm":
        # Warm storybook interior/hallway perspective backdrop
        top_c = theme.get("bg_top", (74, 52, 46))
        bot_c = theme.get("bg_bot", (28, 20, 26))
        bands = 32
        for i in range(bands):
            f = i / max(1, bands - 1)
            c = (int(lerp(top_c[0], bot_c[0], f)), int(lerp(top_c[1], bot_c[1], f)), int(lerp(top_c[2], bot_c[2], f)))
            y0, y1 = int(h * i / bands), int(h * (i + 1) / bands) + 1
            draw.rectangle((0, y0, w, y1), fill=c)
        # Warm ceiling glow lamp
        cx, cy = w * 0.5, h * 0.16
        for r_mult, col in [(2.6, (96, 72, 54)), (1.7, (148, 114, 74)), (1.0, (254, 240, 178))]:
            r = w * 0.045 * r_mult
            draw.ellipse((cx - r, cy - r, cx + r, cy + r), fill=col)
        # Floor deck
        draw.rectangle((0, ground_y - 10, w, h), fill=(46, 32, 30))
        draw.line([(0, ground_y - 10), (w, ground_y - 10)], fill=(22, 16, 18), width=4)
        return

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
    draw.line([(0, ground_y), (w, ground_y)], fill=theme["ground"], width=4)


def render_scene_frame(
    scene: Dict[str, Any],
    scene_t: float,
    global_t: float,
    frame_idx: int,
    w: int,
    h: int,
    res_scale: float,
    style: str,
    theme_name: str,
    theme: Dict[str, Any],
    wobble: bool,
    vertical: bool,
    title_badge: Optional[str],
    caption_style: str,
    base_dir: Path,
    voice_level: Optional[float] = None,
    voice_wide: float = 0.5,
    caption_override: Optional[str] = None,
    use_caption_override: bool = False,
) -> Image.Image:
    dur = max(0.1, float(scene.get("duration", 3.0)))
    prog = clamp(scene_t / dur, 0.0, 1.0)
    ground_y = h * float(scene.get("ground_y", 0.70 if vertical else 0.75))

    bg_path = scene.get("bg_image")
    img = load_bg_image(bg_path, w, h, base_dir) if bg_path else None
    if img is None:
        img = Image.new("RGB", (w, h), theme["bg"])
        draw = ImageDraw.Draw(img)
        draw_procedural_bg(img, draw, w, h, ground_y, style, theme_name, theme)
    else:
        dim = float(scene.get("bg_dim", 0.0))
        if dim > 0:
            arr = (np.asarray(img, dtype=np.float32) * (1.0 - clamp(dim, 0.0, 0.8))).astype(np.uint8)
            img = Image.fromarray(arr, mode="RGB")
        draw = ImageDraw.Draw(img)

    # Spring pop-in progress for props & bubbles on scene entry (snappy 0.24s)
    prop_pop = lerp(0.76, 1.0, ease_val(clamp(scene_t / 0.24, 0.0, 1.0), "ease_out_back"))
    char_pop = lerp(0.92, 1.0, ease_val(clamp(scene_t / 0.20, 0.0, 1.0), "ease_out_back"))
    bubble_pop = clamp(scene_t / 0.18, 0.0, 1.0)

    for prop in scene.get("props", []):
        if prop.get("layer", "back") == "back":
            p_base = float(prop.get("scale", 1.0)) * res_scale
            draw_prop(draw, dict(prop, scale=p_base * prop_pop), w, h, ground_y, global_t, theme, img=img, base_scale=p_base)

    bubbles_to_draw: List[Tuple[Tuple[float, float], str, bool]] = []
    for ch in scene.get("characters", []):
        x0 = float(ch.get("x", 0.5))
        x1 = float(ch.get("x_end", x0))
        ease_mode = ch.get("ease", "ease_in_out")
        cx = lerp(x0, x1, ease_val(prog, ease_mode)) * w

        base_sc = float(ch.get("scale", 1.25 if (style == "story" and vertical) else 1.15))
        sc0 = base_sc * res_scale
        sc1 = float(ch.get("scale_end", base_sc)) * res_scale
        sc = lerp(sc0, sc1, ease_val(prog, ease_mode)) * (1.0 if abs(x1 - x0) > 0.01 else char_pop)

        ch_gy = h * float(ch.get("ground_y", scene.get("ground_y", 0.70 if vertical else 0.75)))
        speech = ch.get("speech") or ""
        thought = ch.get("thought") or ""

        is_speaker = bool(speech) or bool(ch.get("talking", False))
        # Only open mouth when real voiceover audio is actively speaking (never flap on silence)
        mouth_open = float(voice_level) if (is_speaker and voice_level is not None) else 0.0

        head_top = draw_character(
            draw=draw,
            x=cx,
            ground_y=ch_gy,
            scale=sc,
            style=ch.get("style", style),
            pose=ch.get("pose", "idle"),
            expression=ch.get("expression", "neutral"),
            t=global_t,
            frame_idx=frame_idx,
            color=parse_color(ch.get("color"), theme["ink"]),
            bg_color=theme["bg"],
            skin_color=parse_color(ch.get("skin"), theme.get("skin", (252, 243, 232))),
            outfit_color=parse_color(ch.get("outfit"), theme["accent"]) if ch.get("outfit") else None,
            hair=ch.get("hair"),
            hair_color=parse_color(ch.get("hair_color"), (36, 28, 26)),
            facing=ch.get("facing", "right"),
            accessory=ch.get("accessory"),
            mouth_open=mouth_open,
            mouth_wide=voice_wide,
            wobble=wobble,
            label=ch.get("label"),
            accent=parse_color(ch.get("accent"), theme["accent"]),
            img=img,
            base_scale=base_sc * res_scale,
        )
        if speech:
            bubbles_to_draw.append((head_top, speech, False))
        elif thought:
            bubbles_to_draw.append((head_top, thought, True))

    for prop in scene.get("props", []):
        if prop.get("layer", "back") == "front":
            p_base = float(prop.get("scale", 1.0)) * res_scale
            draw_prop(draw, dict(prop, scale=p_base * prop_pop), w, h, ground_y, global_t, theme, img=img, base_scale=p_base)

    for anchor, txt, is_thought in bubbles_to_draw:
        draw_speech_bubble(draw, anchor, txt, w, theme, thought=is_thought, pop_prog=bubble_pop, img=img)

    cam = scene.get("camera", {})
    zoom0 = float(cam.get("zoom", 1.0))
    zoom1 = float(cam.get("zoom_end", zoom0))
    zoom = lerp(zoom0, zoom1, ease_val(prog, cam.get("ease", "ease_in_out")))
    shake = float(cam.get("shake", 0.0)) * res_scale
    if zoom != 1.0 or shake > 0.0:
        sx = jitter(frame_idx * 13 + 3, shake) if shake > 0 else 0.0
        sy = jitter(frame_idx * 13 + 7, shake) if shake > 0 else 0.0
        cw, ch_h = w / max(1.0, zoom), h / max(1.0, zoom)
        focus_x = float(cam.get("focus_x", 0.5)) * w + sx
        focus_y = float(cam.get("focus_y", 0.5)) * h + sy
        left = clamp(focus_x - cw / 2, 0, w - cw)
        top = clamp(focus_y - ch_h / 2, 0, h - ch_h)
        img = img.crop((left, top, left + cw, top + ch_h)).resize((w, h), Image.Resampling.BILINEAR)

    header = scene.get("title") or title_badge
    if header:
        hfsize = max(24, int(w * (0.04 if vertical else 0.026)))
        if has_khmer(header):
            sw = max(3, int(hfsize * 0.12)) if style == "story" else 0
            fg = (255, 255, 255) if style == "story" else theme["ink"]
            hdr_im = render_khmer_block(header, int(w * 0.88), hfsize, sw, fg, (14, 14, 18))
            if hdr_im is not None:
                img.paste(hdr_im, (int((w - hdr_im.width) / 2), int(h * 0.045)), hdr_im)
                header = None
        if header:
            hdr_draw = ImageDraw.Draw(img)
            hf = get_font(hfsize, header)
            lines = wrap_text(hdr_draw, header, hf, int(w * 0.88))
            cy = h * 0.055
            for ln in lines:
                tb = hdr_draw.textbbox((0, 0), ln, font=hf)
                tw = tb[2] - tb[0]
                if style == "story":
                    hdr_draw.text(((w - tw) / 2, cy), ln, fill=(255, 255, 255), font=hf, stroke_width=max(3, int(hfsize * 0.12)), stroke_fill=(14, 14, 18))
                else:
                    hdr_draw.text(((w - tw) / 2, cy), ln, fill=theme["ink"], font=hf)
                cy += int(hfsize * 1.38)

    caption = caption_override if use_caption_override else scene.get("caption")
    if caption:
        draw_caption(img, caption, theme, vertical=vertical, caption_style=caption_style)

    return img


# ---------------------------------------------------------------------------
# SRT Export & Main Pipeline
# ---------------------------------------------------------------------------
def fmt_srt_time(sec: float) -> str:
    ms = int(round(sec * 1000))
    return f"{ms // 3600000:02d}:{(ms % 3600000) // 60000:02d}:{(ms % 60000) // 1000:02d},{ms % 1000:03d}"


def write_srt(storyboard: Dict[str, Any], srt_path: str) -> None:
    cur, idx = 0.0, 1
    out_lines: List[str] = []
    for sc in storyboard.get("scenes", []):
        dur = float(sc.get("duration", 3.0))
        cap = (sc.get("caption") or "").strip()
        if cap:
            out_lines.append(f"{idx}\n{fmt_srt_time(cur)} --> {fmt_srt_time(cur + dur)}\n{cap}\n")
            idx += 1
        cur += dur
    Path(srt_path).write_text("\n".join(out_lines), encoding="utf-8")


def gaussian_smooth_zero_phase(arr: np.ndarray, sigma_frames: float) -> np.ndarray:
    """Symmetric zero-phase Gaussian smoothing (kills rapid mouth jitter with ZERO timing lag)."""
    if sigma_frames <= 0.25 or len(arr) < 3:
        return arr.astype(np.float32, copy=True)
    radius = max(1, int(math.ceil(3.0 * sigma_frames)))
    x = np.arange(-radius, radius + 1, dtype=np.float32)
    kernel = np.exp(-0.5 * (x / sigma_frames) ** 2)
    kernel /= float(np.sum(kernel))
    padded = np.pad(arr.astype(np.float32), (radius, radius), mode="edge")
    return np.convolve(padded, kernel, mode="valid").astype(np.float32)


def extract_mouth_envelope(audio_path: str, total_frames: int, fps: int) -> Optional[Tuple[np.ndarray, np.ndarray]]:
    """
    Khmer-tuned vowel-band lip-sync extractor.
    - Uses 180-2400 Hz vowel formant energy (ignores breaths/sibilants like 's'/'t'/'k').
    - 15ms anticipation lead so mouth opens naturally with Khmer syllables.
    - Zero-phase Gaussian smoothing kills fast robotic flapping with zero timing lag.
    - Returns (openness[0..1], wideness[0..1]) per frame (round back vowels vs wide front vowels).
    """
    sr = 16000
    res = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", audio_path, "-ac", "1", "-ar", str(sr), "-f", "s16le", "-"],
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        check=False,
    )
    if res.returncode != 0 or not res.stdout:
        return None
    samples = np.frombuffer(res.stdout, dtype=np.int16).astype(np.float32) / 32768.0
    if len(samples) == 0:
        return None

    hop = sr / fps
    win = int(sr * 0.060)  # 60ms syllable window matching Khmer vowel rhythm
    lead_samples = int(sr * 0.015)  # 15ms natural human anticipation
    hann = np.hanning(win).astype(np.float32)
    freqs = np.fft.rfftfreq(win, d=1.0 / sr)
    vowel_mask = (freqs >= 180.0) & (freqs <= 2400.0)
    round_mask = (freqs >= 180.0) & (freqs <= 850.0)
    wide_mask = (freqs > 850.0) & (freqs <= 2400.0)

    padded = np.pad(samples, (win // 2, win))
    raw_rms = np.zeros(total_frames, dtype=np.float32)
    raw_wide = np.full(total_frames, 0.5, dtype=np.float32)

    for i in range(total_frames):
        s0 = int(round(i * hop)) + lead_samples
        if s0 + win <= len(padded):
            chunk = padded[s0:s0 + win]
            mag = np.abs(np.fft.rfft(chunk * hann))
            v_mag = mag[vowel_mask]
            raw_rms[i] = float(np.sqrt(np.mean(v_mag * v_mag) + 1e-12))
            e_round = float(np.sum(mag[round_mask] ** 2)) + 1e-9
            e_wide = float(np.sum(mag[wide_mask] ** 2)) + 1e-9
            raw_wide[i] = float(clamp(e_wide / (e_round + e_wide), 0.0, 1.0))

    max_v = float(raw_rms.max())
    active = raw_rms[raw_rms > max(0.01, max_v * 0.04)]
    if len(active) == 0:
        return (np.zeros(total_frames, dtype=np.float32), raw_wide)

    peak = float(np.percentile(active, 90))
    floor = max(0.015, peak * 0.12)
    level = np.clip((raw_rms - floor) / max(peak - floor, 0.01), 0.0, 1.0)
    # Crisp syllable open/close dynamics with strict silence gating
    smooth_open = gaussian_smooth_zero_phase(level ** 1.05, sigma_frames=0.020 * fps)
    smooth_open[raw_rms < floor] = 0.0
    smooth_open[smooth_open < 0.14] = 0.0
    smooth_wide = gaussian_smooth_zero_phase(raw_wide, sigma_frames=0.040 * fps)
    return (smooth_open, smooth_wide)


def probe_audio_duration(audio_path: str) -> Optional[float]:
    """Return exact decoded audio duration in seconds using ffprobe."""
    res = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", audio_path],
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        text=True,
        check=False,
    )
    if res.returncode == 0 and res.stdout.strip():
        try:
            return float(res.stdout.strip())
        except ValueError:
            return None
    return None


def write_srt_from_captions(captions: List[Dict[str, Any]], srt_path: str) -> None:
    out_lines: List[str] = []
    for idx, cue in enumerate(captions, 1):
        txt = (cue.get("text") or "").strip()
        if txt:
            out_lines.append(f"{idx}\n{fmt_srt_time(float(cue['startSec']))} --> {fmt_srt_time(float(cue['endSec']))}\n{txt}\n")
    Path(srt_path).write_text("\n".join(out_lines), encoding="utf-8")


def active_caption_at(captions: List[Dict[str, Any]], t: float) -> Optional[str]:
    for cue in captions:
        if float(cue["startSec"]) <= t < float(cue["endSec"]):
            return str(cue.get("text") or "").strip() or None
    return None


def main() -> None:
    parser = argparse.ArgumentParser(description="Render stickman animation MP4 from storyboard JSON.")
    parser.add_argument("storyboard", help="Path to storyboard JSON file")
    parser.add_argument("-o", "--output", default="output/stickman.mp4", help="Output MP4 path")
    parser.add_argument("--audio", help="Optional voiceover audio file (wav/mp3)")
    parser.add_argument("--timings", help="Optional timings.json to lock exact video scenes & CC to voiceover")
    parser.add_argument("--bgm", help="Optional background music file (wav/mp3)")
    parser.add_argument("--write-srt", help="Optional output SRT caption path")
    parser.add_argument("--snapshots", help="Optional directory to save 1 preview PNG per scene")
    parser.add_argument("--scale", type=float, default=1.0, help="Resolution scale (e.g. 0.5 for fast preview)")
    args = parser.parse_args()

    sb_path = Path(args.storyboard).resolve()
    sb = json.loads(sb_path.read_text(encoding="utf-8"))
    style = sb.get("style", "story")
    aspect = sb.get("aspect", "9:16")
    vertical = aspect != "16:9"
    base_w, base_h = (1080, 1920) if vertical else (1920, 1080)
    w = int(round(base_w * args.scale)) // 2 * 2
    h = int(round(base_h * args.scale)) // 2 * 2
    fps = int(sb.get("fps", 30))
    default_theme = "story_warm" if style == "story" else "whiteboard"
    theme_name = sb.get("theme", default_theme)
    theme = THEMES.get(theme_name, THEMES[default_theme])
    wobble = bool(sb.get("wobble", True))
    title_badge = sb.get("title")
    caption_style = sb.get("caption_style", "outline" if style == "story" else "box")
    scenes = sb.get("scenes", [])
    if not scenes:
        print("Error: storyboard has no scenes.", file=sys.stderr)
        sys.exit(1)

    timings_data = json.loads(Path(args.timings).read_text(encoding="utf-8")) if (args.timings and os.path.exists(args.timings)) else None
    timings_captions: Optional[List[Dict[str, Any]]] = None

    if timings_data:
        fps = int(timings_data.get("fps", fps))
        total_dur = float(timings_data["durationSec"])
        total_frames = int(timings_data.get("totalFrames", math.ceil(total_dur * fps)))
        timings_captions = timings_data.get("captions") or None
        t_scenes = timings_data.get("scenes") or []
        if len(t_scenes) == len(scenes):
            for sc, ts in zip(scenes, t_scenes):
                sc["duration"] = max(0.05, float(ts["endSec"]) - float(ts["startSec"]))
        else:
            raw_dur = sum(float(s.get("duration", 3.0)) for s in scenes)
            if raw_dur > 0:
                ratio = total_dur / raw_dur
                for sc in scenes:
                    sc["duration"] = float(sc.get("duration", 3.0)) * ratio
                    for ev in sc.get("sfx", []) if isinstance(sc.get("sfx"), list) else []:
                        if isinstance(ev, dict) and "at" in ev:
                            ev["at"] = float(ev["at"]) * ratio
    else:
        raw_dur = sum(float(s.get("duration", 3.0)) for s in scenes)
        audio_dur = probe_audio_duration(args.audio) if (args.audio and os.path.exists(args.audio)) else None
        if audio_dur and raw_dur > 0 and abs(raw_dur - audio_dur) > 0.05:
            # Lock storyboard scenes & CC to real voiceover duration so voice never races ahead
            ratio = audio_dur / raw_dur
            for sc in scenes:
                sc["duration"] = float(sc.get("duration", 3.0)) * ratio
                for ev in sc.get("sfx", []) if isinstance(sc.get("sfx"), list) else []:
                    if isinstance(ev, dict) and "at" in ev:
                        ev["at"] = float(ev["at"]) * ratio
            total_dur = audio_dur
        else:
            total_dur = raw_dur
        total_frames = max(1, int(math.ceil(total_dur * fps)))

    # Compute exact cumulative frame ranges [start_frame, end_frame) matching ceil(t * fps)
    scene_ranges: List[Tuple[int, int, Dict[str, Any]]] = []
    acc_sec = 0.0
    for i, sc in enumerate(scenes):
        f0 = int(math.ceil(acc_sec * fps))
        acc_sec += float(sc.get("duration", 3.0))
        f1 = total_frames if i == len(scenes) - 1 else min(total_frames, int(math.ceil(acc_sec * fps)))
        if f1 > f0:
            scene_ranges.append((f0, f1, sc))

    out_path = Path(args.output)
    out_path.parent.mkdir(parents=True, exist_ok=True)

    if args.write_srt:
        Path(args.write_srt).parent.mkdir(parents=True, exist_ok=True)
        if timings_captions is not None:
            write_srt_from_captions(timings_captions, args.write_srt)
        else:
            write_srt(sb, args.write_srt)

    snap_dir = Path(args.snapshots) if args.snapshots else None
    if snap_dir:
        snap_dir.mkdir(parents=True, exist_ok=True)

    with tempfile.TemporaryDirectory() as tmpdir:
        sfx_wav = os.path.join(tmpdir, "sfx.wav")
        has_sfx = build_sfx_track(sb, total_dur, sfx_wav)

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
            filter_parts.append(f"[{idx}:a]volume=0.75[a{idx}]")
            audio_inputs.append(f"[a{idx}]")
            idx += 1
        if args.bgm and os.path.exists(args.bgm):
            cmd += ["-stream_loop", "-1", "-i", args.bgm]
            filter_parts.append(f"[{idx}:a]volume=0.14[a{idx}]")
            audio_inputs.append(f"[a{idx}]")
            idx += 1

        exact_vid_dur = total_frames / float(fps)
        if len(audio_inputs) > 1:
            mix = "".join(audio_inputs) + f"amix=inputs={len(audio_inputs)}:duration=longest:normalize=0,apad=whole_dur={exact_vid_dur:.6f}[aout]"
            cmd += ["-filter_complex", ";".join(filter_parts + [mix]), "-map", "0:v", "-map", "[aout]"]
        elif len(audio_inputs) == 1:
            pad_f = f"{audio_inputs[0]}apad=whole_dur={exact_vid_dur:.6f}[aout]"
            cmd += ["-filter_complex", ";".join(filter_parts + [pad_f]), "-map", "0:v", "-map", "[aout]"]
        else:
            cmd += ["-map", "0:v"]

        cmd += ["-c:v", "libx264", "-preset", "fast", "-crf", "18", "-pix_fmt", "yuv420p", "-movflags", "+faststart"]
        if audio_inputs:
            cmd += ["-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-t", f"{exact_vid_dur:.6f}"]
        cmd.append(str(out_path))

        proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
        assert proc.stdin is not None

        mouth_data = (
            extract_mouth_envelope(args.audio, total_frames, fps)
            if (args.audio and os.path.exists(args.audio))
            else None
        )
        mouth_env = mouth_data[0] if mouth_data is not None else None
        mouth_wide_env = mouth_data[1] if mouth_data is not None else None

        for s_idx, (f0, f1, sc) in enumerate(scene_ranges):
            n_frames = f1 - f0
            snap_frame = f0 + n_frames // 2
            for global_frame in range(f0, f1):
                global_t = global_frame / fps
                v_lvl = float(mouth_env[global_frame]) if (mouth_env is not None and global_frame < len(mouth_env)) else None
                v_wide = float(mouth_wide_env[global_frame]) if (mouth_wide_env is not None and global_frame < len(mouth_wide_env)) else 0.5
                cc_override = active_caption_at(timings_captions, global_t) if timings_captions is not None else None
                img = render_scene_frame(
                    scene=sc,
                    scene_t=(global_frame - f0) / fps,
                    global_t=global_t,
                    frame_idx=global_frame,
                    w=w,
                    h=h,
                    res_scale=w / base_w,
                    style=style,
                    theme_name=theme_name,
                    theme=theme,
                    wobble=wobble,
                    vertical=vertical,
                    title_badge=title_badge,
                    caption_style=caption_style,
                    base_dir=sb_path.parent,
                    voice_level=v_lvl,
                    voice_wide=v_wide,
                    caption_override=cc_override,
                    use_caption_override=(timings_captions is not None),
                )
                if snap_dir and global_frame == snap_frame:
                    img.save(snap_dir / f"scene_{s_idx + 1:02d}.png")
                proc.stdin.write(img.tobytes())

        proc.stdin.close()
        ret = proc.wait()
        if ret != 0:
            print(f"FFmpeg failed with exit code {ret}", file=sys.stderr)
            sys.exit(ret)

    print(f"Rendered: {out_path} ({w}x{h} @ {fps}fps, {total_dur:.2f}s, {len(scenes)} scenes, style={style})")


if __name__ == "__main__":
    main()

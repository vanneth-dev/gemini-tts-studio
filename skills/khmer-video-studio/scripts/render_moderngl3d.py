#!/usr/bin/env python3
"""Render a stylized 3D ModernGL cartoon video from storyboard.json (or scene.py) + timings.json + Khmer voiceover."""

import argparse
import hashlib
import importlib.util
import json
import math
import os
import shutil
import subprocess
import sys
import tempfile
from functools import lru_cache
from pathlib import Path

import cv2 as cv
import numpy as np


def find_studio_root() -> Path:
    here = Path(__file__).resolve()
    for parent in here.parents:
        if (parent / "studio" / "animation-engine").is_dir():
            return parent
    raise FileNotFoundError("Could not locate studio/animation-engine in workspace.")


STUDIO_ROOT = find_studio_root()
ENGINE_DIR = STUDIO_ROOT / "studio" / "animation-engine"
SWIFT_TEXT = Path(__file__).resolve().parent / "render_text_macos.swift"
if str(ENGINE_DIR) not in sys.path:
    sys.path.insert(0, str(ENGINE_DIR))

from engine.animation import gesture, turn, walk  # noqa: E402
from engine.camera import Shot  # noqa: E402
from engine.characters import CharacterSpec, pose  # noqa: E402
from engine.characters import presets as char_presets  # noqa: E402
from engine.core import V  # noqa: E402
from engine.environments import bank, bridge, house, lantern, pine, terrain, tower  # noqa: E402
from engine.renderer import Renderer  # noqa: E402
from engine.scene import Scene  # noqa: E402


PRESET_MAP = {
    "dew": char_presets.dew,
    "pip": char_presets.pip,
    "ren": char_presets.ren,
    "skier": char_presets.skier,
    "guest": char_presets.guest,
    "fur": char_presets.fur,
    "gunner": char_presets.gunner,
    "mayor": char_presets.mayor,
    "owner": char_presets.owner,
    "waiter": char_presets.waiter,
    "baker": char_presets.baker,
    "driver": char_presets.driver,
    "flat": char_presets.flat,
    "bowler": char_presets.bowler,
    "brim": char_presets.brim,
}

EXPR_MAP = {
    "neutral": "neutral",
    "happy": "smile",
    "smile": "smile",
    "laugh": "smile",
    "surprised": "surprised",
    "shocked": "surprised",
    "angry": "determined",
    "determined": "determined",
    "squint": "squint",
    "smug": "squint",
    "sad": "sad",
    "worried": "sad",
    "blink": "blink",
}


def build_char_spec(spec: dict) -> CharacterSpec:
    preset_name = str(spec.get("preset", "")).lower()
    if preset_name in PRESET_MAP and not any(
        k in spec for k in ("skin", "body", "clothes", "hair", "hat", "style")
    ):
        return PRESET_MAP[preset_name]
    base = PRESET_MAP.get(preset_name, char_presets.dew)
    return CharacterSpec(
        name=str(spec.get("name", spec.get("id", base.name))),
        style=str(spec.get("style", base.style)),
        skin=str(spec.get("skin", base.skin)),
        body=str(spec.get("body", spec.get("shirt", base.body))),
        clothes=str(spec.get("clothes", spec.get("accent", base.clothes))),
        hair=str(spec.get("hair", spec.get("hairColor", base.hair))),
        hat=str(spec.get("hat", spec.get("hatColor", base.hat))),
        cheek=str(spec.get("cheek", base.cheek)),
        eyes=str(spec.get("eyes", base.eyes)),
        mouth=str(spec.get("mouth", base.mouth)),
        ratio=float(spec.get("ratio", base.ratio)),
        band=tuple(spec.get("band", base.band)),
        expression=EXPR_MAP.get(str(spec.get("expression", "smile")).lower(), "smile"),
    )


def build_world_fn(world_kind: str):
    def world(m):
        if world_kind == "village":
            ax = np.linspace(-60, 60, 80)
            terrain(m, ax, ax, lambda x, z: np.maximum(-z - 6, 0) * 0.12)
            house(m, V(-6.5, 0, -9), w=6.5, h=5.5, c=0.65, shop=True)
            house(m, V(7.0, 0, -10), w=7.0, h=6.0, c=0.55, shop=False)
            lantern(m, V(-2.8, 0, -4.5), 3.6)
            lantern(m, V(3.2, 0, -4.5), 3.6)
            for i, (x, z, h) in enumerate([(-11, -3, 6), (11, -3, 7), (0, -14, 8)]):
                pine(m, V(x, 0, z), h, i)
        elif world_kind == "alpine":
            ax = np.linspace(-70, 70, 90)
            az = np.linspace(-65, 45, 85)
            terrain(
                m,
                ax,
                az,
                lambda x, z: np.maximum(-z - 2, 0) * (0.22 + 0.06 * np.sin(x * 0.4)),
            )
            tower(m, V(-5.5, 0, -9), 8.5)
            bridge(m, V(4.5, 0.2, -7), 6.0)
            for i, (x, z, h) in enumerate([(-9, -2, 6), (9, -2, 7), (-2, -8, 6), (2, -10, 8)]):
                pine(m, V(x, 0, z), h, i)
                bank(m, V(x, 0.05, z), (1.5, 0.6, 1.2))
        else:
            # Default "clearing" / snowy park
            ax = np.linspace(-70, 70, 90)
            az = np.linspace(-65, 45, 85)
            terrain(
                m,
                ax,
                az,
                lambda x, z: np.maximum(-z - 3, 0) * (0.14 + 0.06 * np.sin(x * 0.45 + z * 0.2)),
            )
            rng = np.random.default_rng(7)
            for i in range(45):
                x, z = rng.uniform(-22, 20), rng.uniform(-20, -6)
                pine(m, V(x, -0.1, z), rng.uniform(4, 12), i)
            for i, (x, z, h) in enumerate(
                [(-6, -1, 6), (-3, -4, 4.5), (1.5, -3.5, 6), (5.5, -1, 7), (8, 1, 6)]
            ):
                pine(m, V(x, 0, z), h, i)
                bank(m, V(x, 0.05, z), (1.5, 0.6, 1.2))

    return world


def build_shot(sc: dict, idx: int, default_light: str) -> Shot:
    t0 = float(sc["startSec"])
    t1 = float(sc["endSec"])
    cam = sc.get("camera", {})
    preset = str(cam.get("preset", "medium")).lower()
    fx, fz = cam.get("focus", [0.0, 0.0])

    if "keys" in cam:
        keys = [tuple(k) for k in cam["keys"]]
    else:
        if preset == "wide":
            p0, p1 = (fx - 0.8, 2.3, fz + 8.0), (fx + 0.6, 2.1, fz + 7.4)
            a0, a1 = (fx, 1.7, fz), (fx, 1.7, fz)
            fov0, fov1 = 48, 46
        elif preset == "closeup":
            p0, p1 = (fx - 0.2, 2.15, fz + 4.0), (fx + 0.15, 2.18, fz + 3.6)
            a0, a1 = (fx, 2.05, fz), (fx, 2.05, fz)
            fov0, fov1 = 42, 40
        elif preset == "push_in":
            p0, p1 = (fx - 0.3, 2.25, fz + 7.2), (fx + 0.1, 2.1, fz + 5.0)
            a0, a1 = (fx, 1.85, fz), (fx, 1.9, fz)
            fov0, fov1 = 47, 43
        elif preset == "low":
            p0, p1 = (fx - 0.3, 1.25, fz + 5.6), (fx + 0.3, 1.35, fz + 5.2)
            a0, a1 = (fx, 1.95, fz), (fx, 2.0, fz)
            fov0, fov1 = 50, 48
        else:
            p0, p1 = (fx - 0.35, 2.15, fz + 6.2), (fx + 0.35, 2.1, fz + 5.8)
            a0, a1 = (fx, 1.85, fz), (fx, 1.85, fz)
            fov0, fov1 = 46, 45

        if "pos" in cam:
            p0 = tuple(cam["pos"])
            p1 = tuple(cam.get("endPos", p0))
        if "target" in cam:
            a0 = tuple(cam["target"])
            a1 = tuple(cam.get("endTarget", a0))
        if "fov" in cam:
            fov0 = float(cam["fov"])
            fov1 = float(cam.get("endFov", fov0))

        keys = [
            (max(-0.5, t0 - 0.2), p0, a0, fov0),
            (t1 + 0.2, p1, a1, fov1),
        ]

    return Shot(
        str(sc.get("id", f"shot_{idx}")),
        t0,
        keys,
        light=str(sc.get("light", sc.get("timeOfDay", default_light))),
        shadow=((0, 0, 0), 18),
        sd=float(cam.get("sd", 0.28)),
    )


def scene_from_storyboard(sb: dict, timings: dict | None) -> Scene:
    fps = int(sb.get("fps") or (timings or {}).get("fps") or 30)
    scenes = sb.get("scenes", [])
    last_end = max((float(s["endSec"]) for s in scenes), default=5.0)
    length = float((timings or {}).get("durationSec") or last_end)

    cast_map = {str(c["id"]): build_char_spec(c) for c in sb.get("cast", [])}
    if not cast_map:
        cast_map["hero"] = char_presets.dew

    default_light = str(sb.get("light", sb.get("timeOfDay", "dawn")))
    if default_light == "afternoon":
        default_light = "noon"
    elif default_light == "sunset":
        default_light = "dusk"

    shots = [build_shot(sc, i, default_light) for i, sc in enumerate(scenes)]
    world_kind = str(sb.get("world", "clearing")).lower()
    snow_on = bool(sb.get("snow", world_kind in ("clearing", "alpine")))

    # Flatten spoken word intervals for talking nod/bob animation
    word_spans = []
    if timings:
        for cap in timings.get("captions", []):
            for w in cap.get("words", []):
                word_spans.append((float(w["startSec"]), float(w["endSec"])))

    def is_speaking(t: float) -> bool:
        for s0, s1 in word_spans:
            if s0 <= t < s1:
                return True
        return False

    def animate(m, t):
        active = next(
            (s for s in scenes if float(s["startSec"]) <= t < float(s["endSec"])),
            scenes[-1],
        )
        t0 = float(active["startSec"])
        t1 = float(active["endSec"])
        speaking_now = is_speaking(t)

        for idx, ch in enumerate(active.get("characters", [])):
            cid = str(ch["id"])
            spec = cast_map.get(cid, next(iter(cast_map.values())))
            x0, z0 = [float(v) for v in ch.get("pos", [0.0, 0.0])]
            x1, z1 = [float(v) for v in ch.get("endPos", [x0, z0])]
            dist = math.hypot(x1 - x0, z1 - z0)

            expr = EXPR_MAP.get(str(ch.get("expression", "smile")).lower(), "smile")
            # Natural blink every ~3.4s
            blink_phase = (t + idx * 1.1) % 3.4
            if 0.0 < blink_phase < 0.13:
                expr = "blink"

            talking = bool(ch.get("talking", False)) and speaking_now
            nod = (0.14 * math.sin(14.0 * t) if talking else 0.03 * math.sin(3.0 * t))
            wave_val = (
                gesture(t, t0 + 0.2, min(t1, t0 + 2.2))
                if str(ch.get("pose", "")).lower() in ("wave", "celebrate", "panic", "point")
                else 0.0
            )

            if dist > 0.2:
                yaw = math.atan2(x1 - x0, z1 - z0)
                dur = max(0.4, t1 - t0)
                cadence = max(1.6, min(3.4, (dist / 0.78) / dur))
                stride = min(0.95, dist / max(1.0, cadence * dur))
                h, H = walk(
                    m,
                    max(0.0, t - t0),
                    spec,
                    V(x0, 0, z0),
                    yaw=yaw,
                    stride=stride,
                    cadence=cadence,
                    running=bool(ch.get("running", False)),
                    wave=wave_val,
                    nod=nod,
                    expression=expr,
                    id=cid,
                )
            else:
                yaw = float(ch.get("facing", 0.0)) if isinstance(ch.get("facing"), (int, float)) else 0.0
                head_turn = turn(t, t0, t0 + 0.8, 0.0, 0.18 if idx % 2 == 0 else -0.18)
                h, H = pose(
                    m,
                    t,
                    spec,
                    V(x0, 0, z0),
                    yaw=yaw,
                    turn=head_turn,
                    nod=nod,
                    bob=0.04 * math.sin(6.0 * t) if talking else 0.0,
                    id=cid,
                    expression=expr,
                )
            if snow_on:
                m.air.breath(h, H, t)

        if snow_on:
            m.air.snow(m.eye, t)

    cues = [(float(c["at"]), str(c["type"])) for c in sb.get("cues", [])]
    return Scene(
        length=length,
        fps=fps,
        shots=shots,
        world=build_world_fn(world_kind),
        animate=animate,
        cast=tuple(cast_map.values()),
        cues=cues,
        music=float(sb.get("music", 0.0)),
    )


def load_custom_scene(scene_py: Path) -> Scene:
    spec = importlib.util.spec_from_file_location("custom_moderngl_scene", str(scene_py))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    sc = mod.scene
    if isinstance(sc, dict):
        return next(iter(sc.values()))
    return sc


def make_khmer_caption_renderer(cache_dir: Path, frame_w: int, frame_h: int):
    """Render properly shaped Khmer captions via macOS CoreText (render_text_macos.swift)."""
    cap_dir = cache_dir / "khmer_caps"
    cap_dir.mkdir(parents=True, exist_ok=True)
    scale = frame_w / 1080.0
    font_size = max(24, int(round(52 * scale)))
    max_text_w = int(round(820 * scale))
    pad_x = int(round(24 * scale))
    pad_y = int(round(12 * scale))

    @lru_cache(256)
    def render_text_rgba(text: str, fill_hex: str) -> np.ndarray | None:
        key = hashlib.md5(f"{text}|{fill_hex}|{font_size}".encode("utf-8")).hexdigest()[:16]
        png_path = cap_dir / f"{key}.png"
        if not png_path.exists():
            subprocess.run(
                [
                    "swift",
                    str(SWIFT_TEXT),
                    str(png_path),
                    str(max_text_w),
                    str(font_size),
                    "0",
                    fill_hex,
                    "#000000",
                    text,
                ],
                check=True,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
        img = cv.imread(str(png_path), cv.IMREAD_UNCHANGED)
        return img

    def overlay(frame: np.ndarray, t: float, timings: dict | None):
        if not timings:
            return
        cap = next(
            (
                c
                for c in timings.get("captions", [])
                if float(c["startSec"]) <= t < float(c["endSec"])
            ),
            None,
        )
        if not cap:
            return
        words = cap.get("words", [])
        active_word = next(
            (w for w in words if float(w["startSec"]) <= t < float(w["endSec"])),
            None,
        )
        line_text = str(cap.get("text", "")).strip()
        if not line_text:
            return

        # Render crisp full Khmer line + active word badge when present
        line_rgba = render_text_rgba(line_text, "#FFFFFF")
        if line_rgba is None:
            return
        th, tw = line_rgba.shape[:2]
        bw = min(frame_w - int(144 * scale), tw + pad_x * 2)
        bh = th + pad_y * 2
        cx = int(frame_w * 0.47)  # respects left 72px / right 150px safe zone
        x0 = max(int(72 * scale), cx - bw // 2)
        y_center = int(frame_h * 0.74)  # y ~ 1420 on 1920 (inside 1320..1480 safe zone)
        y0 = max(int(220 * scale), min(frame_h - bh - int(360 * scale), y_center - bh // 2))

        # Draw soft dark pill (rgba(15, 17, 21, 0.72))
        roi = frame[y0 : y0 + bh, x0 : x0 + bw]
        bg = np.full_like(roi, (21, 17, 15))  # BGR for #0F1115
        cv.addWeighted(bg, 0.72, roi, 0.28, 0, dst=roi)

        # Alpha-blend Khmer text centered inside pill
        tx = x0 + (bw - tw) // 2
        ty = y0 + (bh - th) // 2
        tx2 = min(frame_w, tx + tw)
        ty2 = min(frame_h, ty + th)
        src = line_rgba[: ty2 - ty, : tx2 - tx]
        alpha = src[:, :, 3:4].astype(np.float32) / 255.0
        dst = frame[ty:ty2, tx:tx2].astype(np.float32)
        frame[ty:ty2, tx:tx2] = (src[:, :, :3].astype(np.float32) * alpha + dst * (1.0 - alpha)).astype(
            np.uint8
        )

        # Optional active word karaoke pill right above the main line
        if active_word:
            w_text = str(active_word.get("text", active_word.get("word", ""))).strip()
            if w_text:
                w_rgba = render_text_rgba(w_text, "#FACC15")
                if w_rgba is not None:
                    wh, ww = w_rgba.shape[:2]
                    wx = max(int(72 * scale), cx - ww // 2)
                    wy = max(int(220 * scale), y0 - wh - int(10 * scale))
                    wx2, wy2 = min(frame_w, wx + ww), min(frame_h, wy + wh)
                    wsrc = w_rgba[: wy2 - wy, : wx2 - wx]
                    wa = wsrc[:, :, 3:4].astype(np.float32) / 255.0
                    # Small dark backdrop behind active word for contrast
                    wroi = frame[max(0, wy - 4) : min(frame_h, wy2 + 4), max(0, wx - 12) : min(frame_w, wx2 + 12)]
                    wbg = np.full_like(wroi, (21, 17, 15))
                    cv.addWeighted(wbg, 0.78, wroi, 0.22, 0, dst=wroi)
                    wdst = frame[wy:wy2, wx:wx2].astype(np.float32)
                    frame[wy:wy2, wx:wx2] = (
                        wsrc[:, :, :3].astype(np.float32) * wa + wdst * (1.0 - wa)
                    ).astype(np.uint8)

    return overlay


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Render stylized 3D ModernGL cartoon video with Khmer voiceover & captions."
    )
    parser.add_argument("--storyboard", help="Path to storyboard.json")
    parser.add_argument("--scene", help="Optional custom Python scene.py instead of storyboard.json")
    parser.add_argument("--timings", help="Path to timings.json (Khmer captions + duration)")
    parser.add_argument("--audio", help="Path to voice.wav (or mixed audio)")
    parser.add_argument("--out", required=True, help="Output .mp4 (or .png with --still)")
    parser.add_argument("--still", type=float, default=None, help="Render single frame at time (sec)")
    parser.add_argument("--draft", action="store_true", help="Fast 540x960 render")
    parser.add_argument("--no-captions", action="store_true", help="Disable Khmer captions")
    args = parser.parse_args()

    if not args.storyboard and not args.scene:
        parser.error("Provide either --storyboard or --scene")

    timings = json.loads(Path(args.timings).read_text(encoding="utf-8")) if args.timings else None
    if args.scene:
        scene = load_custom_scene(Path(args.scene).resolve())
    else:
        sb = json.loads(Path(args.storyboard).read_text(encoding="utf-8"))
        scene = scene_from_storyboard(sb, timings)

    w, h = (540, 960) if args.draft else (1080, 1920)
    out_path = Path(args.out).resolve()
    out_path.parent.mkdir(parents=True, exist_ok=True)

    with tempfile.TemporaryDirectory(prefix="moderngl3d_") as tmp:
        tmp_dir = Path(tmp)
        cap_overlay = None if args.no_captions else make_khmer_caption_renderer(tmp_dir, w, h)
        renderer = Renderer(scene, w)

        if args.still is not None:
            t_sec = max(0.0, float(args.still))
            frame_idx = min(max(0, int(round(t_sec * scene.fps))), max(0, int(math.ceil(scene.length * scene.fps)) - 1))
            frame = renderer.draw(frame_idx, still=True)
            if cap_overlay and timings:
                cap_overlay(frame, frame_idx / scene.fps, timings)
            cv.imwrite(str(out_path), frame)
            print(f"Rendered still: {out_path}")
            return

        total_frames = (
            int(timings["totalFrames"])
            if timings and timings.get("totalFrames")
            else max(1, int(math.ceil(scene.length * scene.fps)))
        )
        ffmpeg = shutil.which("ffmpeg")
        if not ffmpeg:
            raise RuntimeError("ffmpeg not found on PATH.")

        raw_mp4 = tmp_dir / "video_silent.mp4" if args.audio else out_path
        cmd = [
            ffmpeg,
            "-y",
            "-loglevel",
            "error",
            "-f",
            "rawvideo",
            "-pixel_format",
            "bgr24",
            "-s",
            f"{w}x{h}",
            "-r",
            str(scene.fps),
            "-i",
            "-",
            "-c:v",
            "libx264",
            "-preset",
            "fast",
            "-crf",
            "16",
            "-pix_fmt",
            "yuv420p",
            "-movflags",
            "+faststart",
            str(raw_mp4),
        ]
        proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
        try:
            for f_idx in range(total_frames):
                frame = renderer.draw(f_idx)
                if cap_overlay and timings:
                    cap_overlay(frame, f_idx / scene.fps, timings)
                proc.stdin.write(frame.tobytes())
        finally:
            proc.stdin.close()
            if proc.wait() != 0:
                sys.exit(proc.returncode)

        if args.audio:
            target_dur = f"{total_frames / scene.fps:.6f}"
            mux_cmd = [
                ffmpeg,
                "-y",
                "-loglevel",
                "error",
                "-i",
                str(raw_mp4),
                "-i",
                str(Path(args.audio).resolve()),
                "-map",
                "0:v:0",
                "-map",
                "1:a:0",
                "-c:v",
                "copy",
                "-af",
                f"apad=whole_dur={target_dur}",
                "-c:a",
                "aac",
                "-ar",
                "48000",
                "-b:a",
                "192k",
                str(out_path),
            ]
            subprocess.run(mux_cmd, check=True)
        print(f"Rendered video: {out_path} ({total_frames} frames)")


if __name__ == "__main__":
    main()

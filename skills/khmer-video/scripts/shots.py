"""Stream one RGBA frame per camera-shot frame to the Cocoa compositor."""
import json
import math
from pathlib import Path
import subprocess
import sys


def commands(timeline, camera):
    for i, scene in enumerate(timeline["scenes"], 1):
        if "shot" not in scene:
            continue
        shot = scene["shot"]
        if not isinstance(shot, dict) or not isinstance(shot.get("file"), str):
            raise ValueError(f"Scene {i} needs a shot file")
        path = Path(shot["file"]).resolve()
        if not path.is_relative_to(Path("assets").resolve()) or not path.is_file():
            raise ValueError(f"Scene {i} needs a local file under assets/")
        count = math.ceil(scene["endSec"] * 30) - math.ceil(scene["startSec"] * 30)
        if path.suffix.lower() == ".scn":
            view = shot.get("camera")
            if not isinstance(view, str) or not view.strip() or shot.keys() - {"file", "camera"}:
                raise ValueError(f"Scene {i} needs a named story camera")
            yield [camera, str(path), view, str(count), str(math.ceil(scene["startSec"] * 30))]
            continue
        if path.suffix.lower() == ".usdz":
            move = shot.get("camera", "orbit")
            if move not in ("orbit", "push", "locked") or shot.keys() - {"file", "camera"}:
                raise ValueError(f"Scene {i} needs orbit, push or locked for a USDZ model")
            yield [camera, str(path), move, str(count)]
            continue
        start = shot.get("inSec", 0)
        fit = shot.get("fit", "cover")
        if (path.suffix.lower() not in (".mp4", ".mov", ".m4v", ".webm")
                or not isinstance(start, (float, int)) or not math.isfinite(start) or start < 0
                or fit not in ("cover", "contain") or shot.keys() - {"file", "inSec", "fit"}):
            raise ValueError(f"Scene {i} needs a supported clip, nonnegative inSec and cover or contain")
        scale = ("increase,crop=1080:1920" if fit == "cover" else
                 "decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2:color=0x10141b")
        demuxer = "matroska" if path.suffix.lower() == ".webm" else "mov"
        yield ["ffmpeg", "-nostdin", "-v", "error", "-xerror", "-protocol_whitelist", "file",
               "-ss", str(start), "-f", demuxer, "-i", str(path), "-an", "-map", "0:v:0",
               "-vf", "fps=30,scale=1080:1920:force_original_aspect_ratio=" + scale + ",setsar=1",
               "-frames:v", str(count), "-pix_fmt", "rgba", "-f", "rawvideo", "pipe:1"]


if __name__ == "__main__":
    timeline = json.loads(Path("timings.json").read_text(encoding="utf-8"))
    camera = sys.argv[1]
    for command in commands(timeline, camera):
        if command[0] == camera and not Path(camera).exists():
            subprocess.run(["clang", "-O2", "-fobjc-arc", "-framework", "Cocoa", "-framework",
                            "SceneKit", "-framework", "Metal", Path(__file__).with_name("camera.m"),
                            "-o", camera], check=True)
        subprocess.run(command, check=True)

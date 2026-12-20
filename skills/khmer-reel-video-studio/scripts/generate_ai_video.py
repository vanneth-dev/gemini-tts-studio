#!/usr/bin/env python3
"""
generate_ai_video.py — Automated clip-by-clip AI video generator for khmer-reel-video-studio.

Parses `assets/veo_prompts.md` (or a JSON manifest) and automatically generates all
missing `assets/raw/01.mp4 .. NN.mp4` clips using either:
  1. Local Zero-API-Key Engines (auto-detected if running):
     - ComfyUI (`COMFYUI_URL`, default localhost port 8188, with `--comfy-workflow`)
     - Local HTTP Video Server (`LOCAL_VIDEO_URL`, e.g., Phosphene / WanGP / MLX server)
     Run `setup_local_video.py` to auto-detect your macOS or Linux PC specs (RAM, GPU/VRAM)
     and install the best zero-API-key engine for your machine.
  2. Vertex AI (`veo-3.1-fast-generate-001` or `veo-3.1-generate-001`) using
     `GOOGLE_CLOUD_PROJECT` + `gcloud auth application-default print-access-token`.
  3. Gemini API (`gemini-omni-1.2-flash` via Interactions API) using `GEMINI_API_KEY`
     (with automatic fallback to `GEMINI_API_KEY_2` on rate limits).

Features:
  - Zero third-party Python dependencies (pure stdlib).
  - Resumable: skips existing clips (>10 KB) unless `--force` is passed.
  - Continuity chaining: extracts the last frame of clip N to `assets/anchors/NN_end.png`
    and passes it as a reference image into clip N+1 (disable with `--no-chain`).
  - Safe `.env` loading: reads keys from the repo `.env` without ever printing them.
"""

from __future__ import annotations

import argparse
import base64
import json
import os
import random
import re
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from pathlib import Path
from typing import Any

DEFAULT_GEMINI_MODEL = "gemini-omni-1.2-flash"
DEFAULT_VERTEX_MODEL = "veo-3.1-fast-generate-001"
DEFAULT_COMFY_HOST = "127.0.0.1"
DEFAULT_COMFY_PORT = "8188"
DEFAULT_ASPECT_RATIO = "9:16"
DEFAULT_RESOLUTION = "720p"  # 360p (~$0.023/s), 720p (~$0.07/s), 1080p (~$0.104/s)


def default_comfy_url() -> str:
    env_url = os.environ.get("COMFYUI_URL", "").strip().rstrip("/")
    if env_url:
        return env_url
    host = os.environ.get("COMFYUI_HOST", DEFAULT_COMFY_HOST).strip()
    port = os.environ.get("COMFYUI_PORT", DEFAULT_COMFY_PORT).strip()
    return f"http://{host}:{port}"


def load_dotenv_files() -> None:
    """Load key=value pairs from nearest .env files without overriding existing env vars."""
    candidates: list[Path] = []
    for start in [Path.cwd().resolve(), Path(__file__).resolve().parent]:
        cur = start
        for _ in range(6):
            env_file = cur / ".env"
            if env_file.is_file() and env_file not in candidates:
                candidates.append(env_file)
            if cur.parent == cur:
                break
            cur = cur.parent

    for env_file in candidates:
        try:
            for raw in env_file.read_text(encoding="utf-8").splitlines():
                line = raw.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                k, v = line.split("=", 1)
                k = k.strip()
                v = v.strip().strip('"').strip("'")
                if k and v and k not in os.environ:
                    os.environ[k] = v
        except OSError:
            continue


def parse_prompts_markdown(md_path: Path) -> list[dict[str, Any]]:
    """Parse `assets/veo_prompts.md` into ordered shot definitions."""
    text = md_path.read_text(encoding="utf-8")
    sections = re.split(r"(?m)^###\s+", text)
    shots: list[dict[str, Any]] = []

    for sec in sections[1:]:
        header_line = sec.splitlines()[0].strip()
        file_match = re.search(r"`([^`]+\.mp4)`", header_line)
        if not file_match:
            continue
        out_path = file_match.group(1).strip()

        code_match = re.search(r"```(?:text|prompt)?\s*\n(.*?)\n```", sec, re.DOTALL)
        if not code_match:
            continue
        prompt = " ".join(line.strip() for line in code_match.group(1).strip().splitlines() if line.strip())

        dur_match = re.search(r"Duration:\s*`?(\d+)\s*s`?", header_line, re.IGNORECASE)
        if not dur_match:
            dur_match = re.search(r"\b(\d+)\s*seconds?\b", prompt, re.IGNORECASE)
        duration = int(dur_match.group(1)) if dur_match else 6

        shot_num_match = re.search(r"(\d+)", Path(out_path).stem)
        shot_id = shot_num_match.group(1).zfill(2) if shot_num_match else f"{len(shots) + 1:02d}"

        shots.append(
            {
                "id": shot_id,
                "output": out_path,
                "duration": duration,
                "prompt": prompt,
                "header": header_line,
            }
        )

    return shots


def parse_manifest_json(manifest_path: Path) -> list[dict[str, Any]]:
    """Parse a JSON shot manifest: [{"id": "01", "output": "assets/raw/01.mp4", "duration": 6, "prompt": "..."}]."""
    raw = json.loads(manifest_path.read_text(encoding="utf-8"))
    items = raw.get("shots", raw) if isinstance(raw, dict) else raw
    shots: list[dict[str, Any]] = []
    for idx, item in enumerate(items, 1):
        sid = str(item.get("id", f"{idx:02d}")).zfill(2)
        shots.append(
            {
                "id": sid,
                "output": item.get("output", f"assets/raw/{sid}.mp4"),
                "duration": int(item.get("duration", 6)),
                "prompt": str(item["prompt"]).strip(),
                "header": f"Shot {sid}",
            }
        )
    return shots


def probe_url(url: str, timeout: float = 1.5) -> bool:
    try:
        req = urllib.request.Request(url, method="GET")
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return 200 <= resp.status < 500
    except Exception:
        return False


def find_phosphene_cli() -> Path | None:
    """Locate Phosphene's bundled agents/phosphene_cli.py if installed."""
    candidates = [
        Path.home() / ".local/share/phosphene/agents/phosphene_cli.py",
        Path("/Applications/Phosphene.app/Contents/Resources/agents/phosphene_cli.py"),
    ]
    for c in candidates:
        if c.is_file():
            return c
    return None


def detect_phosphene_running() -> tuple[str, str]:
    """Check if a Phosphene Mac app or Pinokio studio is running (via discovery files or port scan)."""
    cli = find_phosphene_cli()
    if not cli:
        return "none", ""

    # 0. Explicit PHOSPHENE_URL env var
    env_ph = os.environ.get("PHOSPHENE_URL", "").strip().rstrip("/")
    if env_ph and probe_url(env_ph, timeout=2.0):
        return "phosphene", f"{cli}|{env_ph}"

    # 1. Check discovery JSON files if readable
    disc_dirs = [Path.home() / ".phosphene/servers"]
    user_name = os.environ.get("USER", "").strip()
    if user_name:
        real_home_disc = Path(f"/Users/{user_name}/.phosphene/servers")
        if real_home_disc not in disc_dirs:
            disc_dirs.append(real_home_disc)
    for d in disc_dirs:
        try:
            if not d.is_dir():
                continue
            entries = list(d.glob("*.json"))
        except OSError:
            continue
        for jf in entries:
            try:
                rec = json.loads(jf.read_text(encoding="utf-8"))
                url = str(rec.get("url", "")).rstrip("/")
                if url and probe_url(url, timeout=1.0):
                    return "phosphene", f"{cli}|{url}"
            except Exception:
                continue

    # 2. Fallback port scan for Phosphene Mac app (8930-8999) and Pinokio/dev (8198, 8199)
    host = "127.0.0.1"
    for port in [8198, 8199] + list(range(8930, 9000)):
        url = f"http://{host}:{port}"
        try:
            req = urllib.request.Request(url, method="GET")
            with urllib.request.urlopen(req, timeout=0.6) as resp:
                head = resp.read(256).decode("utf-8", errors="replace").lower()
                if "phosphene" in head:
                    return "phosphene", f"{cli}|{url}"
        except Exception:
            continue
    return "none", ""


def detect_local_server() -> tuple[str, str]:
    """Return (provider, base_url_or_cli) if a local zero-API-key video server is running."""
    ph_prov, ph_cli = detect_phosphene_running()
    if ph_prov != "none":
        return ph_prov, ph_cli

    local_url = os.environ.get("LOCAL_VIDEO_URL", "").strip().rstrip("/")
    if local_url and (probe_url(local_url) or probe_url(f"{local_url}/health")):
        return "local_http", local_url

    comfy_url = default_comfy_url()
    if probe_url(f"{comfy_url}/system_stats"):
        return "comfyui", comfy_url

    return "none", ""


def get_vertex_access_token() -> str | None:
    """Return a Google Cloud OAuth access token if configured."""
    token = os.environ.get("VERTEX_ACCESS_TOKEN", "").strip()
    if token:
        return token
    if not shutil.which("gcloud"):
        return None
    try:
        out = subprocess.check_output(
            ["gcloud", "auth", "application-default", "print-access-token"],
            stderr=subprocess.DEVNULL,
            text=True,
            timeout=15,
        ).strip()
        return out or None
    except Exception:
        return None


def get_gemini_api_keys() -> list[str]:
    """Return configured Gemini API keys in priority order."""
    keys: list[str] = []
    for name in ("GEMINI_API_KEY", "GEMINI_API_KEY_2", "GOOGLE_API_KEY"):
        val = os.environ.get(name, "").strip()
        if val and val not in keys:
            keys.append(val)
    return keys


def detect_provider(requested: str) -> tuple[str, str]:
    """Choose between local (comfyui/local_http), vertex, and gemini."""
    if requested == "local":
        return detect_local_server()
    if requested == "comfyui":
        return "comfyui", default_comfy_url()
    if requested in ("gemini", "vertex"):
        return requested, ""

    # Auto priority: 1) running local zero-API-key server -> 2) Vertex AI -> 3) Gemini API
    local_prov, local_url = detect_local_server()
    if local_prov != "none":
        return local_prov, local_url

    project = os.environ.get("GOOGLE_CLOUD_PROJECT", "").strip()
    if project and get_vertex_access_token():
        return "vertex", ""
    if get_gemini_api_keys():
        return "gemini", ""
    return "none", ""


def http_json(
    url: str,
    payload: dict[str, Any] | None = None,
    headers: dict[str, str] | None = None,
    method: str | None = None,
    timeout: int = 300,
) -> dict[str, Any]:
    req_headers = {"Content-Type": "application/json; charset=utf-8"}
    if headers:
        req_headers.update(headers)
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    req_method = method or ("POST" if data is not None else "GET")
    req = urllib.request.Request(url, data=data, headers=req_headers, method=req_method)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        body = resp.read().decode("utf-8")
        return json.loads(body) if body.strip() else {}


def http_download(url: str, dest: Path, headers: dict[str, str] | None = None, timeout: int = 300) -> None:
    req = urllib.request.Request(url, headers=headers or {}, method="GET")
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        dest.parent.mkdir(parents=True, exist_ok=True)
        with open(dest, "wb") as f:
            shutil.copyfileobj(resp, f)


def extract_last_frame(video_path: Path, anchor_path: Path) -> bool:
    """Extract the last visible frame of a generated clip for next-shot continuity."""
    if not shutil.which("ffmpeg") or not video_path.is_file():
        return False
    anchor_path.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        "ffmpeg",
        "-nostdin",
        "-v",
        "error",
        "-y",
        "-sseof",
        "-0.12",
        "-i",
        str(video_path),
        "-frames:v",
        "1",
        str(anchor_path),
    ]
    res = subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return res.returncode == 0 and anchor_path.is_file() and anchor_path.stat().st_size > 1024


def comfyui_upload_image(comfy_url: str, image_path: Path) -> str:
    """Upload an anchor PNG to ComfyUI `/upload/image` using multipart/form-data."""
    boundary = f"----KhmerReelBoundary{uuid.uuid4().hex}"
    img_bytes = image_path.read_bytes()
    parts = [
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="image"; filename="{image_path.name}"\r\n'
        f"Content-Type: image/png\r\n\r\n".encode("utf-8"),
        img_bytes,
        f"\r\n--{boundary}\r\n"
        f'Content-Disposition: form-data; name="overwrite"\r\n\r\ntrue\r\n'
        f"--{boundary}--\r\n".encode("utf-8"),
    ]
    body = b"".join(parts)
    req = urllib.request.Request(
        f"{comfy_url}/upload/image",
        data=body,
        headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=60) as resp:
        data = json.loads(resp.read().decode("utf-8"))
        return str(data.get("name", image_path.name))


def generate_clip_comfyui(
    prompt: str,
    duration: int,
    output_path: Path,
    comfy_url: str,
    workflow_path: Path | None,
    anchor_image: Path | None,
) -> None:
    """Submit a ComfyUI API workflow (Wan 2.2 / LTX-2.5) and download the generated MP4."""
    if not workflow_path or not workflow_path.is_file():
        raise RuntimeError(
            "ComfyUI is running, but `--comfy-workflow <workflow_api.json>` is required.\n"
            "Export your ComfyUI Wan 2.2 or LTX-2.5 workflow via 'Save (API Format)' and use placeholders:\n"
            "  {{PROMPT}}, {{FRAMES}}, {{SEED}}, and optionally {{ANCHOR_IMAGE}}."
        )

    uploaded_name = ""
    if anchor_image and anchor_image.is_file():
        uploaded_name = comfyui_upload_image(comfy_url, anchor_image)

    raw_frames = max(25, int(duration) * 24)
    snapped_frames = ((raw_frames - 1) // 8) * 8 + 1
    seed = random.randint(1, 2_147_483_647)

    wf_text = workflow_path.read_text(encoding="utf-8")
    wf_text = wf_text.replace("{{PROMPT}}", json.dumps(prompt)[1:-1])
    wf_text = wf_text.replace("{{FRAMES}}", str(snapped_frames))
    wf_text = wf_text.replace("{{SEED}}", str(seed))
    wf_text = wf_text.replace("{{ANCHOR_IMAGE}}", uploaded_name)
    wf_json = json.loads(wf_text)

    res = http_json(f"{comfy_url}/prompt", payload={"prompt": wf_json}, timeout=60)
    prompt_id = res.get("prompt_id")
    if not prompt_id:
        raise RuntimeError(f"ComfyUI did not return prompt_id: {res}")

    for _ in range(360):
        time.sleep(5)
        hist = http_json(f"{comfy_url}/history/{prompt_id}", timeout=60)
        entry = hist.get(prompt_id)
        if not entry:
            continue
        outputs = entry.get("outputs", {})
        for node_out in outputs.values():
            for bucket in ("videos", "gifs", "images"):
                items = node_out.get(bucket, [])
                for item in items:
                    fname = item.get("filename", "")
                    if fname.endswith((".mp4", ".webm", ".mov")):
                        q = urllib.parse.urlencode(
                            {
                                "filename": fname,
                                "subfolder": item.get("subfolder", ""),
                                "type": item.get("type", "output"),
                            }
                        )
                        http_download(f"{comfy_url}/view?{q}", output_path, timeout=300)
                        return
        raise RuntimeError(f"ComfyUI finished prompt {prompt_id} without a video file output.")

    raise RuntimeError("ComfyUI generation timed out after 30 minutes.")


def generate_clip_phosphene(
    prompt: str,
    duration: int,
    output_path: Path,
    cli_spec: str,
    resolution: str,
    anchor_image: Path | None,
) -> None:
    """Generate a clip locally with zero API key via Phosphene's official agents/phosphene_cli.py."""
    if "|" in cli_spec:
        cli_path, ph_url = cli_spec.split("|", 1)
    else:
        cli_path, ph_url = cli_spec, ""

    # Re-detect active Phosphene port if the app restarted or rebound to a new port
    if not ph_url or not probe_url(ph_url, timeout=1.5):
        prov, fresh_spec = detect_phosphene_running()
        if prov == "phosphene" and "|" in fresh_spec:
            cli_path, ph_url = fresh_spec.split("|", 1)

    env = os.environ.copy()
    if ph_url:
        env["PHOSPHENE_URL"] = ph_url

    # Verify video engine is downloaded before queuing
    status_out = subprocess.check_output(
        [sys.executable, cli_path, "status", "--json"],
        env=env,
        text=True,
        timeout=15,
    )
    status = json.loads(status_out)
    engines = status.get("engines", {})
    if engines.get("ltx", {}).get("available"):
        engine = "ltx"
        quality = {"360p": "quick", "720p": "balanced", "1080p": "high_720p", "4k": "high_720p"}.get(
            resolution, "balanced"
        )
    elif engines.get("h3", {}).get("available"):
        engine = "h3"
        quality = {"360p": "ultra_draft", "720p": "draft", "1080p": "standard", "4k": "high"}.get(
            resolution, "draft"
        )
    else:
        raise RuntimeError(
            "Phosphene is running, but no video model (LTX-2.5 or MiniMax H3) is downloaded yet "
            "(engines.ltx.available=false). Finish downloading the video model inside the Phosphene Mac app first."
        )

    cmd = [
        sys.executable,
        cli_path,
        "video",
        prompt,
        "--engine",
        engine,
        "--quality",
        quality,
        "--seconds",
        str(max(3, min(15, int(duration)))),
        "--wait",
        "--json",
    ]
    if anchor_image and anchor_image.is_file():
        cmd.extend(["--image", str(anchor_image)])

    res_out = subprocess.check_output(cmd, env=env, text=True)
    res_json = json.loads(res_out)
    files = [f for f in res_json.get("files", []) if str(f).endswith(".mp4")]
    if not files:
        raise RuntimeError(f"Phosphene finished without producing an MP4: {res_json}")

    src_path = files[0]
    output_path.parent.mkdir(parents=True, exist_ok=True)
    try:
        if Path(src_path).is_file():
            shutil.copy2(src_path, output_path)
            return
    except OSError:
        pass

    if not ph_url:
        raise RuntimeError(f"Cannot read {src_path} locally and no PHOSPHENE_URL available for HTTP download.")
    dl_url = f"{ph_url}/file?path={urllib.parse.quote(src_path)}"
    http_download(dl_url, output_path, timeout=300)


def generate_clip_local_http(
    prompt: str,
    duration: int,
    output_path: Path,
    local_url: str,
    aspect_ratio: str,
    resolution: str,
    anchor_image: Path | None,
) -> None:
    """Call a local zero-API-key HTTP video server (Phosphene / WanGP / custom MLX server)."""
    payload: dict[str, Any] = {
        "prompt": prompt,
        "duration": int(duration),
        "aspect_ratio": aspect_ratio,
        "resolution": resolution,
    }
    if anchor_image and anchor_image.is_file():
        payload["image_base64"] = base64.b64encode(anchor_image.read_bytes()).decode("ascii")

    endpoint = local_url if local_url.endswith("/generate") else f"{local_url}/api/generate"
    req = urllib.request.Request(
        endpoint,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json; charset=utf-8"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=1800) as resp:
        ctype = resp.headers.get("Content-Type", "")
        raw = resp.read()
        if "video/" in ctype or raw[:4] == b"\x00\x00\x00\x18" or b"ftyp" in raw[:32]:
            output_path.parent.mkdir(parents=True, exist_ok=True)
            output_path.write_bytes(raw)
            return
        data = json.loads(raw.decode("utf-8"))
        if data.get("video_base64"):
            output_path.parent.mkdir(parents=True, exist_ok=True)
            output_path.write_bytes(base64.b64decode(data["video_base64"]))
            return
        if data.get("video_path") and Path(data["video_path"]).is_file():
            output_path.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(data["video_path"], output_path)
            return
        if data.get("video_url"):
            http_download(data["video_url"], output_path, timeout=300)
            return
        raise RuntimeError(f"Local video server returned unexpected response: {list(data.keys())}")


def extract_video_from_interaction(resp: dict[str, Any]) -> tuple[bytes | None, str | None]:
    """Extract inline base64 MP4 bytes or file URI from a Gemini Interactions API response."""
    ov = resp.get("output_video")
    if isinstance(ov, dict):
        if ov.get("data"):
            return base64.b64decode(ov["data"]), None
        if ov.get("uri"):
            return None, ov["uri"]

    containers: list[Any] = []
    for key in ("steps", "outputs"):
        val = resp.get(key)
        if isinstance(val, list):
            containers.extend(val)

    for item in containers:
        if not isinstance(item, dict):
            continue
        if item.get("type") == "video":
            if item.get("data"):
                return base64.b64decode(item["data"]), None
            if item.get("uri"):
                return None, item["uri"]
        content = item.get("content")
        if isinstance(content, list):
            for c in content:
                if not isinstance(c, dict):
                    continue
                if c.get("type") == "video" or str(c.get("mime_type", "")).startswith("video/"):
                    if c.get("data"):
                        return base64.b64decode(c["data"]), None
                    if c.get("uri"):
                        return None, c["uri"]
    return None, None


def generate_clip_gemini(
    prompt: str,
    duration: int,
    output_path: Path,
    model: str,
    aspect_ratio: str,
    resolution: str,
    anchor_image: Path | None,
    api_keys: list[str],
) -> None:
    """Generate a single video clip via Gemini API Interactions (`gemini-omni-1.2-flash`)."""
    clamped_dur = max(3, min(15, int(duration)))

    def build_payload(use_anchor: bool) -> dict[str, Any]:
        single_shot_prompt = (
            f"{prompt} Single continuous uninterrupted shot matching this exact scene, no random cutaways."
        )
        if use_anchor and anchor_image and anchor_image.is_file():
            img_b64 = base64.b64encode(anchor_image.read_bytes()).decode("ascii")
            inp: Any = [
                {
                    "type": "text",
                    "text": (
                        "Continue directly from the provided reference frame keeping the exact same character "
                        "appearance, outfit, room lighting, and art style. " + single_shot_prompt
                    ),
                },
                {"type": "image", "data": img_b64, "mime_type": "image/png"},
            ]
        else:
            inp = single_shot_prompt

        return {
            "model": model,
            "store": False,
            "input": inp,
            "response_format": {
                "type": "video",
                "aspect_ratio": aspect_ratio,
                "resolution": resolution,
                "duration": f"{clamped_dur}s",
            },
        }

    last_err: Exception | None = None
    anchor_attempts = [True, False] if (anchor_image and anchor_image.is_file()) else [False]

    for use_anchor in anchor_attempts:
        payload = build_payload(use_anchor)
        for key_idx, api_key in enumerate(api_keys, 1):
            url = f"https://generativelanguage.googleapis.com/v1beta/interactions?key={urllib.parse.quote(api_key)}"
            for retry in range(3):
                try:
                    resp = http_json(url, payload=payload, timeout=360)
                    video_bytes, video_uri = extract_video_from_interaction(resp)
                    if video_bytes:
                        output_path.parent.mkdir(parents=True, exist_ok=True)
                        output_path.write_bytes(video_bytes)
                        return
                    if video_uri:
                        file_id = video_uri.rstrip("/").split("/")[-1]
                        file_meta_url = (
                            f"https://generativelanguage.googleapis.com/v1beta/files/{file_id}"
                            f"?key={urllib.parse.quote(api_key)}"
                        )
                        for _ in range(60):
                            meta = http_json(file_meta_url, timeout=60)
                            state = str(meta.get("state", "ACTIVE")).upper()
                            if state == "ACTIVE":
                                break
                            if state == "FAILED":
                                raise RuntimeError(f"Remote video file failed: {meta}")
                            time.sleep(5)
                        dl_url = video_uri
                        if "key=" not in dl_url:
                            sep = "&" if "?" in dl_url else "?"
                            dl_url = f"{dl_url}{sep}alt=media&key={urllib.parse.quote(api_key)}"
                        http_download(dl_url, output_path, timeout=300)
                        return
                    raise RuntimeError(
                        f"Interactions API returned no video payload (status={resp.get('status')}). "
                        f"Keys: {list(resp.keys())}"
                    )
                except urllib.error.HTTPError as e:
                    err_body = ""
                    try:
                        err_body = e.read().decode("utf-8", errors="replace")[:500]
                    except Exception:
                        pass
                    last_err = RuntimeError(f"HTTP {e.code} (key #{key_idx}): {err_body}")
                    if e.code in (429, 503):
                        wait = 5 * (retry + 1)
                        print(f"    [rate-limit/busy HTTP {e.code}] waiting {wait}s...", file=sys.stderr)
                        time.sleep(wait)
                        continue
                    if e.code == 400 and use_anchor:
                        print("    [info] Anchor image rejected (HTTP 400); retrying shot as text-to-video...", file=sys.stderr)
                        break
                    break
                except Exception as e:
                    last_err = e
                    time.sleep(3)
            if isinstance(last_err, RuntimeError) and "HTTP 400" in str(last_err) and use_anchor:
                break

    raise RuntimeError(f"Gemini API video generation failed: {last_err}")


def generate_clip_vertex(
    prompt: str,
    duration: int,
    output_path: Path,
    model: str,
    aspect_ratio: str,
    anchor_image: Path | None,
    project_id: str,
    location: str,
    access_token: str,
) -> None:
    """Generate a single video clip via Vertex AI Veo 3.1 GA (`predictLongRunning`)."""
    allowed = [4, 6, 8]
    veo_dur = min(allowed, key=lambda x: abs(x - int(duration)))

    instance: dict[str, Any] = {"prompt": prompt}
    if anchor_image and anchor_image.is_file():
        instance["image"] = {
            "bytesBase64Encoded": base64.b64encode(anchor_image.read_bytes()).decode("ascii"),
            "mimeType": "image/png",
        }

    payload = {
        "instances": [instance],
        "parameters": {
            "aspectRatio": aspect_ratio,
            "durationSeconds": veo_dur,
            "generateAudio": False,
            "sampleCount": 1,
        },
    }

    base = f"https://{location}-aiplatform.googleapis.com/v1/projects/{project_id}/locations/{location}/publishers/google/models/{model}"
    headers = {"Authorization": f"Bearer {access_token}"}

    op = http_json(f"{base}:predictLongRunning", payload=payload, headers=headers, timeout=120)
    op_name = op.get("name")
    if not op_name:
        raise RuntimeError(f"Vertex AI did not return an operation name: {op}")

    for _ in range(120):
        time.sleep(8)
        status = http_json(
            f"{base}:fetchPredictOperation",
            payload={"operationName": op_name},
            headers=headers,
            timeout=120,
        )
        if not status.get("done"):
            continue
        if "error" in status:
            raise RuntimeError(f"Vertex AI operation error: {status['error']}")
        videos = status.get("response", {}).get("videos", [])
        if not videos:
            raise RuntimeError(f"Vertex AI returned no videos: {status}")
        b64 = videos[0].get("bytesBase64Encoded")
        if b64:
            output_path.parent.mkdir(parents=True, exist_ok=True)
            output_path.write_bytes(base64.b64decode(b64))
            return
        raise RuntimeError(f"Vertex AI video returned GCS URI without inline bytes: {videos[0]}")

    raise RuntimeError("Vertex AI video generation timed out after 16 minutes.")


def print_local_setup_hint() -> None:
    setup_script = Path(__file__).resolve().parent / "setup_local_video.py"
    if setup_script.is_file():
        print("\n--- Checking your PC specs for zero-API-key local AI video ---", file=sys.stderr)
        subprocess.run([sys.executable, str(setup_script)], stdout=sys.stderr, stderr=sys.stderr)


def main() -> int:
    load_dotenv_files()

    parser = argparse.ArgumentParser(description="Auto-generate AI 3D/cinematic video clips from veo_prompts.md.")
    parser.add_argument("--prompts", default="assets/veo_prompts.md", help="Path to veo_prompts.md")
    parser.add_argument("--manifest", help="Optional JSON manifest instead of markdown prompts")
    parser.add_argument("--provider", choices=["auto", "local", "comfyui", "gemini", "vertex"], default="auto")
    parser.add_argument("--model", help="Override model ID (default: gemini-omni-1.2-flash or veo-3.1-fast-generate-001)")
    parser.add_argument("--comfy-workflow", help="Path to ComfyUI API workflow JSON (for --provider comfyui/local)")
    parser.add_argument("--aspect-ratio", default=DEFAULT_ASPECT_RATIO, choices=["9:16", "16:9"])
    parser.add_argument("--resolution", default=DEFAULT_RESOLUTION, choices=["360p", "720p", "1080p", "4k"])
    parser.add_argument("--no-chain", action="store_true", help="Disable last-frame reference chaining between shots")
    parser.add_argument("--single-shot", action="store_true", help="Generate one full completed video in a single pass instead of clip by clip")
    parser.add_argument("--max-clip-sec", type=int, help="Override max single-generation duration (seconds) supported by the active model/tool")
    parser.add_argument("--force", action="store_true", help="Regenerate clips even if output MP4 already exists")
    parser.add_argument("--delay", type=float, default=2.0, help="Seconds to pause between API calls")
    parser.add_argument("--only", help="Comma-separated shot IDs to generate (e.g. 01,04,08)")
    parser.add_argument("--dry-run", action="store_true", help="Parse prompts and show plan without calling any API")
    args = parser.parse_args()

    if args.manifest:
        shots = parse_manifest_json(Path(args.manifest))
    else:
        md_path = Path(args.prompts)
        if not md_path.is_file():
            print(f"Error: prompts file not found: {md_path}", file=sys.stderr)
            return 1
        shots = parse_prompts_markdown(md_path)

    if not shots:
        print("Error: no shots parsed from prompts file.", file=sys.stderr)
        return 1

    only_set = {s.strip().zfill(2) for s in args.only.split(",") if s.strip()} if args.only else None

    provider, local_url = detect_provider(args.provider)
    if provider in ("comfyui", "local_http"):
        model = args.model or f"{provider} ({local_url})"
    elif provider == "vertex":
        model = args.model or DEFAULT_VERTEX_MODEL
    else:
        model = args.model or DEFAULT_GEMINI_MODEL

    # Single-shot-first rule: if the active AI model/tool can generate the full duration in one pass,
    # produce ONE complete video (assets/raw/full.mp4) instead of splitting clip by clip.
    default_max_sec = {"gemini": 15, "vertex": 8, "comfyui": 15, "local_http": 60}.get(provider, 8)
    max_single_sec = args.max_clip_sec or default_max_sec
    total_planned_sec = sum(int(s["duration"]) for s in shots)
    if not only_set and len(shots) > 1 and (args.single_shot or total_planned_sec <= max_single_sec):
        combined_prompt = " ".join(f"Beat {s['id']}: {s['prompt']}" for s in shots)
        shots = [
            {
                "id": "full",
                "output": "assets/raw/full.mp4",
                "duration": total_planned_sec,
                "prompt": combined_prompt,
                "header": f"Full Single-Shot Video ({total_planned_sec}s)",
            }
        ]
        print(f"[ai-video] Single-shot mode active ({total_planned_sec}s <= {max_single_sec}s limit) -> generating 1 complete video (assets/raw/full.mp4)")

    print(f"[ai-video] Parsed {len(shots)} shots | provider={provider} | model={model} | ratio={args.aspect_ratio} | res={args.resolution} | chain={not args.no_chain}")

    if args.dry_run:
        total_sec = 0
        missing = 0
        for s in shots:
            if only_set and s["id"] not in only_set:
                continue
            out = Path(s["output"])
            exists = out.is_file() and out.stat().st_size > 10_000
            status = "SKIP (exists)" if (exists and not args.force) else "GENERATE"
            if status == "GENERATE":
                missing += 1
                total_sec += s["duration"]
            print(f"  Shot {s['id']} -> {s['output']} ({s['duration']}s) [{status}]")
        if provider in ("comfyui", "local_http"):
            print(f"[dry-run] Missing clips: {missing} ({total_sec}s total | $0.00 local offline via {provider})")
        else:
            rate = {"360p": 0.023, "720p": 0.07, "1080p": 0.104, "4k": 0.209}.get(args.resolution, 0.07)
            print(f"[dry-run] Missing clips: {missing} ({total_sec}s total | est. ~${total_sec * rate:.2f} on Gemini Omni 1.2 Flash @ {args.resolution})")
        return 0

    if provider == "none":
        print("Error: No running local AI video server and no cloud API credentials found.", file=sys.stderr)
        print_local_setup_hint()
        return 1

    api_keys = get_gemini_api_keys() if provider == "gemini" else []
    project_id = os.environ.get("GOOGLE_CLOUD_PROJECT", "").strip()
    location = os.environ.get("GOOGLE_CLOUD_LOCATION", "us-central1").strip()
    access_token = get_vertex_access_token() if provider == "vertex" else None

    if provider == "vertex" and (not project_id or not access_token):
        print(
            "Error: Vertex AI requires GOOGLE_CLOUD_PROJECT and an access token "
            "(`gcloud auth application-default login` or VERTEX_ACCESS_TOKEN).",
            file=sys.stderr,
        )
        return 1

    prev_anchor: Path | None = None
    anchors_dir = Path("assets/anchors")
    wf_path = Path(args.comfy_workflow) if args.comfy_workflow else None

    for idx, shot in enumerate(shots):
        sid = shot["id"]
        out_path = Path(shot["output"])
        anchor_out = anchors_dir / f"{sid}_end.png"

        if only_set and sid not in only_set:
            if out_path.is_file() and out_path.stat().st_size > 10_000 and not args.no_chain:
                if anchor_out.is_file() or extract_last_frame(out_path, anchor_out):
                    prev_anchor = anchor_out
            continue

        if out_path.is_file() and out_path.stat().st_size > 10_000 and not args.force:
            print(f"  [{sid}/{len(shots):02d}] Keeping existing {out_path} ({out_path.stat().st_size // 1024} KB)")
            if not args.no_chain and (anchor_out.is_file() or extract_last_frame(out_path, anchor_out)):
                prev_anchor = anchor_out
            continue

        use_anchor = None if args.no_chain else prev_anchor
        anchor_note = f" + anchor {use_anchor.name}" if use_anchor else ""
        print(f"  [{sid}/{len(shots):02d}] Generating {out_path} ({shot['duration']}s via {model}{anchor_note})...")
        t0 = time.time()

        try:
            if provider == "phosphene":
                generate_clip_phosphene(
                    prompt=shot["prompt"],
                    duration=shot["duration"],
                    output_path=out_path,
                    cli_spec=local_url,
                    resolution=args.resolution,
                    anchor_image=use_anchor,
                )
            elif provider == "comfyui":
                generate_clip_comfyui(
                    prompt=shot["prompt"],
                    duration=shot["duration"],
                    output_path=out_path,
                    comfy_url=local_url,
                    workflow_path=wf_path,
                    anchor_image=use_anchor,
                )
            elif provider == "local_http":
                generate_clip_local_http(
                    prompt=shot["prompt"],
                    duration=shot["duration"],
                    output_path=out_path,
                    local_url=local_url,
                    aspect_ratio=args.aspect_ratio,
                    resolution=args.resolution,
                    anchor_image=use_anchor,
                )
            elif provider == "vertex":
                generate_clip_vertex(
                    prompt=shot["prompt"],
                    duration=shot["duration"],
                    output_path=out_path,
                    model=model,
                    aspect_ratio=args.aspect_ratio,
                    anchor_image=use_anchor,
                    project_id=project_id,
                    location=location,
                    access_token=access_token or "",
                )
            else:
                generate_clip_gemini(
                    prompt=shot["prompt"],
                    duration=shot["duration"],
                    output_path=out_path,
                    model=model,
                    aspect_ratio=args.aspect_ratio,
                    resolution=args.resolution,
                    anchor_image=use_anchor,
                    api_keys=api_keys,
                )
        except Exception as e:
            print(f"  [ERROR] Shot {sid} failed: {e}", file=sys.stderr)
            if "403" in str(e) or "billing" in str(e).lower() or "free tier" in str(e).lower():
                print(
                    "  [HINT] Cloud video API requires billing. For $0 offline generation with no API key, "
                    "run `setup_local_video.py --install` and use `--provider local`.",
                    file=sys.stderr,
                )
            return 1

        elapsed = time.time() - t0
        kb = out_path.stat().st_size // 1024
        print(f"  [{sid}/{len(shots):02d}] Saved {out_path} ({kb} KB in {elapsed:.1f}s)")

        if not args.no_chain and extract_last_frame(out_path, anchor_out):
            prev_anchor = anchor_out

        if idx < len(shots) - 1 and args.delay > 0:
            time.sleep(args.delay)

    print("[ai-video] All clips ready!")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

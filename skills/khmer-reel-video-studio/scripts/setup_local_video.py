#!/usr/bin/env python3
"""
setup_local_video.py — Hardware-aware local AI video engine detector & installer
for khmer-reel-video-studio (macOS Apple Silicon + Linux NVIDIA/AMD/CPU).

Detects OS, CPU architecture, system RAM, GPU & VRAM, free disk space, and
installed tools, then recommends (and optionally installs) the best ZERO-API-KEY
local AI video generation stack matched to this machine.

Usage:
  python3 setup_local_video.py              # Inspect specs + print best recommendation
  python3 setup_local_video.py --json       # Machine-readable JSON output for agents
  python3 setup_local_video.py --install    # Auto-install recommended local engine
  python3 setup_local_video.py --install --engine comfyui|phosphene|wangp
"""

from __future__ import annotations

import argparse
import json
import os
import platform
import re
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Any


def run_cmd(cmd: list[str], timeout: int = 10) -> str:
    try:
        return subprocess.check_output(cmd, stderr=subprocess.DEVNULL, text=True, timeout=timeout).strip()
    except Exception:
        return ""


def detect_hardware() -> dict[str, Any]:
    os_name = platform.system()  # Darwin, Linux, Windows
    arch = platform.machine().lower()  # arm64, x86_64, aarch64

    # 1. Total RAM (GB)
    ram_gb = 0.0
    if os_name == "Darwin":
        raw = run_cmd(["sysctl", "-n", "hw.memsize"])
        if raw.isdigit():
            ram_gb = round(int(raw) / (1024**3), 1)
    elif os_name == "Linux":
        try:
            for line in Path("/proc/meminfo").read_text(encoding="utf-8").splitlines():
                if line.startswith("MemTotal:"):
                    kb = int(line.split()[1])
                    ram_gb = round(kb / (1024**2), 1)
                    break
        except OSError:
            pass

    # 2. CPU brand
    cpu = platform.processor() or arch
    if os_name == "Darwin":
        cpu = run_cmd(["sysctl", "-n", "machdep.cpu.brand_string"]) or cpu
    elif os_name == "Linux":
        try:
            for line in Path("/proc/cpuinfo").read_text(encoding="utf-8").splitlines():
                if line.lower().startswith("model name"):
                    cpu = line.split(":", 1)[1].strip()
                    break
        except OSError:
            pass

    # 3. Free disk space (GB) on home filesystem
    home = Path.home()
    disk_free_gb = round(shutil.disk_usage(home).free / (1024**3), 1)

    # 4. GPU & VRAM detection
    gpu_vendor = "none"
    gpu_name = "None"
    vram_gb = 0.0

    if os_name == "Darwin" and ("arm" in arch or "aarch64" in arch):
        gpu_vendor = "apple_silicon"
        gpu_name = f"{cpu} (Unified Memory)"
        # ~75-80% of unified memory is usable by Metal/MLX
        vram_gb = round(ram_gb * 0.75, 1)
    else:
        # Try NVIDIA first
        nv = run_cmd(["nvidia-smi", "--query-gpu=name,memory.total", "--format=csv,noheader,nounits"])
        if nv:
            first = nv.splitlines()[0]
            parts = [p.strip() for p in first.split(",")]
            gpu_vendor = "nvidia"
            gpu_name = parts[0] if parts else "NVIDIA GPU"
            if len(parts) > 1 and re.match(r"^\d+(\.\d+)?$", parts[1]):
                vram_gb = round(float(parts[1]) / 1024.0, 1)
        else:
            # Try AMD ROCm
            rocm = run_cmd(["rocm-smi", "--showproductname"])
            if rocm:
                gpu_vendor = "amd_rocm"
                gpu_name = "AMD ROCm GPU"
                mem = run_cmd(["rocm-smi", "--showmeminfo", "vram"])
                m = re.search(r"VRAM Total Memory \(B\):\s*(\d+)", mem)
                if m:
                    vram_gb = round(int(m.group(1)) / (1024**3), 1)

    # 5. Installed tools
    installed = {
        "git": bool(shutil.which("git")),
        "python3": bool(shutil.which("python3")),
        "ffmpeg": bool(shutil.which("ffmpeg")),
        "blender": bool(shutil.which("blender") or Path("/Applications/Blender.app").exists()),
        "phosphene": (home / ".local/share/phosphene").exists() or Path("/Applications/Phosphene.app").exists(),
        "comfyui": (home / ".local/share/ComfyUI").exists() or Path("/Applications/ComfyUI.app").exists(),
        "wangp": (home / ".local/share/Wan2GP").exists(),
    }

    return {
        "os": os_name,
        "arch": arch,
        "cpu": cpu,
        "ram_gb": ram_gb,
        "disk_free_gb": disk_free_gb,
        "gpu_vendor": gpu_vendor,
        "gpu_name": gpu_name,
        "vram_gb": vram_gb,
        "installed": installed,
    }


def recommend_stack(hw: dict[str, Any]) -> dict[str, Any]:
    """Choose the best zero-API-key local AI video engine & model for detected hardware."""
    os_name = hw["os"]
    ram = hw["ram_gb"]
    vendor = hw["gpu_vendor"]
    vram = hw["vram_gb"]
    disk = hw["disk_free_gb"]

    # Case 1: macOS Apple Silicon (MLX)
    if os_name == "Darwin" and vendor == "apple_silicon":
        if ram >= 32:
            rec = {
                "engine": "phosphene",
                "engine_name": "Phosphene (Apple Silicon MLX Pro)",
                "model": "LTX-2.5 (q8) or Wan 2.2 14B",
                "resolution": "1080p",
                "clip_sec": "6s",
                "est_speed": "~1-2 min per 6s clip",
                "min_disk_gb": 25,
                "reason": f"{ram} GB unified memory handles full high-quality LTX-2.5 q8 / Wan 2.2 14B natively on Metal MLX with zero API key.",
                "repo": "https://github.com/mrbizarro/phosphene.git",
                "install_dir": str(Path.home() / ".local/share/phosphene"),
                "alt_engine": "comfyui",
            }
        elif ram >= 16:
            rec = {
                "engine": "phosphene",
                "engine_name": "Phosphene (Apple Silicon MLX High)",
                "model": "LTX-2.5 (q4) or Wan 2.2 TI2V-5B",
                "resolution": "720p",
                "clip_sec": "6s",
                "est_speed": "~2-4 min per 6s clip",
                "min_disk_gb": 20,
                "reason": f"{ram} GB unified memory runs LTX-2.5 q4 smoothly at 720p (upscaled cleanly to 1080x1920) with zero API key.",
                "repo": "https://github.com/mrbizarro/phosphene.git",
                "install_dir": str(Path.home() / ".local/share/phosphene"),
                "alt_engine": "comfyui",
            }
        else:
            rec = {
                "engine": "phosphene",
                "engine_name": "Phosphene (Apple Silicon MLX 8 GB Mode)",
                "model": "LTX-2.5 Distilled (8 GB mode)",
                "resolution": "720p (or 480p fast)",
                "clip_sec": "4-6s",
                "est_speed": "~3-6 min per clip (close heavy apps)",
                "min_disk_gb": 18,
                "reason": f"{ram} GB Mac cannot fit 14B models; Phosphene's 8 GB MLX mode gives the highest free offline video quality.",
                "repo": "https://github.com/mrbizarro/phosphene.git",
                "install_dir": str(Path.home() / ".local/share/phosphene"),
                "alt_engine": "scenekit",
            }

    # Case 2: Linux with NVIDIA CUDA GPU
    elif os_name == "Linux" and vendor == "nvidia":
        if vram >= 20:
            rec = {
                "engine": "comfyui",
                "engine_name": "ComfyUI (CUDA Full)",
                "model": "Wan 2.2 14B (FP8) or LTX-2.5",
                "resolution": "1080p",
                "clip_sec": "6-8s",
                "est_speed": "~1-2 min per clip",
                "min_disk_gb": 30,
                "reason": f"{vram} GB NVIDIA VRAM + {ram} GB RAM runs flagship Wan 2.2 14B / LTX-2.5 at full quality with zero API key.",
                "repo": "https://github.com/comfyanonymous/ComfyUI.git",
                "install_dir": str(Path.home() / ".local/share/ComfyUI"),
                "alt_engine": "wangp",
            }
        elif vram >= 12:
            rec = {
                "engine": "comfyui",
                "engine_name": "ComfyUI (CUDA 12-16 GB)",
                "model": "LTX-2.5 (FP8) or Wan 2.2 TI2V-5B",
                "resolution": "720p",
                "clip_sec": "6s",
                "est_speed": "~1.5-3 min per clip",
                "min_disk_gb": 22,
                "reason": f"{vram} GB NVIDIA VRAM + {ram} GB RAM runs LTX-2.5 FP8 and Wan 2.2 5B cleanly via ComfyUI API.",
                "repo": "https://github.com/comfyanonymous/ComfyUI.git",
                "install_dir": str(Path.home() / ".local/share/ComfyUI"),
                "alt_engine": "wangp",
            }
        else:
            # 6-10 GB VRAM + 16 GB system RAM -> WanGP excels at aggressive RAM offloading
            rec = {
                "engine": "wangp",
                "engine_name": "WanGP (Low-VRAM CUDA Offload)",
                "model": "Wan 2.2 TI2V-5B (int8/FP8 offload) or LTX-2.5",
                "resolution": "720p (or 480p fast)",
                "clip_sec": "4-6s",
                "est_speed": "~2-5 min per clip",
                "min_disk_gb": 18,
                "reason": f"With {vram} GB VRAM and {ram} GB system RAM on Linux, WanGP's memory offloading runs Wan 2.2 5B / LTX-2.5 without OOM.",
                "repo": "https://github.com/deepbeepmeep/Wan2GP.git",
                "install_dir": str(Path.home() / ".local/share/Wan2GP"),
                "alt_engine": "comfyui",
            }

    # Case 3: Linux with AMD ROCm GPU
    elif os_name == "Linux" and vendor == "amd_rocm":
        rec = {
            "engine": "wangp",
            "engine_name": "WanGP (Linux AMD ROCm)",
            "model": "Wan 2.2 TI2V-5B or LTX-2.5",
            "resolution": "720p",
            "clip_sec": "4-6s",
            "est_speed": "~2-5 min per clip",
            "min_disk_gb": 20,
            "reason": f"AMD ROCm ({vram} GB VRAM, {ram} GB RAM) works cleanly with WanGP's ROCm + offload profiles.",
            "repo": "https://github.com/deepbeepmeep/Wan2GP.git",
            "install_dir": str(Path.home() / ".local/share/Wan2GP"),
            "alt_engine": "comfyui",
        }

    # Case 4: Linux (or Intel Mac) CPU-only
    else:
        rec = {
            "engine": "wangp" if ram >= 16 else "blender",
            "engine_name": "WanGP (CPU/Low-Mem GGUF) or ComfyUI CPU" if ram >= 16 else "Blender 3D (Free Local 3D)",
            "model": "Wan 2.2 TI2V-5B (quantized) — slow on CPU; prefer GPU or Blender 3D" if ram >= 16 else "Blender 3D Rig",
            "resolution": "480p (AI) or 1080p (Blender 3D)",
            "clip_sec": "4-6s",
            "est_speed": "10-25 min/clip on CPU (AI) | <30s/clip on Blender 3D",
            "min_disk_gb": 18 if ram >= 16 else 2,
            "reason": (
                f"No dedicated NVIDIA/AMD GPU detected on {os_name} ({ram} GB RAM). "
                "WanGP/ComfyUI can run quantized Wan 2.2 5B on 16 GB RAM CPU, or use Blender for fast 1080p 3D with zero API key."
            ),
            "repo": "https://github.com/deepbeepmeep/Wan2GP.git",
            "install_dir": str(Path.home() / ".local/share/Wan2GP"),
            "alt_engine": "comfyui",
        }

    rec["disk_ok"] = disk >= rec["min_disk_gb"]
    return rec


def find_real_python() -> str:
    """Find a Python 3 binary capable of creating venv + pip (avoiding read-only managed runtimes)."""
    candidates = [
        "/usr/local/bin/python3",
        "/opt/homebrew/bin/python3",
        shutil.which("python3") or "",
        "/usr/bin/python3",
        sys.executable,
    ]
    for cand in candidates:
        if not cand or not Path(cand).is_file():
            continue
        if ".gemini/python-runtime" in cand:
            continue
        return cand
    return sys.executable


def install_engine(engine: str, hw: dict[str, Any], rec: dict[str, Any]) -> int:
    """Install the selected zero-API-key local AI video engine for this OS/GPU."""
    if not shutil.which("git"):
        print("Error: `git` is required to install local engines.", file=sys.stderr)
        return 1

    if hw["disk_free_gb"] < rec["min_disk_gb"]:
        print(
            f"Warning: Only {hw['disk_free_gb']} GB free disk space; recommended minimum is {rec['min_disk_gb']} GB.",
            file=sys.stderr,
        )

    base_dir = Path.home() / ".local/share"
    base_dir.mkdir(parents=True, exist_ok=True)

    engine_map = {
        "phosphene": ("https://github.com/mrbizarro/phosphene.git", base_dir / "phosphene"),
        "comfyui": ("https://github.com/comfyanonymous/ComfyUI.git", base_dir / "ComfyUI"),
        "wangp": ("https://github.com/deepbeepmeep/Wan2GP.git", base_dir / "Wan2GP"),
    }

    if engine not in engine_map:
        print(f"Engine '{engine}' does not use git auto-install. Install Blender or use SceneKit directly.")
        return 0

    repo_url, target_dir = engine_map[engine]

    if not target_dir.exists():
        print(f"[setup] Cloning {engine} into {target_dir}...")
        subprocess.check_call(["git", "clone", "--depth", "1", repo_url, str(target_dir)])
    else:
        print(f"[setup] {engine} already exists at {target_dir}; updating...")
        subprocess.run(["git", "-C", str(target_dir), "pull", "--ff-only"], check=False)

    # Create isolated Python venv using uv (fastest) or real system Python 3
    venv_dir = target_dir / ".venv"
    venv_py = venv_dir / "bin/python"
    venv_pip = venv_dir / "bin/pip"
    uv_bin = shutil.which("uv") or ("/opt/homebrew/bin/uv" if Path("/opt/homebrew/bin/uv").is_file() else None)
    real_py = find_real_python()

    # Clean up half-created venv if pip is missing
    if venv_dir.exists() and not venv_pip.exists() and not uv_bin:
        shutil.rmtree(venv_dir, ignore_errors=True)

    if not venv_py.exists() or (not venv_pip.exists() and not uv_bin):
        if venv_dir.exists():
            shutil.rmtree(venv_dir, ignore_errors=True)
        if uv_bin:
            print(f"[setup] Creating Python virtual environment with uv ({venv_dir})...")
            subprocess.check_call([uv_bin, "venv", "--python", "3.12", str(venv_dir)])
        else:
            print(f"[setup] Creating Python virtual environment with {real_py} ({venv_dir})...")
            subprocess.check_call([real_py, "-m", "venv", str(venv_dir)])

    def pip_install(*pkg_args: str) -> None:
        if uv_bin:
            subprocess.check_call([uv_bin, "pip", "install", "--python", str(venv_py), *pkg_args])
        else:
            subprocess.check_call([str(venv_pip), "install", *pkg_args])

    if not uv_bin:
        print("[setup] Upgrading pip...")
        subprocess.check_call([str(venv_pip), "install", "--upgrade", "pip"])

    # Install PyTorch matched to detected OS/GPU (for ComfyUI / WanGP)
    if engine in ("comfyui", "wangp"):
        vendor = hw["gpu_vendor"]
        if hw["os"] == "Linux" and vendor == "nvidia":
            print("[setup] Installing PyTorch with NVIDIA CUDA 12.4 support...")
            pip_install("torch", "torchvision", "torchaudio", "--index-url", "https://download.pytorch.org/whl/cu124")
        elif hw["os"] == "Linux" and vendor == "amd_rocm":
            print("[setup] Installing PyTorch with AMD ROCm support...")
            pip_install("torch", "torchvision", "torchaudio", "--index-url", "https://download.pytorch.org/whl/rocm6.2")
        else:
            print("[setup] Installing PyTorch (default CPU/MPS wheel)...")
            pip_install("torch", "torchvision", "torchaudio")

    req_file = target_dir / "requirements.txt"
    if req_file.is_file():
        print(f"[setup] Installing requirements from {req_file}...")
        pip_install("-r", str(req_file))

    print(f"\n[setup] Done! {engine} is installed at: {target_dir}")
    if engine == "comfyui":
        lowvram = " --lowvram" if hw["vram_gb"] and hw["vram_gb"] <= 10 else ""
        cpu_flag = " --cpu" if hw["gpu_vendor"] == "none" else ""
        print(f"Start ComfyUI server:\n  {venv_py} {target_dir / 'main.py'} --listen 127.0.0.1 --port 8188{lowvram}{cpu_flag}")
    elif engine == "wangp":
        print(f"Start WanGP server:\n  cd {target_dir} && {venv_py} wgp.py")
    elif engine == "phosphene":
        print(
            "Phosphene CLI & repo are ready.\n"
            "For full Apple Silicon Metal GPU rendering on macOS, launch the native Phosphene Mac app "
            "(https://phosphene.video/download/) — once open, `generate_ai_video.py` auto-discovers it "
            "via `~/.phosphene/servers/*.json` with zero API key."
        )
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Hardware-aware local AI video engine detector & installer.")
    parser.add_argument("--json", action="store_true", help="Output hardware specs + recommendation as JSON")
    parser.add_argument("--install", action="store_true", help="Install the recommended local AI video engine")
    parser.add_argument("--engine", choices=["phosphene", "comfyui", "wangp"], help="Override engine to install")
    args = parser.parse_args()

    hw = detect_hardware()
    rec = recommend_stack(hw)

    if args.json:
        print(json.dumps({"hardware": hw, "recommendation": rec}, indent=2))
        return 0

    print("=== Local AI Video Hardware Profile (Zero API Key) ===")
    print(f"  OS / Arch : {hw['os']} ({hw['arch']})")
    print(f"  CPU       : {hw['cpu']}")
    print(f"  RAM       : {hw['ram_gb']} GB")
    print(f"  GPU / VRAM: {hw['gpu_name']} ({hw['vram_gb']} GB)")
    print(f"  Free Disk : {hw['disk_free_gb']} GB (needs ~{rec['min_disk_gb']} GB)")
    print(f"  Installed : {', '.join(k for k, v in hw['installed'].items() if v) or 'none'}")
    print("\n=== Recommended Local Engine ===")
    print(f"  Engine    : {rec['engine_name']}")
    print(f"  Model     : {rec['model']}")
    print(f"  Target    : {rec['resolution']} | {rec['clip_sec']} clips | {rec['est_speed']}")
    print(f"  Why       : {rec['reason']}")
    if not rec["disk_ok"]:
        print(f"  [!] Disk space is tight ({hw['disk_free_gb']} GB free < {rec['min_disk_gb']} GB recommended).")

    if args.install:
        target = args.engine or rec["engine"]
        return install_engine(target, hw, rec)

    print(f"\nTo auto-install for this PC, run:\n  python3 {Path(__file__).name} --install")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

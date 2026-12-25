#!/usr/bin/env python3
"""Cross-platform Docker launcher and auto-start installer for Gemini TTS Studio (macOS, Windows, Linux)."""

import argparse
from concurrent.futures import ThreadPoolExecutor
import os
import platform
import shutil
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent
IS_WIN = platform.system() == "Windows"
IS_MAC = platform.system() == "Darwin"
IS_LINUX = platform.system() == "Linux"
BIN_NAME = "gemini-tts-studio.exe" if IS_WIN else "gemini-tts-studio"
BIN_PATH = ROOT / BIN_NAME

MAC_DOCKER_PLIST = Path.home() / "Library" / "LaunchAgents" / "com.gemini-tts-studio.docker.plist"
MAC_LEGACY_PLIST = Path.home() / "Library" / "LaunchAgents" / "com.gemini-tts-studio.backend.plist"
LINUX_DOCKER_UNIT = Path.home() / ".config" / "systemd" / "user" / "gemini-tts-studio-docker.service"
LINUX_LEGACY_UNIT = Path.home() / ".config" / "systemd" / "user" / "gemini-tts-studio.service"


def ensure_runtime_paths() -> None:
    (ROOT / "studio" / "audio").mkdir(parents=True, exist_ok=True)
    (ROOT / "studio" / "projects").mkdir(parents=True, exist_ok=True)
    memory_file = ROOT / "memory.json"
    if not memory_file.exists():
        memory_file.write_text('{"auto_apply":true,"rules":[]}\n', encoding="utf-8")


def require_docker() -> str:
    docker_bin = shutil.which("docker")
    if not docker_bin and IS_MAC:
        for candidate in (
            Path.home() / ".orbstack" / "bin" / "docker",
            Path("/opt/homebrew/bin/docker"),
            Path("/usr/local/bin/docker"),
            Path("/Applications/Docker.app/Contents/Resources/bin/docker"),
        ):
            if candidate.exists() and os.access(candidate, os.X_OK):
                docker_bin = str(candidate)
                break
    if not docker_bin:
        raise RuntimeError("Docker is not installed or not on PATH. Install OrbStack / Docker Desktop / Docker Engine first.")
    return docker_bin


def docker_env(docker_bin: str) -> dict[str, str]:
    env = os.environ.copy()
    docker_dir = str(Path(docker_bin).parent)
    if docker_dir not in env.get("PATH", "").split(os.pathsep):
        env["PATH"] = f"{docker_dir}{os.pathsep}{env.get('PATH', '')}"
    env.setdefault("DOCKER_BUILDKIT", "1")
    env.setdefault("COMPOSE_DOCKER_CLI_BUILD", "1")
    env.setdefault("COMPOSE_PARALLEL_LIMIT", "8")
    return env


def stop_legacy_native_backend() -> None:
    if IS_WIN:
        subprocess.run(
            ["taskkill", "/F", "/IM", BIN_NAME],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
    else:
        subprocess.run(
            ["pkill", "-f", f"{BIN_PATH}|\\./gemini-tts-studio"],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )


def start_docker_stack(rebuild: bool) -> None:
    docker_bin = require_docker()
    ensure_runtime_paths()
    stop_legacy_native_backend()
    env = docker_env(docker_bin)
    if rebuild:
        subprocess.run(
            [docker_bin, "compose", "build", "--parallel"],
            cwd=str(ROOT),
            env=env,
            check=True,
        )
        subprocess.run(
            [docker_bin, "compose", "up", "-d", "--no-build", "--remove-orphans"],
            cwd=str(ROOT),
            env=env,
            check=True,
        )
    else:
        subprocess.run(
            [docker_bin, "compose", "up", "-d", "--remove-orphans"],
            cwd=str(ROOT),
            env=env,
            check=True,
        )


def stop_docker_stack() -> None:
    docker_bin = require_docker()
    subprocess.run(
        [docker_bin, "compose", "stop"],
        cwd=str(ROOT),
        env=docker_env(docker_bin),
        check=True,
    )


def wait_healthy(url: str, timeout_sec: float = 30.0, poll_sec: float = 0.15) -> bool:
    deadline = time.monotonic() + timeout_sec
    while time.monotonic() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=1.0) as resp:
                if resp.status == 200:
                    return True
        except Exception:
            time.sleep(poll_sec)
    return False


def wait_all_healthy(urls: list[str], timeout_sec: float = 30.0) -> bool:
    with ThreadPoolExecutor(max_workers=len(urls)) as pool:
        results = list(pool.map(lambda u: wait_healthy(u, timeout_sec=timeout_sec), urls))
    return all(results)


def remove_legacy_native_autostart() -> None:
    if IS_MAC and MAC_LEGACY_PLIST.exists():
        subprocess.run(["launchctl", "unload", str(MAC_LEGACY_PLIST)], stderr=subprocess.DEVNULL)
        MAC_LEGACY_PLIST.unlink(missing_ok=True)
        print(f"Removed legacy native macOS LaunchAgent: {MAC_LEGACY_PLIST}")
    elif IS_LINUX and LINUX_LEGACY_UNIT.exists():
        subprocess.run(["systemctl", "--user", "disable", "--now", "gemini-tts-studio.service"], stderr=subprocess.DEVNULL)
        LINUX_LEGACY_UNIT.unlink(missing_ok=True)
        subprocess.run(["systemctl", "--user", "daemon-reload"], stderr=subprocess.DEVNULL)
        print(f"Removed legacy native Linux systemd service: {LINUX_LEGACY_UNIT}")


def install_autostart(rebuild: bool) -> None:
    docker_bin = require_docker()
    remove_legacy_native_autostart()
    start_docker_stack(rebuild=rebuild)

    if IS_MAC:
        MAC_DOCKER_PLIST.parent.mkdir(parents=True, exist_ok=True)
        docker_dir = str(Path(docker_bin).parent)
        path_env = f"{docker_dir}:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin"
        script = (
            "for i in $(seq 1 60); do "
            "docker info >/dev/null 2>&1 && break; "
            "sleep 2; "
            "done; "
            "docker compose up -d"
        )
        plist = f"""<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>com.gemini-tts-studio.docker</string>
  <key>WorkingDirectory</key><string>{ROOT}</string>
  <key>ProgramArguments</key>
  <array>
    <string>/bin/sh</string>
    <string>-lc</string>
    <string>{script}</string>
  </array>
  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key><string>{path_env}</string>
  </dict>
  <key>RunAtLoad</key><true/>
  <key>StandardOutPath</key><string>/tmp/gemini-tts-studio-docker.log</string>
  <key>StandardErrorPath</key><string>/tmp/gemini-tts-studio-docker.log</string>
</dict>
</plist>
"""
        MAC_DOCKER_PLIST.write_text(plist, encoding="utf-8")
        subprocess.run(["launchctl", "unload", str(MAC_DOCKER_PLIST)], stderr=subprocess.DEVNULL)
        subprocess.run(["launchctl", "load", str(MAC_DOCKER_PLIST)], check=True)
        print(f"Installed macOS Docker auto-start LaunchAgent: {MAC_DOCKER_PLIST}")
        print("Note: Make sure OrbStack or Docker Desktop is set to 'Start at login'.")
        return

    if IS_LINUX:
        LINUX_DOCKER_UNIT.parent.mkdir(parents=True, exist_ok=True)
        unit = f"""[Unit]
Description=Gemini TTS Studio Docker Stack
After=network-online.target docker.service
Wants=network-online.target

[Service]
Type=oneshot
RemainAfterExit=yes
WorkingDirectory={ROOT}
ExecStart={docker_bin} compose up -d
ExecStop={docker_bin} compose stop

[Install]
WantedBy=default.target
"""
        LINUX_DOCKER_UNIT.write_text(unit, encoding="utf-8")
        subprocess.run(["systemctl", "--user", "daemon-reload"], check=True)
        subprocess.run(["systemctl", "--user", "enable", "--now", "gemini-tts-studio-docker.service"], check=True)
        print(f"Installed Linux systemd user service: {LINUX_DOCKER_UNIT}")
        print("Note: Ensure Docker starts on boot (`sudo systemctl enable docker`) and run `loginctl enable-linger $USER` if you want boot-time start without login.")
        return

    if IS_WIN:
        appdata = os.environ.get("APPDATA")
        if not appdata:
            raise RuntimeError("APPDATA environment variable not found.")
        startup_dir = Path(appdata) / "Microsoft" / "Windows" / "Start Menu" / "Programs" / "Startup"
        startup_dir.mkdir(parents=True, exist_ok=True)
        vbs_path = startup_dir / "gemini-tts-studio.vbs"
        cmd_line = f'cmd /c "cd /d ""{ROOT}"" && docker compose up -d"'
        vbs_path.write_text(
            f'CreateObject("WScript.Shell").Run "{cmd_line}", 0, False\n',
            encoding="utf-8",
        )
        print(f"Installed Windows Docker Startup launcher: {vbs_path}")
        print("Note: Ensure Docker Desktop is set to 'Start Docker Desktop when you sign in'.")
        return

    raise RuntimeError(f"Unsupported OS: {platform.system()}")


def uninstall_autostart() -> None:
    remove_legacy_native_autostart()
    if IS_MAC:
        if MAC_DOCKER_PLIST.exists():
            subprocess.run(["launchctl", "unload", str(MAC_DOCKER_PLIST)], stderr=subprocess.DEVNULL)
            MAC_DOCKER_PLIST.unlink(missing_ok=True)
            print(f"Removed macOS Docker LaunchAgent: {MAC_DOCKER_PLIST}")
        return
    if IS_LINUX:
        subprocess.run(["systemctl", "--user", "disable", "--now", "gemini-tts-studio-docker.service"], stderr=subprocess.DEVNULL)
        if LINUX_DOCKER_UNIT.exists():
            LINUX_DOCKER_UNIT.unlink(missing_ok=True)
            subprocess.run(["systemctl", "--user", "daemon-reload"], stderr=subprocess.DEVNULL)
            print(f"Removed Linux Docker systemd service: {LINUX_DOCKER_UNIT}")
        return
    if IS_WIN:
        appdata = os.environ.get("APPDATA", "")
        vbs_path = Path(appdata) / "Microsoft" / "Windows" / "Start Menu" / "Programs" / "Startup" / "gemini-tts-studio.vbs"
        if vbs_path.exists():
            vbs_path.unlink(missing_ok=True)
            print(f"Removed Windows Startup launcher: {vbs_path}")


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Start Gemini TTS Studio in Docker (API :8787 + Dashboard :8788) with auto-start on macOS, Windows, and Linux."
    )
    parser.add_argument("--rebuild", action="store_true", help="Force rebuild Docker images for API and dashboard")
    parser.add_argument("--stop", action="store_true", help="Stop Docker API and dashboard containers")
    parser.add_argument("--install-autostart", action="store_true", help="Build/start Docker stack and enable auto-start on login (Mac/Win/Linux)")
    parser.add_argument("--uninstall-autostart", action="store_true", help="Remove login auto-start")
    args = parser.parse_args()

    if args.uninstall_autostart:
        uninstall_autostart()
        return

    if args.stop:
        stop_legacy_native_backend()
        stop_docker_stack()
        print("Stopped Gemini TTS Studio Docker containers.")
        return

    started = time.monotonic()
    if args.install_autostart:
        install_autostart(rebuild=args.rebuild)
    else:
        start_docker_stack(rebuild=args.rebuild)

    ok = wait_all_healthy([
        "http://127.0.0.1:8787/api/config",
        "http://127.0.0.1:8788/api/config",
    ])
    elapsed = time.monotonic() - started
    if ok:
        print(f"Ready in {elapsed:.1f}s -> Dashboard: http://localhost:8788 | API: http://localhost:8787")
    else:
        print("Started Docker stack, but health check timed out. Inspect logs with: docker compose logs -f")
        sys.exit(1)


if __name__ == "__main__":
    main()

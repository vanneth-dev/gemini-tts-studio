#!/usr/bin/env python3
"""Cross-platform launcher and auto-start installer for Gemini TTS Studio (macOS, Windows, Linux)."""

import argparse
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


def backend_env() -> dict[str, str]:
    env = os.environ.copy()
    env["TTS_HOST"] = "0.0.0.0"
    env["TTS_PORT"] = "8787"
    env["TTS_OUTPUT_DIR"] = str(ROOT / "studio" / "audio")
    env["TTS_VIDEO_DIR"] = str(ROOT / "studio" / "projects")
    env["TTS_MEMORY_PATH"] = str(ROOT / "memory.json")
    return env


def build_backend(force: bool) -> None:
    if BIN_PATH.exists() and not force:
        return
    if not shutil.which("go"):
        raise RuntimeError("Go is not installed on PATH. Install Go 1.27+ first.")
    print(f"Building {BIN_NAME}...")
    subprocess.run(["go", "build", "-o", str(BIN_PATH), "."], cwd=str(ROOT), check=True)


def stop_backend() -> None:
    if IS_WIN:
        subprocess.run(
            ["taskkill", "/F", "/IM", BIN_NAME],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
    else:
        subprocess.run(
            ["pkill", "-f", str(BIN_PATH)],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        subprocess.run(
            ["pkill", "-f", "./gemini-tts-studio"],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )


def start_backend() -> None:
    stop_backend()
    time.sleep(0.3)
    log_path = Path(os.environ.get("TEMP" if IS_WIN else "TMPDIR", "/tmp")) / "gemini-tts-studio.log"
    log_file = open(log_path, "ab")
    kwargs: dict = {
        "cwd": str(ROOT),
        "env": backend_env(),
        "stdin": subprocess.DEVNULL,
        "stdout": log_file,
        "stderr": log_file,
    }
    if IS_WIN:
        flags = getattr(subprocess, "DETACHED_PROCESS", 0x00000008) | getattr(
            subprocess, "CREATE_NEW_PROCESS_GROUP", 0x00000200
        )
        kwargs["creationflags"] = flags
    else:
        kwargs["start_new_session"] = True
    subprocess.Popen([str(BIN_PATH)], **kwargs)
    print(f"Started native backend on http://localhost:8787 (log: {log_path})")


def start_dashboard(rebuild: bool) -> None:
    if not shutil.which("docker"):
        print("WARN: docker not found on PATH; skipping dashboard container.")
        return
    cmd = ["docker", "compose", "up", "-d"]
    if rebuild:
        cmd.append("--build")
    cmd.append("gemini-tts-dashboard")
    subprocess.run(cmd, cwd=str(ROOT), check=True)


def wait_healthy(url: str, timeout_sec: float = 10.0) -> bool:
    deadline = time.time() + timeout_sec
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=2) as resp:
                if resp.status == 200:
                    return True
        except Exception:
            time.sleep(0.4)
    return False


def install_autostart() -> None:
    build_backend(force=False)
    if IS_MAC:
        plist_dir = Path.home() / "Library" / "LaunchAgents"
        plist_dir.mkdir(parents=True, exist_ok=True)
        plist_path = plist_dir / "com.gemini-tts-studio.backend.plist"
        plist = f"""<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>com.gemini-tts-studio.backend</string>
  <key>WorkingDirectory</key><string>{ROOT}</string>
  <key>ProgramArguments</key>
  <array><string>{BIN_PATH}</string></array>
  <key>EnvironmentVariables</key>
  <dict>
    <key>TTS_HOST</key><string>0.0.0.0</string>
    <key>TTS_PORT</key><string>8787</string>
    <key>TTS_OUTPUT_DIR</key><string>{ROOT / "studio" / "audio"}</string>
    <key>TTS_VIDEO_DIR</key><string>{ROOT / "studio" / "projects"}</string>
    <key>TTS_MEMORY_PATH</key><string>{ROOT / "memory.json"}</string>
  </dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>StandardOutPath</key><string>/tmp/gemini-tts-studio.log</string>
  <key>StandardErrorPath</key><string>/tmp/gemini-tts-studio.log</string>
</dict>
</plist>
"""
        plist_path.write_text(plist, encoding="utf-8")
        subprocess.run(["launchctl", "unload", str(plist_path)], stderr=subprocess.DEVNULL)
        subprocess.run(["launchctl", "load", str(plist_path)], check=True)
        print(f"Installed macOS LaunchAgent: {plist_path}")
        return

    if IS_LINUX:
        unit_dir = Path.home() / ".config" / "systemd" / "user"
        unit_dir.mkdir(parents=True, exist_ok=True)
        unit_path = unit_dir / "gemini-tts-studio.service"
        unit = f"""[Unit]
Description=Gemini TTS Studio Native Backend
After=network.target

[Service]
WorkingDirectory={ROOT}
Environment=TTS_HOST=0.0.0.0
Environment=TTS_PORT=8787
Environment=TTS_OUTPUT_DIR={ROOT / "studio" / "audio"}
Environment=TTS_VIDEO_DIR={ROOT / "studio" / "projects"}
Environment=TTS_MEMORY_PATH={ROOT / "memory.json"}
ExecStart={BIN_PATH}
Restart=on-failure

[Install]
WantedBy=default.target
"""
        unit_path.write_text(unit, encoding="utf-8")
        subprocess.run(["systemctl", "--user", "daemon-reload"], check=True)
        subprocess.run(["systemctl", "--user", "enable", "--now", "gemini-tts-studio.service"], check=True)
        print(f"Installed Linux systemd user service: {unit_path}")
        return

    if IS_WIN:
        appdata = os.environ.get("APPDATA")
        if not appdata:
            raise RuntimeError("APPDATA environment variable not found.")
        startup_dir = Path(appdata) / "Microsoft" / "Windows" / "Start Menu" / "Programs" / "Startup"
        startup_dir.mkdir(parents=True, exist_ok=True)
        vbs_path = startup_dir / "gemini-tts-studio.vbs"
        cmd_line = f'cmd /c "cd /d ""{ROOT}"" && set TTS_HOST=0.0.0.0 && set TTS_PORT=8787 && set TTS_OUTPUT_DIR=studio\\audio && ""{BIN_PATH}"""'
        vbs_path.write_text(
            f'CreateObject("WScript.Shell").Run "{cmd_line}", 0, False\n',
            encoding="utf-8",
        )
        print(f"Installed Windows Startup launcher: {vbs_path}")
        return

    raise RuntimeError(f"Unsupported OS: {platform.system()}")


def uninstall_autostart() -> None:
    if IS_MAC:
        plist_path = Path.home() / "Library" / "LaunchAgents" / "com.gemini-tts-studio.backend.plist"
        if plist_path.exists():
            subprocess.run(["launchctl", "unload", str(plist_path)], stderr=subprocess.DEVNULL)
            plist_path.unlink()
            print(f"Removed macOS LaunchAgent: {plist_path}")
        return
    if IS_LINUX:
        unit_path = Path.home() / ".config" / "systemd" / "user" / "gemini-tts-studio.service"
        subprocess.run(["systemctl", "--user", "disable", "--now", "gemini-tts-studio.service"], stderr=subprocess.DEVNULL)
        if unit_path.exists():
            unit_path.unlink()
            subprocess.run(["systemctl", "--user", "daemon-reload"], stderr=subprocess.DEVNULL)
            print(f"Removed Linux systemd user service: {unit_path}")
        return
    if IS_WIN:
        appdata = os.environ.get("APPDATA", "")
        vbs_path = Path(appdata) / "Microsoft" / "Windows" / "Start Menu" / "Programs" / "Startup" / "gemini-tts-studio.vbs"
        if vbs_path.exists():
            vbs_path.unlink()
            print(f"Removed Windows Startup launcher: {vbs_path}")


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Start Gemini TTS Studio (native backend :8787 + Docker dashboard :8788) on macOS, Windows, and Linux."
    )
    parser.add_argument("--rebuild", action="store_true", help="Force rebuild Go binary and Docker dashboard")
    parser.add_argument("--stop", action="store_true", help="Stop native backend and Docker dashboard")
    parser.add_argument("--install-autostart", action="store_true", help="Enable auto-start on login (Mac/Win/Linux)")
    parser.add_argument("--uninstall-autostart", action="store_true", help="Remove login auto-start")
    args = parser.parse_args()

    if args.uninstall_autostart:
        uninstall_autostart()
        return

    if args.stop:
        stop_backend()
        if shutil.which("docker"):
            subprocess.run(["docker", "compose", "stop", "gemini-tts-dashboard"], cwd=str(ROOT))
        print("Stopped Gemini TTS Studio.")
        return

    if args.install_autostart:
        install_autostart()
        start_dashboard(rebuild=args.rebuild)
        return

    build_backend(force=args.rebuild)
    start_backend()
    start_dashboard(rebuild=args.rebuild)

    if wait_healthy("http://127.0.0.1:8788/api/config"):
        print("Ready -> Dashboard: http://localhost:8788 | API: http://localhost:8787")
    else:
        print("Started services, but http://127.0.0.1:8788/api/config did not respond yet.")
        sys.exit(1)


if __name__ == "__main__":
    main()

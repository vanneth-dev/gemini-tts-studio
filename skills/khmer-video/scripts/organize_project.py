#!/usr/bin/env python3
"""Smart Parent/Child Project Organizer for Khmer Reel Video Studio.

Enforces clean 2-level `<parent>/<child>` organization under `studio/projects/`:
- Reuses existing parent folders when the topic/slug matches (e.g. `c++`, `dev-tools`, `dev-comedy`).
- Creates a clean lowercase kebab-case parent folder when starting a new series/category.
- Moves flat or misplaced projects safely and syncs `project_slug` in `studio/studio.db`.
- Cleans leftover `output/tmp*` directories.
"""

import argparse
import os
import re
import shutil
import sqlite3
import sys

CATEGORY_RULES = [
    ("c++", [r"\bc\+\+\b", r"\bcpp\b", r"\bg\+\+\b", r"\bmsys2\b", r"\bstd::", r"pointers?-memory", r"arrays?-vectors?"]),
    ("python", [r"\bpython\b", r"\bfastapi\b", r"\bdjango\b", r"\bpytest\b", r"\bpip\b"]),
    ("go", [r"\bgolang\b", r"\bgo-?\d", r"\bgoroutine", r"\bgin\b"]),
    ("docker", [r"\bdocker\b", r"\bkubernetes\b", r"\bk8s\b", r"\bcontainer\b", r"\bcompose\b"]),
    ("git", [r"\bgit\b", r"\bmerge-?conflict\b", r"\brebase\b", r"\bpull-?request\b"]),
    ("web-dev", [r"\breact\b", r"\bnext\.?js\b", r"\btypescript\b", r"\bjavascript\b", r"\btailwind\b", r"\bfrontend\b", r"\bbackend\b", r"\bhtml\b", r"\bcss\b"]),
    ("ai-tools", [r"\bgemini\b", r"\bclaude\b", r"\bchatgpt\b", r"\bllm\b", r"\bmcp\b", r"\bcopilot\b", r"\bvibe-?coding\b", r"\bai-?agent\b"]),
    ("dev-tools", [r"\bgithub-?student\b", r"\bvscode\b", r"\bvs-?code\b", r"\bterminal\b", r"\bcli\b", r"\blinux\b", r"\bssh\b", r"\bpostman\b", r"\bide\b", r"\bpack\b"]),
    ("audiobooks", [r"\baudiobook\b", r"\bfull-?book\b", r"\bbook-?reading\b", r"\b11m\b", r"\by13\b"]),
    ("youtube-daily", [r"\byoutube-?daily\b", r"\bdocumentary\b", r"\bself-?improvement\b", r"\bpsychology\b", r"\bproductivity\b", r"\b11[a-hjkl]\b", r"\by(?:[1-8]|1[0-2]|14)\b"]),
    ("dev-comedy", [r"-3d$", r"-2d$", r"\bcomedy\b", r"\bsitcom\b", r"\bsan-?tin\b", r"\b9a\b", r"\b11i\b", r"\br1\b", r"\by9\b", r"\bskit\b", r"\bmeme\b", r"\bfunny\b", r"\blgtm\b", r"\bpassword\b", r"\bpixar\b", r"\bcartoon\b", r"\bstickman\b", r"\bfriday-?5pm\b", r"\bsix-?hours\b"]),
    ("khmer-stories", [r"\bcambodia\b", r"\bkhmer-?story\b", r"\bphnom-?penh\b", r"\beveryday\b", r"\bcinematic\b", r"\bculture\b"]),
]


def find_studio_root(explicit: str = "") -> str:
    if explicit:
        return os.path.abspath(explicit)
    cur = os.path.abspath(os.getcwd())
    for _ in range(8):
        if os.path.isfile(os.path.join(cur, "go.mod")) and os.path.isdir(os.path.join(cur, "studio", "projects")):
            return cur
        parent = os.path.dirname(cur)
        if parent == cur:
            break
        cur = parent
    return os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))


def is_project_dir(path: str) -> bool:
    if not os.path.isdir(path):
        return False
    return (
        os.path.isdir(os.path.join(path, "assets"))
        or os.path.isdir(os.path.join(path, "output"))
        or os.path.isfile(os.path.join(path, "timings.json"))
        or os.path.isfile(os.path.join(path, "storyboard.json"))
    )


def list_existing_parents(proj_root: str) -> list[str]:
    parents = []
    if not os.path.isdir(proj_root):
        return parents
    for name in sorted(os.listdir(proj_root)):
        if name.startswith("."):
            continue
        full = os.path.join(proj_root, name)
        if os.path.isdir(full) and not is_project_dir(full):
            parents.append(name)
    return parents


def sanitize_segment(raw: str) -> str:
    s = raw.strip().lower().replace("_", "-").replace(" ", "-")
    s = re.sub(r"[^a-z0-9\+\-]+", "-", s)
    s = re.sub(r"-{2,}", "-", s).strip("-")
    return s


def read_project_hints(proj_dir: str) -> str:
    parts = [os.path.basename(proj_dir)]
    for rel in [os.path.join("output", "post.txt"), os.path.join("assets", "script.txt"), "storyboard.json"]:
        p = os.path.join(proj_dir, rel)
        if os.path.isfile(p):
            try:
                with open(p, "r", encoding="utf-8", errors="ignore") as f:
                    parts.append(f.read(1500))
            except OSError:
                pass
    return "\n".join(parts)


def detect_parent(slug: str, topic: str = "", style: str = "", hints: str = "", existing_parents: list[str] | None = None) -> str:
    if "/" in slug:
        parent_part = sanitize_segment(slug.split("/", 1)[0])
        if parent_part:
            return parent_part

    haystack = f"{slug} {topic} {style} {hints}".lower()

    # 1. Check existing parent folders first (exact token match)
    for parent in (existing_parents or []):
        escaped = re.escape(parent.lower())
        if re.search(rf"(^|[^a-z0-9]){escaped}($|[^a-z0-9])", haystack):
            return parent

    # 2. Match smart category rules
    for category, patterns in CATEGORY_RULES:
        for pat in patterns:
            if re.search(pat, haystack, re.IGNORECASE):
                return category

    # 3. Fallback based on style
    style_l = style.lower()
    if any(k in style_l for k in ["y13", "11m", "audiobook", "book-reading", "full book"]):
        return "audiobooks"
    if any(k in style_l for k in ["r1", "y9", "t1", "t2", "9a", "11i", "sitcom", "comedy", "3d", "pixar", "stickman", "chibi", "cartoon"]):
        return "dev-comedy"
    if any(k in style_l for k in ["y1", "y2", "y3", "y4", "y5", "y6", "y7", "y8", "y10", "y11", "y12", "y14", "11a", "11b", "11c", "11d", "11e", "11f", "11g", "11h", "11j", "11k", "11l", "11n", "documentary", "summary"]):
        return "youtube-daily"
    if any(k in style_l for k in ["story", "cinematic", "everyday"]):
        return "khmer-stories"
    if any(k in style_l for k in ["coding", "tutorial", "explainer", "tech"]):
        return "dev-tools"

    return "general"


def sync_db_slug(studio_root: str, old_slug: str, new_slug: str) -> int:
    db_path = os.path.join(studio_root, "studio", "studio.db")
    if not os.path.isfile(db_path) or old_slug == new_slug:
        return 0
    total = 0
    con = sqlite3.connect(db_path)
    cur = con.cursor()
    for tbl in ("publish_logs", "publish_campaigns"):
        try:
            cur.execute(f"UPDATE {tbl} SET project_slug = ? WHERE project_slug = ?", (new_slug, old_slug))
            total += cur.rowcount
        except sqlite3.OperationalError:
            pass
    con.commit()
    con.close()
    return total


def clean_temp_dirs(proj_dir: str) -> list[str]:
    removed = []
    out_dir = os.path.join(proj_dir, "output")
    if os.path.isdir(out_dir):
        for name in os.listdir(out_dir):
            full = os.path.join(out_dir, name)
            if name.startswith("tmp") and os.path.isdir(full):
                shutil.rmtree(full)
                removed.append(full)
    return removed


def move_project(studio_root: str, proj_root: str, src_slug: str, target_parent: str) -> str:
    src_rel = src_slug.strip("/")
    src_path = os.path.join(proj_root, *src_rel.split("/"))
    if not os.path.isdir(src_path):
        raise FileNotFoundError(f"Project not found: {src_path}")

    child_name = os.path.basename(src_path)
    parent_name = sanitize_segment(target_parent)
    if not parent_name:
        raise ValueError("Invalid target parent folder name")

    parent_dir = os.path.join(proj_root, parent_name)
    os.makedirs(parent_dir, exist_ok=True)
    dst_rel = f"{parent_name}/{child_name}"
    dst_path = os.path.join(parent_dir, child_name)

    if os.path.abspath(src_path) == os.path.abspath(dst_path):
        clean_temp_dirs(dst_path)
        return dst_rel

    if os.path.exists(dst_path):
        raise FileExistsError(f"Destination already exists: {dst_path}")

    shutil.move(src_path, dst_path)
    clean_temp_dirs(dst_path)
    rows = sync_db_slug(studio_root, src_rel, dst_rel)
    print(f"Moved: {src_rel} -> {dst_rel} (db rows updated: {rows})")
    return dst_rel


def main() -> int:
    parser = argparse.ArgumentParser(description="Smart parent/child project organizer for studio/projects")
    parser.add_argument("--studio-root", default="", help="Path to gemini-tts-studio root")
    parser.add_argument("--resolve-path", action="store_true", help="Print target `<studio>/studio/projects/<parent>/<slug>` and ensure parent exists")
    parser.add_argument("--slug", default="", help="Project slug (or parent/slug)")
    parser.add_argument("--topic", default="", help="Topic text used for smart parent detection")
    parser.add_argument("--style", default="", help="Creative style used for smart parent detection")
    parser.add_argument("--parent", default="", help="Explicit parent folder override")
    parser.add_argument("--move", default="", help="Move a specific project slug into its detected or explicit parent")
    parser.add_argument("--auto", action="store_true", help="Auto-organize all flat projects at studio/projects root and clean tmp dirs")
    parser.add_argument("--clean-tmp", action="store_true", help="Clean all output/tmp* directories across all projects")
    args = parser.parse_args()

    studio_root = find_studio_root(args.studio_root)
    proj_root = os.path.join(studio_root, "studio", "projects")
    os.makedirs(proj_root, exist_ok=True)
    existing_parents = list_existing_parents(proj_root)

    if args.resolve_path:
        raw_slug = args.slug.strip("/")
        if "/" in raw_slug:
            parent, child = raw_slug.split("/", 1)
            parent = sanitize_segment(args.parent or parent)
            child = sanitize_segment(child)
        else:
            child = sanitize_segment(raw_slug)
            parent = sanitize_segment(args.parent) if args.parent else detect_parent(child, args.topic, args.style, "", existing_parents)
        target_parent_dir = os.path.join(proj_root, parent)
        os.makedirs(target_parent_dir, exist_ok=True)
        print(os.path.join(target_parent_dir, child))
        return 0

    if args.move:
        src_rel = args.move.strip("/")
        src_path = os.path.join(proj_root, *src_rel.split("/"))
        hints = read_project_hints(src_path) if os.path.isdir(src_path) else ""
        parent = sanitize_segment(args.parent) if args.parent else detect_parent(os.path.basename(src_rel), args.topic, args.style, hints, existing_parents)
        move_project(studio_root, proj_root, src_rel, parent)
        return 0

    if args.auto:
        for name in sorted(os.listdir(proj_root)):
            if name.startswith("."):
                continue
            full = os.path.join(proj_root, name)
            if os.path.isdir(full) and is_project_dir(full):
                hints = read_project_hints(full)
                parent = sanitize_segment(args.parent) if args.parent else detect_parent(name, "", "", hints, existing_parents)
                move_project(studio_root, proj_root, name, parent)
                if parent not in existing_parents:
                    existing_parents.append(parent)
        args.clean_tmp = True

    if args.clean_tmp:
        cleaned = 0
        for parent in list_existing_parents(proj_root):
            pdir = os.path.join(proj_root, parent)
            for child in os.listdir(pdir):
                cdir = os.path.join(pdir, child)
                if os.path.isdir(cdir):
                    for rm in clean_temp_dirs(cdir):
                        print(f"Cleaned: {rm}")
                        cleaned += 1
        if cleaned == 0:
            print("No leftover output/tmp* directories found.")

    return 0


if __name__ == "__main__":
    sys.exit(main())

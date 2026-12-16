#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SKILL_NAME="khmer-reel-video-studio"
SKILL_SRC="$ROOT_DIR/skills/$SKILL_NAME"
SKILL_MD="$SKILL_SRC/SKILL.md"

if [[ ! -f "$SKILL_MD" ]]; then
  echo "Error: $SKILL_MD not found." >&2
  exit 1
fi

usage() {
  cat <<'EOF'
Usage: ./install-skill.sh [option]

Options:
  (no args)   Copy skill folder into all detected local AI agent skill dirs
  --link      Symlink skill folder instead of copying (auto-updates on git pull)
  --clip      Copy SKILL.md to clipboard (for ChatGPT, Claude.ai, Gemini Web)
  --copy      Alias for --clip
  -h, --help  Show this help
EOF
}

copy_to_clipboard() {
  if command -v pbcopy >/dev/null 2>&1; then
    pbcopy < "$SKILL_MD"
    echo "Copied $SKILL_NAME/SKILL.md to clipboard (pbcopy)."
  elif command -v wl-copy >/dev/null 2>&1; then
    wl-copy < "$SKILL_MD"
    echo "Copied $SKILL_NAME/SKILL.md to clipboard (wl-copy)."
  elif command -v xclip >/dev/null 2>&1; then
    xclip -selection clipboard < "$SKILL_MD"
    echo "Copied $SKILL_NAME/SKILL.md to clipboard (xclip)."
  elif command -v xsel >/dev/null 2>&1; then
    xsel --clipboard --input < "$SKILL_MD"
    echo "Copied $SKILL_NAME/SKILL.md to clipboard (xsel)."
  else
    echo "No clipboard tool found (install pbcopy, wl-copy, xclip, or xsel)." >&2
    echo "Skill file path: $SKILL_MD" >&2
    exit 1
  fi
}

MODE="copy"
case "${1:-}" in
  "") ;;
  --link) MODE="link" ;;
  --clip|--copy) copy_to_clipboard; exit 0 ;;
  -h|--help) usage; exit 0 ;;
  *) echo "Unknown option: $1" >&2; usage >&2; exit 1 ;;
esac

CANDIDATES=(
  "$HOME/.agents/skills"
  "$HOME/.gemini/config/skills"
  "$HOME/.claude/skills"
  "$HOME/.codex/skills"
)

TARGETS=()
for dir in "${CANDIDATES[@]}"; do
  parent="$(dirname "$dir")"
  if [[ -d "$dir" || -d "$parent" ]]; then
    TARGETS+=("$dir")
  fi
done

if [[ ${#TARGETS[@]} -eq 0 ]]; then
  TARGETS=("$HOME/.agents/skills")
fi

for target_root in "${TARGETS[@]}"; do
  mkdir -p "$target_root"
  dest="$target_root/$SKILL_NAME"
  rm -rf "$dest"
  if [[ "$MODE" == "link" ]]; then
    ln -s "$SKILL_SRC" "$dest"
    echo "Linked: $dest -> $SKILL_SRC"
  else
    cp -R "$SKILL_SRC" "$dest"
    echo "Copied: $dest"
  fi
done

echo "Done! Invoke \$$SKILL_NAME in your agent, or run './install-skill.sh --clip' for Web Chatbots."

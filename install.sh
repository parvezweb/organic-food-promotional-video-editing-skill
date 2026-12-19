#!/bin/sh
# Installs the reference-video-editor skill for Claude Code and/or Google Antigravity (macOS / Linux).
#   sh install.sh [both|claude|antigravity]      or     sh install.sh workspace /path/to/project
set -e
src="$(cd "$(dirname "$0")" && pwd)/reference-video-editor"
[ -f "$src/SKILL.md" ] || { echo "reference-video-editor/SKILL.md not found"; exit 1; }
t="${1:-both}"
case "$t" in
  workspace) dests="$2/.agents/skills" ;;
  claude) dests="$HOME/.claude/skills" ;;
  antigravity) dests="$HOME/.gemini/config/skills $HOME/.gemini/antigravity-cli/skills $HOME/.gemini/antigravity/skills" ;;
  *) dests="$HOME/.claude/skills $HOME/.gemini/config/skills $HOME/.gemini/antigravity-cli/skills $HOME/.gemini/antigravity/skills" ;;
esac
for d in $dests; do mkdir -p "$d"; rm -rf "$d/reference-video-editor"; cp -R "$src" "$d/"; echo "installed: $d/reference-video-editor"; done
echo "Done. Restart Claude / Antigravity, open your footage folder and say: ভিডিও এডিটিং সেটআপ করো"

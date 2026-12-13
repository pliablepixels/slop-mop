#!/bin/sh
# Downloads the current skill files from GitHub into this directory, then
# rebuilds the output style if one is installed. Does not touch personal.md.
# All files download before any is replaced, so a failed download changes
# nothing. Restart Claude Code afterwards.
set -e
d=$(cd "$(dirname "$0")" && pwd)
base=${SLOP_MOP_URL:-https://raw.githubusercontent.com/pliablepixels/slop-mop/main/slop-mop}
files="SKILL.md install-style.sh update.sh"
tmp=$(mktemp -d "$d/.update.XXXXXX"); trap 'rm -rf "$tmp"' EXIT
for f in $files; do curl -fsSL "$base/$f" -o "$tmp/$f"; done
chmod +x "$tmp/install-style.sh" "$tmp/update.sh"
for f in $files; do mv "$tmp/$f" "$d/$f"; done
echo "Updated $d from $base."
if [ -f "$HOME/.claude/output-styles/slop-mop.md" ]; then sh "$d/install-style.sh"; else echo "Restart Claude Code."; fi

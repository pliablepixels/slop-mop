#!/bin/sh
# Downloads the current skill files from GitHub into this directory, then
# builds the output style. Does not touch personal.md.
# All files download before any is replaced, so a failed download changes
# nothing. Restart Claude Code afterwards.
set -e
d=$(cd "$(dirname "$0")" && pwd)
base=${SLOP_MOP_URL:-https://raw.githubusercontent.com/pliablepixels/slop-mop/main/slop-mop}
files="SKILL.md install-style.sh update.sh check.mjs gh-prose-gate.mjs"
tmp=$(mktemp -d "$d/.update.XXXXXX"); trap 'rm -rf "$tmp"' EXIT
for f in $files; do curl -fsSL "$base/$f" -o "$tmp/$f"; done
chmod +x "$tmp/install-style.sh" "$tmp/update.sh"
for f in $files; do mv "$tmp/$f" "$d/$f"; done
echo "Updated $d from $base."
sh "$d/install-style.sh"

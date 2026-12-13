#!/bin/sh
# Updates an old install from a local copy of the skill and checks the result.
set -e
root=$(cd "$(dirname "$0")/.." && pwd)
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
fail() { echo "FAIL: $1"; exit 1; }
mkdir "$tmp/install" "$tmp/home"
cp "$root/slop-mop/update.sh" "$tmp/install/"
echo old > "$tmp/install/SKILL.md"; echo mine > "$tmp/install/personal.md"
HOME="$tmp/home" SLOP_MOP_URL="file://$root/slop-mop" sh "$tmp/install/update.sh" > /dev/null
cmp -s "$root/slop-mop/SKILL.md" "$tmp/install/SKILL.md" || fail "SKILL.md not updated"
[ -x "$tmp/install/install-style.sh" ] || fail "install-style.sh missing or not executable"
[ "$(cat "$tmp/install/personal.md")" = mine ] || fail "personal.md changed"
[ -s "$tmp/home/.claude/output-styles/slop-mop.md" ] || fail "style not built"
grep -q '"outputStyle": "slop-mop"' "$tmp/home/.claude/settings.json" || fail "outputStyle not set"
echo old > "$tmp/install/SKILL.md"
HOME="$tmp/home" SLOP_MOP_URL="file://$tmp/nowhere" sh "$tmp/install/update.sh" > /dev/null 2>&1 && fail "bad source did not fail"
[ "$(cat "$tmp/install/SKILL.md")" = old ] || fail "failed download changed SKILL.md"
ls -A "$tmp/install" | grep -q '^\.update\.' && fail "temp directory left behind"
echo "ok"

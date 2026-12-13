#!/bin/sh
# Builds the output style from a fixture personal.md and checks what lands in it.
set -e
root=$(cd "$(dirname "$0")/.." && pwd)
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
cp "$root/slop-mop/SKILL.md" "$root/slop-mop/install-style.sh" "$tmp/"
cat > "$tmp/personal.md" <<'P'
# Personal rules

## Rules
- Uses em dashes. Example: "a - b". [overrides: No dashes]

## Samples
x

```
one two three four five
```

```
one two three
```
P
sh "$tmp/install-style.sh" "$tmp/out.md" > /dev/null
out="$tmp/out.md"
fail() { echo "FAIL: $1"; exit 1; }
head -1 "$out" | grep -qx -- '---' || fail "frontmatter"
grep -qx 'keep-coding-instructions: true' "$out" || fail "keep-coding-instructions"
grep -q '^\*\*No dashes\.\*\*' "$out" && fail "overridden rule kept"
grep -q '^\*\*No forced triads\.\*\*' "$out" || fail "rule after the dropped one lost"
grep -qx '## Voice' "$out" && fail "Voice section kept with personal.md"
grep -qx '## Four jobs' "$out" && fail "procedures kept"
grep -q '^\*\*No contractions\.\*\*' "$out" || fail "section F lost"
[ "$(grep -cx '## Rules' "$out")" = 2 ] || fail "template code block leaked into the style"
grep -q 'stay within their length (3 to 5 words)' "$out" || fail "sample word range"
printf '# Personal rules\n\n## Rules\n- Short.\n' > "$tmp/personal.md"; sh "$tmp/install-style.sh" "$out" > /dev/null
grep -q 'stay within their length unless' "$out" || fail "length wording without samples"
rm "$tmp/personal.md"; sh "$tmp/install-style.sh" "$out" > /dev/null
grep -qx '## Voice' "$out" || fail "Voice section dropped without personal.md"
grep -q '^\*\*No dashes\.\*\*' "$out" || fail "base rule dropped without personal.md"
# Without an output path, the script also sets outputStyle in the user settings.
h="$tmp/home"; s="$h/.claude/settings.json"
json() { if command -v python3 > /dev/null; then python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))[sys.argv[2]])' "$s" "$1"; else grep -q "\"$1\"" "$s" && echo "$2"; fi; }
HOME="$h" sh "$tmp/install-style.sh" > /dev/null
[ -s "$h/.claude/output-styles/slop-mop.md" ] || fail "default style path"
c="$h/.claude/CLAUDE.md"
[ "$(grep -c 'Use the slop-mop skill for all prose' "$c")" = 1 ] || fail "skill line not added to CLAUDE.md"
grep -q 'personal.md' "$c" && fail "import added without a personal.md"
echo '- Short.' > "$tmp/personal.md"; HOME="$h" sh "$tmp/install-style.sh" > /dev/null; rm "$tmp/personal.md"
[ "$(grep -c 'Use the slop-mop skill' "$c")" = 1 ] || fail "skill line added twice"
grep -qxF "My personal rules: @$tmp/personal.md" "$c" || fail "personal.md import not added"
printf 'mine\nThe `slop-mop` skill governs prose.\n' > "$c"; HOME="$h" sh "$tmp/install-style.sh" > /dev/null
[ "$(cat "$c")" = "$(printf 'mine\nThe `slop-mop` skill governs prose.')" ] || fail "CLAUDE.md with its own skill line changed"
[ "$(json outputStyle slop-mop)" = slop-mop ] || fail "settings.json not created with outputStyle"
for old in '{}' '{"model": "m"}' '{
  "model": "m",
  "hooks": {"a": [1]}
}'; do
  printf '%s\n' "$old" > "$s"; HOME="$h" sh "$tmp/install-style.sh" > /dev/null
  [ "$(json outputStyle slop-mop)" = slop-mop ] || fail "outputStyle not added to: $old"
  case $old in *model*) [ "$(json model m)" = m ] || fail "existing key lost from: $old";; esac
done
cp "$s" "$tmp/before"; HOME="$h" sh "$tmp/install-style.sh" > /dev/null
cmp -s "$s" "$tmp/before" || fail "second run changed settings.json"
echo '{"outputStyle": "other"}' > "$s"; HOME="$h" sh "$tmp/install-style.sh" > /dev/null
[ "$(json outputStyle other)" = other ] || fail "another outputStyle overwritten"
echo "ok"

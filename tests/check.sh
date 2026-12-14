#!/bin/sh
# check.mjs flags the countable misses and passes clean text.
set -e
root=$(cd "$(dirname "$0")/.." && pwd)
fail() { echo "FAIL: $1"; exit 1; }
run() { printf '%s' "$1" | node "$root/slop-mop/check.mjs"; }
out=$(run "We leverage it.") && fail "cut-list word passed"
echo "$out" | grep -q 'cut-list word "leverage"' || fail "cut-list word not named"
out=$(run "It works — mostly.") && fail "em dash passed"
long="one two three four five six seven eight nine ten one two three four five six seven eight nine ten one two three four five six seven eight nine ten one."
out=$(run "$long") && fail "31-word sentence passed"
run 'Short. The `leverage()` call stays (code is not prose), and so does https://x.io/robust.' > /dev/null || fail "code or URL flagged"
run "I fixed the bug in the parser - it was the cache." > /dev/null || fail "clean text flagged"
echo "ok"

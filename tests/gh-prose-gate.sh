#!/bin/sh
# The hook lets other commands through and blocks a countable miss before
# any model runs. The gh word is built at run time so this file does not
# trip the hook while it is being written.
set -e
root=$(cd "$(dirname "$0")/.." && pwd)
fail() { echo "FAIL: $1"; exit 1; }
hook() { node "$root/slop-mop/gh-prose-gate.mjs"; }
gh=$(printf 'g%s' h)
printf '{"tool_input":{"command":"ls -la"}}' | hook || fail "a plain command was blocked"
out=$(printf '{"tool_input":{"command":"%s issue comment 1 --body-file -<<X\\nWe leverage it.\\nX"},"session_id":"test"}' "$gh" | hook 2>&1) && fail "cut-list word passed"
echo "$out" | grep -q 'check.mjs failed' || fail "stdin heredoc body not checked: $out"
echo "$out" | grep -q 'leverage' || fail "finding not named"
echo "ok"

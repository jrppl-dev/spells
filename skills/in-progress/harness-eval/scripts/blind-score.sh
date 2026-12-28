#!/usr/bin/env bash
# Usage: blind-score.sh <run-dir>
# Scores only the code change, blind: a fresh repo at a random path holds the base history plus the change, staged and
# uncommitted, without the agent's notes, commit messages or transcript. The reviewer runs in --safe-mode (no user config).
# Absolute scores vary by a few points between two reviews of the same run; prefer pairwise.sh to compare variants.
set -euo pipefail

out=$(cd "${1:?run dir}" && pwd)
here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
. "$here/blind-lib.sh"
rubric=$here/../references/quality-rubric.md
expectations=$(task_expectations "$out")
blind_root=$(blind_root_of "$out")
blind=$blind_root/$(openssl rand -hex 6)
mkdir -p "$blind_root"

blind_repo "$out" "$blind"
echo "$blind" >"$out/blind-path.txt"
blind_isolation "$out/blind-isolation.json" "$blind" "$out"

prompt="You are a senior reviewer. $(cat "$rubric")

$expectations"
blind_claude "$blind" "$out/blind-isolation.json" "Read Grep Glob Bash(git diff *) Bash(git log *) Bash(git show *)" "$prompt" \
  >"$out/blind-transcript.json" 2>"$out/blind-stderr.log" || true
jq -r '.result // empty' "$out/blind-transcript.json" >"$out/blind-score.md"
grep -E '^`?SCORES ' "$out/blind-score.md" | tail -1 || { echo "no SCORES line; see $out/blind-score.md" >&2; exit 1; }

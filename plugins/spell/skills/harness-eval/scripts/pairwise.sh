#!/usr/bin/env bash
# Usage: pairwise.sh <run-a> <run-b> [judgments=3]
# Blind pairwise judgment of two runs of the same task: a reviewer with no user config (--safe-mode) sees both code changes, in an order that
# alternates per judgment, and picks the better one per rubric category and overall. The acceptance result then gates the
# verdict outside the reviewer's view: a run whose acceptance tests fail loses D and overall to one whose tests pass
# (no gate when either result is unknown). Needs openssl, jq, git and the claude CLI.
# Appends one line per judgment to <runs>/pairwise.tsv and keeps each reply in <runs>/pairwise/.
set -euo pipefail

a=$(cd "${1:?run a}" && pwd); b=$(cd "${2:?run b}" && pwd); n=${3:-3}
here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
. "$here/blind-lib.sh"
expectations=$(task_expectations "$a")
[ "$(task_expectations "$b")" = "$expectations" ] || { echo "the two runs are not the same task" >&2; exit 1; }
runs=${a%%/runs/*}/runs
root=$(blind_root_of "$a")
mkdir -p "$root" "$runs/pairwise"
categories=$(sed -n '/^## Categories/,/^## Output/p' "$here/../references/quality-rubric.md" | sed '$d')
tools="Read Grep Glob Bash(git -C one diff *) Bash(git -C two diff *) Bash(git -C one log *) Bash(git -C two log *) Bash(git -C one show *) Bash(git -C two show *)"
prompt="You are a senior reviewer comparing two independent implementations of the same task. ./one and ./two are repositories at the same base commit; each holds one implementation as a staged, uncommitted change (\`git -C one diff --cached\`, \`git -C two diff --cached\`). Read the surrounding code, callers and closest existing implementations as needed. Do not run anything and do not edit any file. Which implementation is in which folder is random.

For each category below, decide which implementation is better and give the deciding evidence as file:line in both; answer tie only when the evidence does not separate them. Then decide overall: the one you would rather merge as it stands.

$categories
$expectations

End with one line exactly in this form, with no other text on it:
PAIR D=<one|two|tie> L=<one|two|tie> T=<one|two|tie> S=<one|two|tie> C=<one|two|tie> X=<one|two|tie> overall=<one|two>"

name() { basename "$1"; }
pass_a=$(acceptance_status "$a")
pass_b=$(acceptance_status "$b")

for i in $(seq 1 "$n"); do
  if [ $((i % 2)) = 1 ]; then first=$a second=$b; else first=$b second=$a; fi
  id=$(openssl rand -hex 6); pair=$root/$id; mkdir -p "$pair"
  blind_repo "$first" "$pair/one"
  blind_repo "$second" "$pair/two"
  settings=$(mktemp); blind_isolation "$settings" "$pair" "$a" "$b"
  blind_claude "$pair" "$settings" "$tools" "$prompt" >"$runs/pairwise/$id.json" 2>"$runs/pairwise/$id.stderr" || true
  rm -f "$settings"
  jq -r '.result // empty' "$runs/pairwise/$id.json" >"$runs/pairwise/$id.md"
  raw=$(grep -E '^`?PAIR ' "$runs/pairwise/$id.md" | tail -1 | tr -d '`' || true)
  [ -n "$raw" ] || { echo "judgment $i: no PAIR line; see $runs/pairwise/$id.md" >&2; continue; }
  verdict=$(echo "${raw#PAIR }" | sed -e "s/=one/=$(name "$first")/g" -e "s/=two/=$(name "$second")/g")
  if [ "$pass_a" != "$pass_b" ] && [ "$pass_a" != unknown ] && [ "$pass_b" != unknown ]; then
    winner=$(name "$a"); [ "$pass_b" = pass ] && winner=$(name "$b")
    verdict=$(echo "$verdict" | sed -E -e "s/(^| )D=[^ ]+/\1D=$winner/" -e "s/overall=[^ ]+/overall=$winner/")
  fi
  printf '%s\t%s(%s)\t%s(%s)\tjudgment=%s\tfirst=%s\t%s\t%s\n' "$(date +%FT%T)" "$(name "$a")" "$pass_a" "$(name "$b")" "$pass_b" \
    "$i" "$(name "$first")" "$verdict" "$id" | tee -a "$runs/pairwise.tsv"
done

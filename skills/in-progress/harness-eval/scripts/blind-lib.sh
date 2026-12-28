# Shared by blind-score.sh and pairwise.sh. Source it; needs bash, git, jq and the claude CLI.

blind_root_of() { # run-dir -> the eval-blind folder next to the sandboxes
  local wt; wt=$(cd "$1/wt" && pwd -P)
  echo "$(dirname "$(dirname "$wt")")/eval-blind"
}

blind_repo() { # run-dir, dest: a fresh repo at dest holding the base history plus the run's code change, staged and uncommitted
  local wt start run
  run=$(cd "$1" && pwd); run=${run%/.s[0-9]*}
  if [ -e "$run/INVALID" ]; then echo "invalid run, not scored: $run ($(head -c 120 "$run/INVALID"))" >&2; return 1; fi
  wt=$(cd "$1/wt" && pwd -P); start=$(cat "$1/start.txt")
  git clone -q --shared --no-checkout "$wt" "$2"
  git -C "$2" checkout -q --detach "$start"
  git -C "$2" remote remove origin
  git -C "$2" for-each-ref --format='%(refname:short)' refs/heads | xargs -r git -C "$2" branch -D -q
  # diff.patch already leaves out the copied dependency folders; the agent's own notes are dropped here so the reviewer
  # sees only the code change.
  git -C "$2" apply --index --exclude=DESIGN.md --exclude=SELF_REVIEW.md --exclude=REVIEW.md --exclude=PLAN.md --exclude=NOTES.md "$1/diff.patch"
}

blind_isolation() { # json-out, allowed-dir, run-dir...: deny the sandboxes, run folders, extra private paths, histories and other blind copies
  local json=$1 allowed=$2 root d wt; shift 2
  local deny=("${CLAUDE_CONFIG_DIR:-$HOME/.claude}/projects" "${CODEX_HOME:-$HOME/.codex}/sessions")
  for d in ${EVAL_DENY:-}; do deny+=("$d"); done
  for d in "$@"; do wt=$(cd "$d/wt" && pwd -P); d=$(cd "$d" && pwd); deny+=("$(dirname "$wt")" "${d%%/runs/*}/runs"); done
  root=$(blind_root_of "$1")
  for d in "$root"/*/; do d=${d%/}; [ "$d" = "$allowed" ] || deny+=("$d"); done
  jq -n --args '{autoMemoryEnabled: false, permissions: {deny: [$ARGS.positional[] | "Read(/" + . + "/**)"] | unique}}' "${deny[@]}" >"$json"
}

task_expectations() { # run-dir (a run or a copy inside one) -> the task's expectations.md content; fails when it is missing
  local task dir f
  task=$(grep -o 'task=[^ ]*' "$1/config/version.txt" 2>/dev/null | cut -d= -f2 || true)
  dir=$(cd "$1" && pwd)
  f=${dir%%/runs/*}/tasks/$task/expectations.md
  [ -n "$task" ] && [ -f "$f" ] || { echo "no expectations.md for task '$task' (looked at $f)" >&2; return 1; }
  cat "$f"
}

acceptance_status() { # run-dir -> pass | fail | unknown
  # pass: exit 0. fail: non-zero exit and the log shows a test summary (EVAL_TEST_SUMMARY, an extended regex). Anything else
  # (no log, environment failure, killed run) is unknown, so a broken setup never counts as a failing implementation.
  local log=$1/acceptance.log rc pattern=${EVAL_TEST_SUMMARY:-'^Tests: [0-9]+|[0-9]+ (tests?|passed|failed)|FAILURES|^FAIL|^not ok'}
  rc=$(grep -o '^exit=[0-9]*' "$log" 2>/dev/null | tail -1 || true)
  if [ "$rc" = exit=0 ]; then echo pass
  elif [ -n "$rc" ] && grep -qE "$pattern" "$log"; then echo fail
  else echo unknown; fi
}

blind_claude() { # cwd, settings-json, allowed-tools, prompt -> transcript JSON on stdout; reviewer in --safe-mode
  (cd "$1" && CLAUDE_CODE_DISABLE_AUTO_MEMORY=1 CLAUDE_CONFIG_DIR=${CLAUDE_CONFIG_DIR:-$HOME/.claude} command claude -p "$4" \
    --safe-mode --model "${EVAL_MODEL:-sonnet}" --settings "$2" --no-session-persistence \
    --permission-mode default --allowedTools "$3" --output-format json </dev/null)
}

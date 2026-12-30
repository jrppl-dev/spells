#!/usr/bin/env bash
# Usage: run.sh <task-dir> <claude|codex>
# Runs one agent session on a task in an isolated copy of the repository and saves the diff, metrics and acceptance result.
# Env: EVAL_VARIANT=configured|native   configured = your normal setup (default); native = the tool with user config switched off
#      EVAL_MODEL (default sonnet)       EVAL_DRY_RUN=1 (skip the agent)     EVAL_SANDBOX (default: eval-sandbox next to the repo)
#      EVAL_CONFIG_FILES                 space-separated files or folders that make up the configuration under test; they are
#                                        copied into the run folder with their git commit, so the run can be attributed
#      EVAL_DENY                         extra absolute paths the agent must not read
# task.env sets: REPO, BASE, ACCEPT, ALLOWED_TOOLS, BUDGET_USD, TEST_CMD, COPY_DIRS, DENY_PATHS, DENY_TOOLS (array),
#      CLAUDE_CONFIG_DIR, CODEX_HOME (see the README).
set -euo pipefail

task_dir=$(cd "${1:?task dir}" && pwd)
tool=${2:?claude or codex}
variant=${EVAL_VARIANT:-configured}
model=${EVAL_MODEL:-sonnet}
case $variant in configured|native) ;; *) echo "EVAL_VARIANT must be configured or native" >&2; exit 2 ;; esac
# shellcheck source=/dev/null
. "$task_dir/task.env"
: "${REPO:?REPO missing in task.env}" "${BASE:?BASE missing in task.env}"
REPO=$(cd "$REPO" && pwd)

run_id=$(date +%Y%m%d-%H%M%S)-$$-$tool-$variant
out=$REPO/.scratch/eval/runs/$run_id
sandbox=${EVAL_SANDBOX:-$(dirname "$REPO")/eval-sandbox}   # a fixture in ~/.spellbook-auxiliary gets ~/.spellbook-auxiliary/eval-sandbox, which is not denied, unlike the clone
wt=$sandbox/$run_id
mkdir -p "$out/config" "$sandbox"
# Results hold project code and specs: keep them out of the repository's git status.
grep -qxF '.scratch/' "$REPO/.git/info/exclude" 2>/dev/null || echo '.scratch/' >>"$REPO/.git/info/exclude"

# Standalone repo holding only the history up to BASE: no other branches, tags or runs are reachable.
git clone -q --shared --no-checkout "$REPO" "$wt"
git -C "$wt" checkout -q -b eval "$BASE"
git -C "$wt" remote remove origin
git -C "$wt" tag -l | xargs -r git -C "$wt" tag -d >/dev/null
git -C "$wt" for-each-ref --format='%(refname:short)' refs/heads | grep -vx eval | xargs -r git -C "$wt" branch -D -q
ln -s "$wt" "$out/wt"
# Dependency folders are copied, never symlinked: tooling that resolves the project root from the real path would load REPO's code.
excludes=()
for d in ${COPY_DIRS:-}; do
  excludes+=(":!$d")
  [ -d "$REPO/$d" ] && { cp -cR "$REPO/$d" "$wt/$d" 2>/dev/null || cp -R "$REPO/$d" "$wt/$d"; }
done
# ACCEPT entries: GITREF:PATH, or file:SOURCE:PATH for tests written for the task (SOURCE is a file in the task dir).
for spec in ${ACCEPT:-}; do
  if [ "${spec%%:*}" = file ]; then
    rest=${spec#file:} src=${rest%%:*} path=${rest#*:}
    mkdir -p "$wt/$(dirname "$path")"
    cp "$task_dir/$src" "$wt/$path"
  else
    ref=${spec%%:*} path=${spec#*:}
    mkdir -p "$wt/$(dirname "$path")"
    git -C "$REPO" show "$ref:$path" >"$wt/$path"
  fi
done
git -C "$wt" add -A && git -C "$wt" -c user.name=eval -c user.email=eval@localhost commit -qm "eval: acceptance files" --allow-empty
start=$(git -C "$wt" rev-parse HEAD)

# Record the configuration under test, so a run can be tied to the exact rules it ran with.
cfg=${EVAL_CONFIG_FILES:-}
if [ -z "$cfg" ]; then
  for f in "${CLAUDE_CONFIG_DIR:-$HOME/.claude}/CLAUDE.md" "${CODEX_HOME:-$HOME/.codex}/AGENTS.md"; do [ -e "$f" ] && cfg="$cfg $f"; done
  # The standards and code-design-patterns skills are part of the configuration: record them too (plugin copies, resolved from this script's location).
  std=$(cd "$(dirname "$0")/../../../../bundles/frodo/skills/standards" 2>/dev/null && pwd) && cfg="$cfg $std"
  cdp=$(cd "$(dirname "$0")/../../../../bundles/frodo/skills/code-design-patterns" 2>/dev/null && pwd) && cfg="$cfg $cdp"
fi
{
  i=0
  for f in $cfg; do
    i=$((i + 1))
    [ -e "$f" ] || { echo "config_missing=$f"; continue; }
    cp -R "$f" "$out/config/$i-$(basename "$f")"
    dir=$([ -d "$f" ] && echo "$f" || dirname "$f")
    if commit=$(git -C "$dir" rev-parse HEAD 2>/dev/null); then
      echo "config=$f commit=$commit dirty_files=$(git -C "$dir" status --porcelain | wc -l | tr -d ' ')"
    else
      echo "config=$f sha256=$(cat "$f" 2>/dev/null | shasum -a 256 | cut -d' ' -f1)"
    fi
  done
  echo "task=$(basename "$task_dir") base=$BASE tool=$tool variant=$variant model=$model"
} >"$out/config/version.txt"

# Isolation: the agent must not see the solution, earlier runs, notes about this eval or any memory.
deny=("$REPO" "${CLAUDE_CONFIG_DIR:-$HOME/.claude}/projects" "${CODEX_HOME:-$HOME/.codex}/sessions")
for d in ${DENY_PATHS:-} ${EVAL_DENY:-}; do deny+=("$d"); done
for d in "$sandbox"/*/; do d=${d%/}; [ "$d" = "$wt" ] || deny+=("$d"); done
deny_tools=(${DENY_TOOLS[@]+"${DENY_TOOLS[@]}"})   # an array in task.env, e.g. DENY_TOOLS=("Bash(docker exec *)")
jq -n --args '{autoMemoryEnabled: false, permissions: {deny: ([$ARGS.positional[] | "Read(/" + . + "/**)"])}}' "${deny[@]}" >"$out/isolation.json"
if [ ${#deny_tools[@]} -gt 0 ]; then
  jq --args '.permissions.deny += $ARGS.positional' "${deny_tools[@]}" <"$out/isolation.json" >"$out/isolation.tmp" && mv "$out/isolation.tmp" "$out/isolation.json"
fi

prompt=$(cat "$task_dir/task.md")
[ "${EVAL_DRY_RUN:-0}" = 1 ] && tool=dry
case $tool in
  dry) echo "dry run: agent skipped" >"$out/transcript.log" ;;
  claude)
    mode_flag=(); [ "$variant" = native ] && mode_flag=(--safe-mode)
    (cd "$wt" && CLAUDE_CODE_DISABLE_AUTO_MEMORY=1 CLAUDE_CONFIG_DIR=${CLAUDE_CONFIG_DIR:-$HOME/.claude} command claude -p "$prompt" \
      ${mode_flag[@]+"${mode_flag[@]}"} --model "$model" --settings "$out/isolation.json" \
      --permission-mode acceptEdits --allowedTools "${ALLOWED_TOOLS:-Read Edit Write Grep Glob}" \
      ${BUDGET_USD:+--max-budget-usd "$BUDGET_USD"} --output-format json </dev/null) >"$out/transcript.json" 2>"$out/stderr.log" || true
    ;;
  codex)
    codex_exit=0
    native_flags=(); [ "$variant" = native ] && native_flags=(--ignore-user-config --ignore-rules)
    codex_deny=()
    for d in "${deny[@]}"; do codex_deny+=(--config "permissions.eval.filesystem.\"$d\"=\"deny\""); done
    CODEX_HOME=${CODEX_HOME:-$HOME/.codex} command codex exec ${native_flags[@]+"${native_flags[@]}"} --ephemeral \
      --config 'default_permissions="eval"' \
      --config 'permissions.eval.extends=":workspace"' \
      --config "projects.\"$wt\".trust_level=\"trusted\"" \
      "${codex_deny[@]}" \
      -C "$wt" \
      -o "$out/last-message.md" "$prompt" </dev/null >"$out/transcript.log" 2>&1 || codex_exit=$?
    ;;
  *) echo "unknown tool: $tool" >&2; exit 2 ;;
esac

git -C "$wt" add -A
git -C "$wt" diff --cached "$start" -- . ${excludes[@]+"${excludes[@]}"} >"$out/diff.patch"
git -C "$wt" log --oneline "$start"..HEAD >"$out/commits.txt"
echo "$start" >"$out/start.txt"

# Metrics and isolation audit (claude only).
proj=${CLAUDE_CONFIG_DIR:-$HOME/.claude}/projects/${wt//[^A-Za-z0-9]/-}
if [ "$tool" = claude ] && [ -s "$out/transcript.json" ]; then
  jq --arg v "$variant" --arg m "$model" '{variant: $v, model: $m, cost_usd: .total_cost_usd,
       duration_min: ((.duration_ms // 0) / 60000 | floor), turns: .num_turns, output_tokens: .usage.output_tokens,
       cost_by_model: (.modelUsage | map_values(.costUSD))}' "$out/transcript.json" >"$out/metrics.json" 2>/dev/null || true
  # Absolute paths under the home directory that the agent and its subagents touched outside its repo and the tool's plugin and skill folders.
  cat "$proj"/*.jsonl "$proj"/*/subagents/*.jsonl 2>/dev/null | grep -oE "$HOME/[A-Za-z0-9._/-]+" | sort -u \
    | grep -vE "^$wt(/|$)|^$HOME/\.claude(-[a-z]+)?/(plugins|skills)/${EVAL_AUDIT_ALLOW:+|$EVAL_AUDIT_ALLOW}" >"$out/audit-paths.txt" || true
fi
# Whether the agent loaded the standards skill. A run where it did not never saw those rules: score it separately or void it.
standards=no
case $tool in
  claude) grep -qsE '"skill":"([a-z-]+:)?standards"|standards/references/' "$proj"/*.jsonl "$proj"/*/subagents/*.jsonl && standards=yes ;;
  codex) grep -qE 'frodo:standards|standards/references/' "$out/transcript.log" 2>/dev/null && standards=yes ;;
esac
echo "standards_invoked=$standards" >"$out/standards.txt"
echo "standards_invoked=$standards" >>"$out/config/version.txt"
# A session that ended in an error (spend or rate limit, crash) did not do the task: mark it so no scorer compares it.
failure=
if [ "$tool" = claude ] && ! jq -e '.is_error == false' "$out/transcript.json" >/dev/null 2>&1; then
  failure=$(jq -r '.result // empty' "$out/transcript.json" 2>/dev/null || true)
  failure=${failure:-no transcript}
elif [ "$tool" = codex ] && { [ "$codex_exit" != 0 ] || [ ! -s "$out/last-message.md" ]; }; then
  failure="codex exit=$codex_exit: $(tail -n 3 "$out/transcript.log")"
fi
if [ -n "$failure" ]; then
  echo "$failure" >"$out/INVALID"
  echo "invalid run: $(head -c 200 "$out/INVALID"); see $out" >&2
  exit 3
fi
if [ -n "${TEST_CMD:-}" ]; then
  # Serialized: parallel runs may share one test database. flock (Linux) or lockf (macOS/BSD); without either, runs unlocked.
  lock="${TMPDIR:-/tmp}/eval-tests.lock"
  if command -v flock >/dev/null 2>&1; then locker=(flock "$lock")
  elif command -v lockf >/dev/null 2>&1; then locker=(lockf -k "$lock")
  else locker=(); fi
  # task.env is trusted code (sourced above). Its test command is saved with the run, so the results show exactly what ran.
  printf '%s\n' "$TEST_CMD" >"$out/test-cmd.sh"
  rc=0
  (cd "$wt" && export WT="$wt" TEST_CMD && ${locker[@]+"${locker[@]}"} sh "$out/test-cmd.sh") >"$out/acceptance.log" 2>&1 || rc=$?
  echo "exit=$rc" >>"$out/acceptance.log"
fi
echo "$out"

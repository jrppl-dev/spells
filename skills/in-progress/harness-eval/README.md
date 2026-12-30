# Harness eval tooling

Measures whether a change to an agent configuration (instruction files, skills, hooks, settings) improves the code the agent writes. Same task, same base commit, different configuration: compare the results blind.

Requires `bash`, `git`, `jq`, `openssl` and the `claude` CLI (the blind reviewers always use it); `codex` for Codex runs. Every run is a full agent session with real cost and time.

## Scripts (in `scripts/`)
- `run.sh <task-dir> <claude|codex>`: creates a standalone repo holding only the history up to the task's base commit, outside the target repo in `eval-sandbox/` next to it; adds the acceptance files; records the configuration under test; runs the agent headless; saves the diff and, if `TEST_CMD` is set, the acceptance result.
- `pairwise.sh <run-a> <run-b> [judgments=3]`: the preferred comparison. One reviewer sees both code changes in an alternating order and picks the better one per rubric category and overall. A run whose acceptance tests fail loses D and overall to one whose tests pass. Appends to `runs/pairwise.tsv`.
- `blind-score.sh <run-dir>`: scores one run's code change with `references/quality-rubric.md`. Absolute scores vary by up to 3 points between two reviews of the same run, so use it for a quick look, not for deciding.
- `blind-lib.sh`: shared helpers.

## Variants
- `EVAL_VARIANT=configured` (default) runs the tool with your normal configuration; `native` runs it with user config switched off (`--safe-mode` for Claude Code, `--ignore-user-config --ignore-rules` for Codex). To compare two versions of a rule, run `configured` before and after the change.
- `EVAL_MODEL` pins the model (default `sonnet`). Use the same model for every run you compare.
- `EVAL_CONFIG_FILES` lists the files or folders that make up the configuration under test (default: the Claude Code and Codex global instruction files that exist). They are copied to `config/` in the run folder with their git commit and a dirty-file count; commit a change before running, or the run cannot be attributed.

## Isolation
- Every run gets `isolation.json`: auto-memory off and Read deny rules (which also cover Grep and Glob) for the target repo, other sandboxes, Claude Code and Codex session histories, `DENY_PATHS` from `task.env` and `EVAL_DENY` (space-separated absolute paths). Add private folders there, such as other projects or personal notes.
- `audit-paths.txt` lists every absolute path under your home directory the Claude session touched outside the sandbox. It should be empty; `EVAL_AUDIT_ALLOW` is a regex for paths you accept.
- Dependency folders in `COPY_DIRS` are copied into the sandbox, never symlinked, because tooling that resolves the project root from the real path would load the target repo's code.
- A session that ends in an error (spend or rate limit, crash), or a Codex session without a final answer, gets an `INVALID` file and `run.sh` exits 3; the scorers refuse it.
- `TEST_CMD` runs after the agent, serialized with `flock` or `lockf` when one exists, and writes `acceptance.log`. `acceptance_status` reads it: pass on exit 0; fail only on a non-zero exit with a test summary in the log (`EVAL_TEST_SUMMARY` sets the regex); otherwise unknown, so a broken environment never counts as a failing implementation.
- `run.sh` adds `.scratch/` to the target repo's `.git/info/exclude`: results hold project code and specs and stay out of git.

## Task directory
`<repo>/.scratch/eval/tasks/<task-id>/` holds:
- `task.md`: the prompt the agent receives. State the required behaviour and the acceptance tests, never the design.
- `expectations.md`: required by the judges; see ADDING-TASKS.md.
- `task.env`: shell variables. `run.sh` loads this file as shell code and runs its `TEST_CMD` with your permissions, so use only tasks you wrote or have read
  - `REPO`: absolute path of the repository.
  - `BASE`: commit the sandbox starts from.
  - `ACCEPT`: space-separated `<ref>:<path>` or `file:<file in the task dir>:<path>` entries copied into the sandbox before the run (the acceptance tests).
  - `ALLOWED_TOOLS`: Claude Code `--allowedTools` value (default `Read Edit Write Grep Glob`).
  - `BUDGET_USD`: optional Claude Code spend cap per run.
  - `TEST_CMD`: optional command run in the sandbox after the agent; `$WT` is the sandbox path. A copy is saved as `test-cmd.sh` in the run folder.
  - `COPY_DIRS`: space-separated dependency folders to copy into the sandbox (for example `node_modules .venv vendor`).
  - `DENY_PATHS`: extra absolute paths the agent must not read.
  - `DENY_TOOLS`: a bash array of extra Claude Code permission rules to deny, for example `DENY_TOOLS=("Bash(docker exec *)")`.
  - `CLAUDE_CONFIG_DIR`, `CODEX_HOME`: the account to run under. Unset, each falls back to the value in the calling shell, then to `~/.claude` or `~/.codex`. A Claude Code session exports its own `CLAUDE_CONFIG_DIR` but not `CODEX_HOME`, so pin both to run every tool on one account.

## Run directory
`<repo>/.scratch/eval/runs/<timestamp>-<pid>-<tool>-<variant>/`: `wt` (link to the sandbox repo), `config/` (copy of the configuration files plus `version.txt`), `isolation.json`, `transcript.*`, `metrics.json`, `audit-paths.txt`, `standards.txt` (`standards_invoked=yes|no`: whether the agent loaded the `standards` skill), `diff.patch`, `start.txt`, `acceptance.log`, `blind-score.md`.

## Rules
- A run with `standards_invoked=no` never saw the standards: void it, or score it as its own group, when testing a change to those rules.
- Compare runs only across the same task and base commit and the same model.
- Remove a finished sandbox with `rm -rf` on the `wt` link target after judging. The sandbox shares objects with the target repo (`git clone --shared`), so keep the target repo's objects until the sandbox is gone.

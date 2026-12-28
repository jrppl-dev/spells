#!/usr/bin/env bash
# Continue a saved handoff in a fresh session, then close this session's terminal tab (the transcript stays on disk).
# Usage: continue.sh [--dry-run] [--no-close] [--account <a>] [--harness <h>] <claude|codex|cursor> <slug> [dir]
#        continue.sh --fresh [--dry-run] [--no-close] [--account <a>] [--harness <h>] <claude|codex|cursor> [dir]
# --fresh starts the session with no prompt and no handoff slug (for a switch made before any work was done).
# --account / --harness start the session through `spellbook <tool> --account <a> --harness <h>`. Each one left out comes
# from the calling session's spellbook runtime (CLAUDE_CONFIG_DIR or CODEX_HOME = <home>/runtime/<tool>/<a>/<h>).
# Launcher: Orca when running inside it (needs `orca` on PATH and ORCA_PANE_KEY set), else macOS Terminal.app or iTerm2.
# Anywhere else it prints the command to paste and exits 3. The close is scheduled after a short delay so the caller can
# still print its final message, and runs only after the launch succeeded.
set -u
dry=""; close=1; account=""; harness=""; fresh=""
while [ "${1:-}" = "--dry-run" ] || [ "${1:-}" = "--no-close" ] || [ "${1:-}" = "--fresh" ] || [ "${1:-}" = "--account" ] || [ "${1:-}" = "--harness" ]; do
  case "$1" in --dry-run) dry=1 ;; --fresh) fresh=1 ;; --no-close) close="" ;;
    --account) account=${2:-}; [ $# -ge 2 ] && shift ;; --harness) harness=${2:-}; [ $# -ge 2 ] && shift ;; esac; shift
done
for value in "$account" "$harness"; do
  case "$value" in "") ;; *[!a-z0-9_-]*|-*) echo "--account and --harness must be lowercase letters, digits, - and _" >&2; exit 2 ;; esac
done
provider=${1:-}
if [ -n "$fresh" ]; then slug=""; dir=${2:-$PWD}; else slug=${2:-}; dir=${3:-$PWD}; fi
case "$provider" in claude) bin=claude ;; codex) bin=codex ;; cursor) bin=cursor-agent ;;
  *) echo "provider must be claude, codex or cursor" >&2; exit 2 ;; esac
[ "$provider" != cursor ] || [ -z "$account$harness" ] || { echo "--account and --harness support claude and codex only" >&2; exit 2; }
[ -n "$fresh" ] || case "$slug" in ""|-*|*[!a-z0-9-]*) echo "slug must be lowercase letters, digits and hyphens" >&2; exit 2 ;; esac
[ -d "$dir" ] || { echo "no such directory: $dir" >&2; exit 2; }

# Keep the caller's spellbook selection: a plain `claude` / `codex` (and Orca's own launch) picks it by directory, not by
# the session that asked. Every CLAUDE_CONFIG_DIR / CODEX_HOME that is a spellbook runtime must agree; others are ignored
# (inside Orca a Claude session also inherits Orca's own CODEX_HOME).
runtimes="${AI_HOME:-$HOME/.spellbook}/runtime"
runtime_of() { # config dir -> "<account> <harness>" | nothing
  local rest=${1%/}
  case "$rest" in "$runtimes"/claude/*/*|"$runtimes"/codex/*/*) ;; *) return ;; esac
  rest=${rest#"$runtimes"/*/}
  case "$rest" in */*/*|-*|*/-*|*[!a-z0-9_/-]*) return ;; esac
  echo "${rest%/*} ${rest#*/}"
}
if [ "$provider" != cursor ]; then
  found=""; unknown_home=""
  for home in "${CLAUDE_CONFIG_DIR:-}" "${CODEX_HOME:-}"; do
    [ -n "$home" ] || continue
    selection=$(runtime_of "$home")
    [ -n "$selection" ] || { unknown_home=1; continue; }
    [ -z "$found" ] || [ "$found" = "$selection" ] \
      || { echo "CLAUDE_CONFIG_DIR and CODEX_HOME name different spellbook runtimes ($found, $selection); pass --account <a> --harness <h>" >&2; exit 2; }
    found=$selection
  done
  # A config dir that is set but not a spellbook runtime (another launcher's folder) must not fall back to a plain launch.
  [ -n "$found$account$harness" ] || [ -z "$unknown_home" ] \
    || { echo "this session's CLAUDE_CONFIG_DIR / CODEX_HOME is not a spellbook runtime; pass --account <a> --harness <h>" >&2; exit 2; }
  [ -n "$account" ] || account=${found% *}
  [ -n "$harness" ] || harness=${found#* }
fi
prompt=""; [ -n "$fresh" ] || prompt="resume $slug"
if [ -n "$account$harness" ]; then
  # Interactive shells define spellbook as a function; this bash script sees only PATH, so fall back to the engine.
  spellbook=$(command -v spellbook 2>/dev/null) || spellbook="${AI_HOME:-$HOME/.spellbook}/engine/spellbook"
  printf -v inner '%q %s' "$spellbook" "$provider"
  [ -z "$account" ] || printf -v inner '%s --account %q' "$inner" "$account"
  [ -z "$harness" ] || printf -v inner '%s --harness %q' "$inner" "$harness"
  [ -z "$prompt" ] || printf -v inner '%s %q' "$inner" "$prompt"
  printf -v manual 'cd %q && %s' "$dir" "$inner"
  [ -x "$spellbook" ] || { echo "spellbook is not installed; run later: $manual" >&2; exit 3; }
  # spellbook owns which harnesses exist and which tools each lists; a left-out flag falls back to <dir>'s selection.
  check=$(cd "$dir" && "$spellbook" runtime-dir "$provider" ${account:+--account "$account"} ${harness:+--harness "$harness"} 2>&1) \
    || { echo "$check" >&2; echo "cannot launch $provider with this selection; pass --harness <h> for one that lists $provider" >&2; exit 2; }
else
  printf -v manual 'cd %q && %s' "$dir" "$bin"
  [ -z "$prompt" ] || printf -v manual '%s %q' "$manual" "$prompt"
fi
command -v "$bin" >/dev/null 2>&1 || { [ -n "$dry" ] || { echo "$bin is not installed; run later: $manual" >&2; exit 3; }; }

# The terminal device of the session to close: the first ancestor process that has one.
own_tty() {
  local p=$$ t
  while [ "$p" -gt 1 ]; do
    t=$(ps -o tty= -p "$p" 2>/dev/null | tr -d ' ')
    case "$t" in ""|"?"|"??") ;; *) echo "/dev/$t"; return ;; esac
    p=$(ps -o ppid= -p "$p" 2>/dev/null | tr -d ' ')
  done
}
later() { [ -n "$dry" ] && { echo "[dry-run] would run in 4s: $*"; return; }; ( sleep 4; "$@" >/dev/null 2>&1 ) >/dev/null 2>&1 & }

if [ -n "${ORCA_PANE_KEY:-}" ] && command -v orca >/dev/null 2>&1; then
  mode=orca
  agent=$provider
  # Orca gives each terminal its own handle. `orca terminal show` without --terminal reports the focused terminal,
  # which may be another tab, so never use it to find the tab to close.
  own=${ORCA_TERMINAL_HANDLE:-}
  if [ -n "$account$harness" ]; then
    # orca agent launch cannot pass spellbook's flags, so open a terminal that runs spellbook.
    if [ -n "$dry" ]; then echo "[dry-run] orca terminal create --worktree path:$dir --command '$manual' --focus --json"
    else
      printf -v command 'zsh -ic %q' "$inner"
      out=$(orca terminal create --worktree "path:$dir" --title "$provider $account $harness" --command "$command" --focus --json 2>&1) \
        || { echo "orca launch failed: $out" >&2; echo "run manually: $manual" >&2; exit 4; }
    fi
  elif [ -n "$dry" ]; then echo "[dry-run] orca agent launch --agent $agent --worktree path:$dir ${prompt:+--prompt '$prompt'} --focus --json"
  else
    out=$(orca agent launch --agent "$agent" --worktree "path:$dir" ${prompt:+--prompt "$prompt"} --focus --json 2>&1) \
      || { echo "orca launch failed: $out" >&2; echo "run manually: $manual" >&2; exit 4; }
    [ -z "$prompt" ] || printf '%s\n' "$out" | grep -Eq 'journaled|handed-to-terminal' || { echo "orca did not confirm the prompt was delivered: $out" >&2; exit 4; }
  fi
  if [ -n "$close" ] && [ -n "$own" ]; then later orca terminal close --terminal "$own" --tab
  elif [ -n "$close" ]; then echo "could not identify this terminal; leaving it open" >&2; close=""; fi
elif [ "${TERM_PROGRAM:-}" = "Apple_Terminal" ] || [ "${TERM_PROGRAM:-}" = "iTerm.app" ] || [ "$(uname)" = "Darwin" ]; then
  # Any other macOS host (an IDE terminal such as a JetBrains IDE, VS Code, Ghostty) cannot be scripted to open a tab, and its
  # tab cannot be closed from outside: open the session in Terminal.app and leave this tab open.
  mode=${TERM_PROGRAM:-}
  case "$mode" in Apple_Terminal|iTerm.app) tty=$(own_tty) ;; *) mode=Apple_Terminal; tty=""; close=""; foreign=1 ;; esac
  if [ -n "$dry" ]; then echo "[dry-run] $mode: open tab running: $manual"
  elif [ "$mode" = "Apple_Terminal" ]; then
    osascript - "$manual" <<'AS' >/dev/null || { echo "Terminal launch failed; run manually: $manual" >&2; exit 4; }
on run argv
  tell application "Terminal"
    activate
    do script (item 1 of argv)
  end tell
end run
AS
  else
    osascript - "$manual" <<'AS' >/dev/null || { echo "iTerm launch failed; run manually: $manual" >&2; exit 4; }
on run argv
  tell application "iTerm2"
    activate
    tell (create window with default profile) to tell current session to write text (item 1 of argv)
  end tell
end run
AS
  fi
  if [ -n "$close" ] && [ -n "$tty" ]; then
    if [ "$mode" = "Apple_Terminal" ]; then
      later osascript -e 'on run argv
        tell application "Terminal" to repeat with w in windows
          repeat with t in tabs of w
            if tty of t is (item 1 of argv) then close t saving no
          end repeat
        end repeat
      end run' "$tty"
    else
      later osascript -e 'on run argv
        tell application "iTerm2" to repeat with w in windows
          repeat with s in sessions of (tabs of w)
            if tty of s is (item 1 of argv) then close s
          end repeat
        end repeat
      end run' "$tty"
    fi
  fi
else
  echo "No supported launcher here. Run in a new terminal: $manual"; exit 3
fi
echo "launched: $provider${account:+ ($account account)}${harness:+ ($harness harness)} via $mode${fresh:+, fresh start (no handoff)}${slug:+, slug $slug}${close:+; this tab closes in ~4s (transcript kept)}${foreign:+; opened in Terminal.app, this tab stays open (cannot be closed from outside)}"

#!/usr/bin/env bash
# Continue a saved handoff in a fresh session, then close this session's terminal tab (the transcript stays on disk).
# Usage: continue.sh [--dry-run] [--no-close] [--account <slug>] <claude|codex|cursor> <slug> [dir]
#        continue.sh --fresh [--dry-run] [--no-close] [--account <slug>] <claude|codex|cursor> [dir]
# --fresh starts the session with no prompt and no handoff slug (for a switch made before any work was done).
# --account <slug> starts the session on that account home through claude-as / codex-as (default: the calling session's account, from CLAUDE_CONFIG_DIR or CODEX_HOME).
# Launcher: Orca when running inside it (needs `orca` on PATH and ORCA_PANE_KEY set), else macOS Terminal.app or iTerm2.
# Anywhere else it prints the command to paste and exits 3. The close is scheduled after a short delay so the caller can
# still print its final message, and runs only after the launch succeeded.
set -u
dry=""; close=1; account=""; fresh=""
while [ "${1:-}" = "--dry-run" ] || [ "${1:-}" = "--no-close" ] || [ "${1:-}" = "--fresh" ] || [ "${1:-}" = "--account" ]; do
  case "$1" in --dry-run) dry=1 ;; --fresh) fresh=1 ;; --no-close) close="" ;; --account) account=${2:-}; [ $# -ge 2 ] && shift ;; esac; shift
done
case "$account" in "") ;; *[!a-z0-9_-]*|-*) echo "account slug must be lowercase letters, digits, - and _" >&2; exit 2 ;; esac
provider=${1:-}
if [ -n "$fresh" ]; then slug=""; dir=${2:-$PWD}; else slug=${2:-}; dir=${3:-$PWD}; fi

# Without --account, keep the caller's account: a plain `claude` / `codex` (and Orca's own launch) picks the account by
# directory or by Orca's switcher, not by the session that asked. Every set CLAUDE_CONFIG_DIR / CODEX_HOME that is one of
# our account homes must agree; others are ignored (inside Orca a Codex session also inherits Orca's CLAUDE_CONFIG_DIR).
account_of() { # config dir -> default | <slug> | nothing
  case "${1%/}" in
    "$HOME/.claude"|"$HOME/.codex") echo default ;;
    "$HOME"/.claude-*|"$HOME"/.codex-*) local s=${1%/}; s=${s#"$HOME"/.*-}; case "$s" in *[!a-z0-9_-]*|-*) ;; *) echo "$s" ;; esac ;;
  esac
}
if [ -z "$account" ] && { [ "$provider" = claude ] || [ "$provider" = codex ]; }; then
  for home in "${CLAUDE_CONFIG_DIR:-}" "${CODEX_HOME:-}"; do
    [ -z "$home" ] || profile_set=1
    found=$(account_of "$home")
    [ -n "$found" ] || continue
    [ -z "$account" ] || [ "$account" = "$found" ] || { echo "CLAUDE_CONFIG_DIR and CODEX_HOME name different accounts ($account, $found); pass --account <slug>" >&2; exit 2; }
    account=$found
  done
  # A config dir that is set but none of ours (another launcher's account folder) must not fall back to a plain launch.
  [ -n "$account" ] || [ -z "${profile_set:-}" ] \
    || { echo "this session's CLAUDE_CONFIG_DIR / CODEX_HOME is not ~/.claude, ~/.codex or ~/.<tool>-<slug>; pass --account <slug> (or default)" >&2; exit 2; }
  [ -z "$account" ] || [ "$account" = default ] || [ -d "$HOME/.$provider-$account" ] \
    || { echo "this session runs on account '$account', but $HOME/.$provider-$account does not exist; pass --account <slug> (or default)" >&2; exit 2; }
fi
case "$provider" in claude) bin=claude ;; codex) bin=codex ;; cursor) bin=cursor-agent ;;
  *) echo "provider must be claude, codex or cursor" >&2; exit 2 ;; esac
[ -n "$fresh" ] || case "$slug" in ""|-*|*[!a-z0-9-]*) echo "slug must be lowercase letters, digits and hyphens" >&2; exit 2 ;; esac
[ -d "$dir" ] || { echo "no such directory: $dir" >&2; exit 2; }
prompt=""; [ -n "$fresh" ] || prompt="resume $slug"
if [ -n "$account" ]; then
  case "$provider" in claude|codex) ;; *) echo "--account supports claude and codex only" >&2; exit 2 ;; esac
  # claude-as / codex-as are zsh functions from <home>/shell/account-profiles.zsh: run them through an interactive zsh.
  printf -v inner '%s-as %q' "$provider" "$account"
  [ -z "$prompt" ] || printf -v inner '%s %q' "$inner" "$prompt"
  printf -v manual 'cd %q && zsh -ic %q' "$dir" "$inner"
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
  if [ -n "$account" ]; then
    # orca agent launch cannot set CLAUDE_CONFIG_DIR / CODEX_HOME, so open a terminal that runs the account launcher.
    if [ -n "$dry" ]; then echo "[dry-run] orca terminal create --worktree path:$dir --command '$manual' --focus --json"
    else
      out=$(orca terminal create --worktree "path:$dir" --title "$provider $account" --command "zsh -ic $(printf %q "$inner")" --focus --json 2>&1) \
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
echo "launched: $provider${account:+ ($account account)} via $mode${fresh:+, fresh start (no handoff)}${slug:+, slug $slug}${close:+; this tab closes in ~4s (transcript kept)}${foreign:+; opened in Terminal.app, this tab stays open (cannot be closed from outside)}"

#!/bin/sh
# The tasks CLI's default lists folder matches the pane's (hooks/tasks.ts defaultListsFolder, pinned in hooks/tasks.test.ts):
# $SPELL_TASKS_DIR (else legacy $DEV_TASKS_DIR) wins, else $AI_HOME/state/tasks, else ~/.spellbook/state/tasks.
SRC=$(cd "$(dirname "$0")/.." && pwd -P); fail=0
T=$(cd "$(mktemp -d)" && pwd -P); trap 'rm -rf "$T"' EXIT
CLI=$SRC/plugins/spell-tasks/bin/tasks
check() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1 (got '$2', want '$3')"; fail=1; fi; }
check "AI_HOME set" "$(env -u SPELL_TASKS_DIR -u DEV_TASKS_DIR HOME="$T" AI_HOME="$T/ai" python3 "$CLI" path work)" "$T/ai/state/tasks/work.md"
check "AI_HOME unset" "$(env -u SPELL_TASKS_DIR -u DEV_TASKS_DIR -u AI_HOME HOME="$T" python3 "$CLI" path work)" "$T/.spellbook/state/tasks/work.md"
check "AI_HOME empty" "$(env -u SPELL_TASKS_DIR -u DEV_TASKS_DIR HOME="$T" AI_HOME= python3 "$CLI" path work)" "$T/.spellbook/state/tasks/work.md"
check "SPELL_TASKS_DIR wins" "$(env -u DEV_TASKS_DIR HOME="$T" AI_HOME="$T/ai" SPELL_TASKS_DIR="$T/lists" python3 "$CLI" path work)" "$T/lists/work.md"
check "legacy DEV_TASKS_DIR still read" "$(env -u SPELL_TASKS_DIR HOME="$T" AI_HOME="$T/ai" DEV_TASKS_DIR="$T/old" python3 "$CLI" path work)" "$T/old/work.md"
check "SPELL_TASKS_DIR beats DEV_TASKS_DIR" "$(HOME="$T" AI_HOME="$T/ai" SPELL_TASKS_DIR="$T/lists" DEV_TASKS_DIR="$T/old" python3 "$CLI" path work)" "$T/lists/work.md"
check "pane and CLI name the same default" "$(grep -c "'~/.spellbook'}/state/tasks" "$SRC/plugins/spell-tasks/hooks/tasks.ts")$(grep -c '"~/.spellbook").expanduser() / "state" / "tasks"' "$CLI")" "11"
exit $fail

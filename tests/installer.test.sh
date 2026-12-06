#!/usr/bin/env bash
# spells.py (spell:installer) against a temp repo whose bin/skills-sync is a stub that lists three spells and logs each run.
set -u
REPO="$(cd "$(dirname "$0")/.." && pwd)"; fail=0
R=$(mktemp -d); trap 'rm -rf "$R"' EXIT
mkdir -p "$R/bin" "$R/plugins/spell/skills" "$R/state"
cp -R "$REPO/plugins/spell/skills/installer" "$R/plugins/spell/skills/installer"
cat > "$R/bin/skills-sync" <<'STUB'
#!/usr/bin/env bash
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
echo "skills-sync ${1:-default}" >> "$ROOT/sync.log"
if [ "${1:-}" = "--list-json" ]; then
  off=$(python3 -c 'import json,sys; print(" ".join(json.load(open(sys.argv[1])).get("disabled", [])))' "$ROOT/state/spells.json" 2>/dev/null)
  python3 - "$off" <<'PY'
import json, sys
off = set(sys.argv[1].split())
rows = [("installer", True, False), ("recap", False, True), ("harness-eval", False, False)]
print(json.dumps([{"name": n, "enabled": n not in off or locked, "locked": locked, "model_invoked": m} for n, locked, m in rows]))
PY
fi
STUB
chmod +x "$R/bin/skills-sync"
SPELLS="$R/plugins/spell/skills/installer/scripts/spells.py"
# Each assertion runs inline; check records its exit status.
check() { if [ "$2" -eq 0 ]; then echo "ok   $1"; else echo "FAIL $1"; fail=1; fi; }
syncs() { grep -c "skills-sync default" "$R/sync.log" 2>/dev/null || echo 0; }

out=$(python3 "$SPELLS" list)
echo "$out" | grep -q "^recap  *on  *model-invoked" && echo "$out" | grep -q "^installer  *on  *locked, user-invoked"
check "list shows each spell, on/off, locked and invocation" $?

out=$(python3 "$SPELLS" set --disable recap harness-eval); code=$?
[ $code -eq 0 ] && [ "$(jq -c .disabled "$R/state/spells.json")" = '["harness-eval","recap"]' ] && [ "$(syncs)" = 1 ]
check "set --disable writes the state and runs skills-sync" $?
echo "$out" | grep -q "^off: harness-eval, recap"
check "set reports what changed" $?

out=$(python3 "$SPELLS" set --enable recap); code=$?
[ $code -eq 0 ] && [ "$(jq -c .disabled "$R/state/spells.json")" = '["harness-eval"]' ] && [ "$(syncs)" = 2 ]
check "set --enable removes it from the state" $?

out=$(python3 "$SPELLS" set --disable harness-eval); code=$?
[ $code -eq 0 ] && echo "$out" | grep -q "no change" && [ "$(syncs)" = 2 ]
check "no change: no write, no rebuild" $?

before=$(cat "$R/state/spells.json")
for bad in "--disable installer" "--disable nosuch" "--enable recap --disable recap"; do
  out=$(python3 "$SPELLS" set $bad 2>&1); code=$?
  [ $code -ne 0 ] && echo "$out" | grep -q "nothing changed" && [ "$before" = "$(cat "$R/state/spells.json")" ] && [ "$(syncs)" = 2 ]
  check "refused, state untouched: set $bad" $?
done
[ -z "$(ls -a "$R/state" | grep "^\.spells\.")" ]
check "no temp state files left" $?

printf '#!/usr/bin/env bash\nexit 1\n' > "$R/bin/fail-sync"; chmod +x "$R/bin/fail-sync"
cp "$R/bin/skills-sync" "$R/bin/ok-sync"
cat > "$R/bin/skills-sync" <<'STUB2'
#!/usr/bin/env bash
d="$(cd "$(dirname "$0")" && pwd)"
if [ "${1:-}" = "--list-json" ]; then exec "$d/ok-sync" "$@"; fi
exec "$d/fail-sync"
STUB2
out=$(python3 "$SPELLS" set --disable recap 2>&1); code=$?
[ $code -ne 0 ] && echo "$out" | grep -q "the choice is saved" && jq -e '.disabled | index("recap")' "$R/state/spells.json" >/dev/null
check "failed rebuild: non-zero, choice kept, says so" $?

SKILL="$REPO/plugins/spell/skills/installer/SKILL.md"
inject=$(sed -n 's/^!`\(.*\)`$/\1/p' "$SKILL")
[ "$(grep -c '^!`' "$SKILL")" = 1 ] && grep "^allowed-tools:" "$SKILL" | grep -qF "Bash($inject)" && [ "$(bash -c "$inject")" = "Claude Code" ]
check "SKILL.md has one host line, pre-approved in allowed-tools" $?
exit $fail

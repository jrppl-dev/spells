#!/usr/bin/env bash
# Validator tests: each case builds a temp repo copy with one fixture skill.
set -u
REPO="$(cd "$(dirname "$0")/.." && pwd)"; fail=0
# Isolate the external validator just as we isolate Codex below. On spellbook's
# PATH, `claude` is a launcher whose prepare step runs --claude-if-stale with
# our SKILLS_ROOT: --check would rebuild its own fixture before checking it.
# Actual Claude plugin validation is a separate integration check.
STUB_ROOT=$(mktemp -d)
trap 'rm -rf "$STUB_ROOT"' EXIT
cat > "$STUB_ROOT/claude" <<'STUB'
#!/bin/sh
[ "$#" -eq 3 ] && [ "$1 $2" = "plugin validate" ] && [ -d "$3" ]
STUB
chmod +x "$STUB_ROOT/claude"
export CLAUDE_BIN="$STUB_ROOT/claude"
run_case() { # $1=label $2=expected-exit $3=dir-name $4=SKILL.md content
  T=$(mktemp -d); cp -R "$REPO/.claude-plugin" "$REPO/.agents" "$T/"; mkdir -p "$T/plugins/spell/skills"
  cp -R "$REPO/plugins/spell/.claude-plugin" "$REPO/plugins/spell/.codex-plugin" "$T/plugins/spell/"; cp "$REPO/plugins/spell/plugin.json" "$T/plugins/spell/"
  if [ -n "$3" ]; then mkdir -p "$T/plugins/spell/skills/$3"; [ -n "$4" ] && printf '%s' "$4" > "$T/plugins/spell/skills/$3/SKILL.md"; fi
  out=$(SKILLS_ROOT="$T" CODEX_CACHE_DIR="$T/no-cache" "$REPO/bin/skills-sync" --check 2>&1); code=$?
  if [ "$code" = "$2" ]; then echo "ok   $1"; else echo "FAIL $1 (exit $code, want $2): $out"; fail=1; fi
  rm -rf "$T"
}
LONG=$(printf 'x%.0s' $(seq 1 1025))
run_case "valid skill"            0 good      $'---\nname: good\ndescription: Does good things.\n---\nBody\n'
run_case "spell: dir name ok"     0 good      $'---\nname: spell:good\ndescription: Does good things.\n---\nBody\n'
run_case "name != dir"            1 good      $'---\nname: other\ndescription: d\n---\n'
run_case "spell- prefix in source" 1 spell-good $'---\nname: spell-good\ndescription: d\n---\n'
run_case "unquoted colon in description" 1 bad $'---\nname: bad\ndescription: Lists items with status: pending and more.\n---\n'
run_case "description > 1024"     1 long      "---"$'\n'"name: long"$'\n'"description: $LONG"$'\n'"---"$'\n'
run_case "no frontmatter"         1 nofm      $'# just a heading\n'
run_case "dir without SKILL.md"   1 empty     ""
D250=$(printf 'y%.0s' $(seq 1 250))
run_case "cloud skill desc > 200" 1 handoff   "---"$'\n'"name: handoff"$'\n'"description: $D250"$'\n'"---"$'\n'
# T43: slash name + bare invoke contract in the real handoff skill
HO="$REPO/plugins/spell/skills/handoff/SKILL.md"
if grep -q '^name: spell:handoff$' "$HO" \
  && grep -q '## Invoke' "$HO" \
  && grep -q 'continue.sh --fresh' "$HO" \
  && grep -qE 'no slug and no other args|/spell:handoff alone' "$HO"; then
  echo "ok   handoff spell:handoff + bare --fresh contract"
else
  echo "FAIL handoff spell:handoff + bare --fresh contract"; fail=1
fi
# Sandbox: never touch the real ~/.agents/skills or Claude/Codex plugin caches
T=$(mktemp -d); cp -R "$REPO/.claude-plugin" "$REPO/.agents" "$REPO/plugins" "$T/"
export AGENTS_SKILLS_DIR="$T/agents-skills" CODEX_CACHE_DIR="$T/codex-cache"
# Stale Codex copy is reported by --check (plugin mode)
mkdir -p "$T/codex-cache/spell/spell/0.1.0/skills/spell-handoff"; echo old > "$T/codex-cache/spell/spell/0.1.0/skills/spell-handoff/SKILL.md"
out=$(SKILLS_ROOT="$T" "$REPO/bin/skills-sync" --check 2>&1)
echo "$out" | grep -q 'stale' && echo "ok   stale codex copy flagged" || { echo "FAIL stale codex copy flagged: $out"; fail=1; }
# CLI missing → non-zero, nothing built
out=$(SKILLS_ROOT="$T" CODEX_BIN=/nonexistent "$REPO/bin/skills-sync" 2>&1); code=$?
if [ $code -ne 0 ] && [ ! -e "$T/dist" ] && echo "$out" | grep -q "codex CLI not found"; then echo "ok   codex missing aborts"; else echo "FAIL codex missing aborts: $out"; fail=1; fi
# zip built + upload reminder until recorded
out=$(SKILLS_ROOT="$T" CODEX_BIN=true "$REPO/bin/skills-sync" 2>&1)
unzip -l "$T/dist/handoff.zip" 2>/dev/null | grep -q 'handoff/SKILL.md' && echo "$out" | grep -q 'upload' \
  && echo "ok   zip + reminder" || { echo "FAIL zip + reminder: $out"; fail=1; }
SKILLS_ROOT="$T" CODEX_BIN=true "$REPO/bin/skills-sync" --uploaded handoff >/dev/null 2>&1
out=$(SKILLS_ROOT="$T" CODEX_BIN=true "$REPO/bin/skills-sync" 2>&1)
if echo "$out" | grep -q 'Claude Code:' \
  && ! echo "$out" | grep -q 'handoff changed: upload' \
  && echo "$out" | grep -q 'autopilot changed: upload'; then
  echo "ok   handoff reminder clears independently"
else
  echo "FAIL reminder after --uploaded: $out"; fail=1
fi
# --uploaded records the BUILT zip, not later source edits
echo "edited after build" >> "$T/plugins/spell/skills/handoff/SKILL.md"
SKILLS_ROOT="$T" CODEX_BIN=true "$REPO/bin/skills-sync" --uploaded handoff >/dev/null 2>&1
out=$(SKILLS_ROOT="$T" CODEX_BIN=true "$REPO/bin/skills-sync" 2>&1)
echo "$out" | grep -q 'upload' && echo "ok   uploaded = built zip" || { echo "FAIL uploaded = built zip: $out"; fail=1; }
# --uploaded with unknown skill fails and writes no marker
SKILLS_ROOT="$T" "$REPO/bin/skills-sync" --uploaded nope >/dev/null 2>&1; code=$?
if [ $code -ne 0 ] && [ ! -e "$T/dist/.nope.uploaded" ]; then echo "ok   unknown --uploaded rejected"; else echo "FAIL unknown --uploaded rejected"; fail=1; fi
# fresh Codex copy is not flagged; missing copy is
# Codex copy is prefixed in folder and frontmatter; source may be bare or spell:<dir>
SKILLS_ROOT="$T" CODEX_BIN=true "$REPO/bin/skills-sync" >/dev/null 2>&1
if grep -q '^name: spell-handoff$' "$T/build/codex/spell/skills/spell-handoff/SKILL.md" 2>/dev/null \
  && grep -qE '^name: (spell:)?handoff$' "$T/plugins/spell/skills/handoff/SKILL.md" && [ ! -e "$T/build/codex/spell/skills/handoff" ]; then
  echo "ok   codex copy prefixed"; else echo "FAIL codex copy prefixed"; fail=1; fi
rm -rf "$T/codex-cache"; mkdir -p "$T/codex-cache/spell/spell/0.1.0"; cp -R "$T/build/codex/spell/skills" "$T/codex-cache/spell/spell/0.1.0/"
out=$(SKILLS_ROOT="$T" "$REPO/bin/skills-sync" --check 2>&1)
echo "$out" | grep -qE 'stale|missing' && { echo "FAIL fresh copy not flagged: $out"; fail=1; } || echo "ok   fresh copy not flagged"
rm -rf "$T/codex-cache"
out=$(SKILLS_ROOT="$T" "$REPO/bin/skills-sync" --check 2>&1)
echo "$out" | grep -q 'missing' && echo "ok   missing codex copy flagged" || { echo "FAIL missing codex copy flagged: $out"; fail=1; }
# invalid Codex manifest fails validation
echo '{broken' > "$T/plugins/spell/.codex-plugin/plugin.json"
SKILLS_ROOT="$T" "$REPO/bin/skills-sync" --check >/dev/null 2>&1 && { echo "FAIL bad codex manifest rejected"; fail=1; } || echo "ok   bad codex manifest rejected"
rm -rf "$T"
# --install (bootstrap on a fresh machine): no Python, so no PyYAML; builds and registers the Codex copy, no cloud zips
T=$(mktemp -d); cp -R "$REPO/.claude-plugin" "$REPO/.agents" "$REPO/plugins" "$T/"
printf '#!/bin/sh\necho "$*" >>"%s/codex-calls"\n' "$T" >"$T/codex"; chmod +x "$T/codex"
out=$(SKILLS_ROOT="$T" CODEX_BIN="$T/codex" PYTHON_BIN=/nonexistent/python3 PYENV_ROOT=/nonexistent "$REPO/bin/skills-sync" --install 2>&1); code=$?
if [ $code -eq 0 ] && [ -f "$T/build/codex/spell/skills/spell-handoff/SKILL.md" ] && grep -qx 'plugin add spell@spell' "$T/codex-calls" && [ ! -e "$T/dist" ]; then
  echo "ok   --install builds and registers without PyYAML or zips"; else echo "FAIL --install (exit $code): $out"; fail=1; fi
out=$(SKILLS_ROOT="$T" CODEX_BIN=/nonexistent "$REPO/bin/skills-sync" --install 2>&1); code=$?
[ $code -ne 0 ] && echo "$out" | grep -q "codex CLI not found" && echo "ok   --install without codex aborts" || { echo "FAIL --install without codex aborts: $out"; fail=1; }
# A symlinked skill folder is built by content; the rename never reaches the link target
L=$(mktemp -d); mkdir -p "$L/linked"; printf -- '---\nname: linked\ndescription: Linked skill.\n---\nBody\n' > "$L/linked/SKILL.md"
ln -s "$L/linked" "$T/plugins/spell/skills/linked"
SKILLS_ROOT="$T" CODEX_BIN=true "$REPO/bin/skills-sync" >/dev/null 2>&1
if [ -d "$T/build/codex/spell/skills/spell-linked" ] && [ ! -L "$T/build/codex/spell/skills/spell-linked" ] \
  && grep -q '^name: spell-linked$' "$T/build/codex/spell/skills/spell-linked/SKILL.md" && grep -q '^name: linked$' "$L/linked/SKILL.md"; then
  echo "ok   symlinked skill copied by content"; else echo "FAIL symlinked skill copied by content"; fail=1; fi
rm -rf "$L"
# A dangling skill symlink (its target cleaned away) is skipped: check passes, nothing is built for it
ln -s "$T/nowhere/gone" "$T/plugins/spell/skills/gone"
out=$(SKILLS_ROOT="$T" CODEX_BIN=true "$REPO/bin/skills-sync" 2>&1); code=$?
if [ $code -eq 0 ] && [ ! -e "$T/build/codex/spell/skills/spell-gone" ]; then echo "ok   dangling skill link skipped"; else echo "FAIL dangling skill link skipped (exit $code): $out"; fail=1; fi
rm -f "$T/plugins/spell/skills/gone"
# --- spell on/off: state/spells.json filters the Claude and Codex builds -----------------------
R=$(mktemp -d); cp -R "$REPO/.claude-plugin" "$REPO/.agents" "$R/"
# Copy only tracked plugin files, so machine-local spells linked into the checkout never reach the test
(cd "$REPO" && git ls-files -z plugins | tar --null -T - -cf -) | tar -xf - -C "$R"
mkdir -p "$R/state" "$R/linked-src/linked" "$R/stub"
printf -- '---\nname: linked\ndescription: Linked skill.\n---\nBody\n' > "$R/linked-src/linked/SKILL.md"
ln -s "$R/linked-src/linked" "$R/plugins/spell/skills/linked"
printf '#!/bin/sh\n[ "$1 $2" = "plugin validate" ] && exit 1\nexit 0\n' > "$R/stub/claude-fails"; chmod +x "$R/stub/claude-fails"
S() { SKILLS_ROOT="$R" CODEX_BIN=true AGENTS_SKILLS_DIR="$R/agents-skills" CODEX_CACHE_DIR="$R/codex-cache" "$REPO/bin/skills-sync" "$@"; }
CB="$R/build/claude/spell/skills"; XB="$R/build/codex/spell/skills"; STAMP="$R/build/claude/.built"
ok() { echo "ok   $1"; }; ko() { echo "FAIL $1${2:+: $2}"; fail=1; }
built_names() { ls "$CB" 2>/dev/null | tr '\n' ' '; }

out=$(S --list-json 2>&1); code=$?
if [ $code -eq 0 ] && printf '%s' "$out" | jq -e '(.[] | select(.name == "recap") | .enabled == true and .locked == false and .model_invoked == true) and (.[] | select(.name == "standards") | .locked == true) and (.[] | select(.name == "installer") | .locked == true and .model_invoked == false) and (.[] | select(.name == "linked") | .enabled == true)' >/dev/null; then ok "--list-json lists spells with their flags"; else ko "--list-json lists spells with their flags" "$out"; fi

printf '{"disabled":["recap","standards","nosuch"]}' > "$R/state/spells.json"
out=$(S 2>&1); code=$?
if [ $code -eq 0 ] && [ ! -e "$CB/recap" ] && [ -d "$CB/standards" ] && [ -d "$CB/installer" ] && [ ! -e "$XB/spell-recap" ] && [ -d "$XB/spell-standards" ]; then ok "disabled spell left out of both builds, locked one kept"; else ko "disabled spell left out of both builds, locked one kept" "$code $(built_names)"; fi
printf '%s' "$out" | grep -q "nosuch" && ok "unknown disabled name warns" || ko "unknown disabled name warns" "$out"
[ -d "$CB/linked" ] && [ ! -L "$CB/linked" ] && ok "linked spell copied into the Claude build by content" || ko "linked spell copied into the Claude build by content"
ls -a "$R/build/claude" | grep -q '^\.spell\.\(new\|old\)' && ko "no temp build folders left" || ok "no temp build folders left"

before=$(ls -ln "$STAMP"; built_names)
out=$(SKILLS_ROOT="$R" CLAUDE_BIN="$R/stub/claude-fails" CODEX_BIN=true AGENTS_SKILLS_DIR="$R/agents-skills" CODEX_CACHE_DIR="$R/codex-cache" "$REPO/bin/skills-sync" 2>&1); code=$?
[ $code -ne 0 ] && [ "$before" = "$(ls -ln "$STAMP"; built_names)" ] && printf '%s' "$out" | grep -q "nothing changed" && ok "failed validate keeps the old Claude build" || ko "failed validate keeps the old Claude build" "$out"

# Fixed past dates: sources and state at T1, the stamp at T2; each case moves one file to T3, then settles again.
settle() { find -L "$R/plugins" "$R/linked-src" "$R/state" -exec touch -t 202001010000 {} + 2>/dev/null; touch -t 202101010000 "$STAMP"; }
bump() { touch -t 202201010000 "$1"; }
settle
out=$(S --claude-if-stale 2>&1); code=$?
[ $code -eq 0 ] && [ -z "$out" ] && ok "fresh build: --claude-if-stale prints nothing" || ko "fresh build: --claude-if-stale prints nothing" "$out"
bump "$R/plugins/spell/skills/handoff/SKILL.md"
printf '%s' "$(S --check 2>&1)" | grep -q "Claude Code copy stale" && ok "--check flags a stale Claude build" || ko "--check flags a stale Claude build"
out=$(S --claude-if-stale 2>&1); code=$?
[ $code -eq 0 ] && printf '%s' "$out" | jq -e '.systemMessage | test("reload-plugins")' >/dev/null && ok "edited source: --claude-if-stale rebuilds and says so" || ko "edited source: --claude-if-stale rebuilds and says so" "$out"
settle; bump "$R/linked-src/linked/SKILL.md"
[ -n "$(S --claude-if-stale 2>&1)" ] && ok "edit inside a linked spell counts as stale" || ko "edit inside a linked spell counts as stale"
settle; bump "$R/state/spells.json"; before=$(ls -ln "$STAMP")
printf '%s' "$(S --check 2>&1)" | grep -q "Claude Code copy stale" && [ "$before" = "$(ls -ln "$STAMP")" ] && ok "--check: newer state is stale, nothing written" || ko "--check: newer state is stale, nothing written"
[ -n "$(S --claude-if-stale 2>&1)" ] && ok "newer state: --claude-if-stale rebuilds" || ko "newer state: --claude-if-stale rebuilds"
settle; rm -rf "$R/plugins/spell/skills/configs-snapshot"
printf '%s' "$(S --check 2>&1)" | grep -q "Claude Code copy stale" && ok "--check: changed skill set is stale" || ko "--check: changed skill set is stale"
[ -n "$(S --claude-if-stale 2>&1)" ] && [ ! -e "$CB/configs-snapshot" ] && ok "deleted skill: --claude-if-stale rebuilds without it" || ko "deleted skill: --claude-if-stale rebuilds without it"
settle; [ -z "$(S --claude-if-stale 2>&1)" ] && ok "settled again: no rebuild" || ko "settled again: no rebuild"

settle; bump "$R/plugins/spell/skills/handoff/SKILL.md"; mkdir "$R/build/claude/.lock"; before=$(ls -ln "$STAMP")
out=$(S --claude-if-stale 2>&1); code=$?
[ $code -eq 0 ] && [ -z "$out" ] && [ "$before" = "$(ls -ln "$STAMP")" ] && ok "lock held: --claude-if-stale skips quietly" || ko "lock held: --claude-if-stale skips quietly" "$out"
touch -t 202001010000 "$R/build/claude/.lock"; mkdir -p "$R/build/claude/.spell.new.leftover"
[ -n "$(S --claude-if-stale 2>&1)" ] && [ ! -e "$R/build/claude/.lock" ] && [ ! -e "$R/build/claude/.spell.new.leftover" ] && ok "stale lock and leftover temp folder cleared, then rebuilt" || ko "stale lock and leftover temp folder cleared, then rebuilt"

printf '{not json' > "$R/state/spells.json"; before=$(ls -ln "$STAMP"; built_names)
for mode in "" --check --list-json; do
  out=$(S $mode 2>&1); code=$?
  [ $code -ne 0 ] && printf '%s' "$out" | grep -q "state/spells.json" && [ "$before" = "$(ls -ln "$STAMP"; built_names)" ] && ok "bad state: '${mode:-default}' fails naming the file" || ko "bad state: '${mode:-default}' fails naming the file" "$out"
done
out=$(S --install 2>&1); code=$?
[ $code -eq 0 ] && [ -d "$CB/recap" ] && printf '%s' "$out" | grep -q "every spell" && ok "bad state: --install warns and builds every spell" || ko "bad state: --install warns and builds every spell" "$out"
out=$(S --claude 2>&1); code=$?
[ $code -eq 0 ] && [ -d "$CB/recap" ] && printf '%s' "$out" | grep -q "every spell" && ok "bad state: --claude warns and builds every spell" || ko "bad state: --claude warns and builds every spell" "$out"
printf '{"disabled":[]}' > "$R/state/spells.json"; rm -rf "$R/build/claude"
S --check >/dev/null 2>&1; [ ! -e "$R/build/claude" ] && ok "--check writes no Claude build" || ko "--check writes no Claude build"
printf '{not json' > "$R/state/spells.json"
rm -rf "$R/build/claude"
out=$(SKILLS_ROOT="$R" CLAUDE_BIN=/nonexistent CODEX_BIN=/nonexistent "$REPO/bin/skills-sync" --claude 2>&1); code=$?
[ $code -eq 0 ] && [ -d "$CB/handoff" ] && ok "--claude builds without any CLI" || ko "--claude builds without any CLI" "$out"
rm -rf "$R/build/claude"
out=$(S --claude-if-stale 2>&1); code=$?
[ $code -eq 0 ] && [ -d "$CB/recap" ] && printf '%s' "$out" | jq -e '.systemMessage | test("invalid spell state")' >/dev/null && ok "missing build, bad state: --claude-if-stale builds every spell" || ko "missing build, bad state: --claude-if-stale builds every spell" "$out"
rm -rf "$R/build/claude"; printf '{"disabled":["recap"]}' > "$R/state/spells.json"
out=$(SKILLS_ROOT="$R" CODEX_BIN=/nonexistent "$REPO/bin/skills-sync" --install 2>&1); code=$?
[ $code -ne 0 ] && [ -d "$CB/handoff" ] && [ ! -e "$CB/recap" ] && printf '%s' "$out" | grep -q "codex CLI not found" && ok "--install writes the Claude build before failing on codex" || ko "--install writes the Claude build before failing on codex" "$out"
rm -rf "$R"

rm -rf "$T"; unset AGENTS_SKILLS_DIR CODEX_CACHE_DIR
exit $fail

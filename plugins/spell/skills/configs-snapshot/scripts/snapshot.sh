#!/usr/bin/env bash
# snapshot.sh — copy Claude Code + Codex + ~/.spellbook config (and optional extra home items) into ~/.spellbook-backups/<slug|date>/
# Usage: snapshot.sh [slug]
#   no slug : ~/.spellbook-backups/YYYY-MM-DD/ (adds -HHMMSS if that date already exists; never overwrites)
#   slug    : ~/.spellbook-backups/<slug>/ (replaced atomically if it exists)
# SNAPSHOT_EXTRA: space-separated extra paths relative to $HOME to include (e.g. a shared rules folder).
# The snapshot mirrors $HOME, so copying its contents back into $HOME restores the state.
set -euo pipefail

HOME_DIR="${SNAPSHOT_HOME:-$HOME}"
DEST_ROOT="${SNAPSHOT_DEST:-$HOME_DIR/.spellbook-backups}"
slug="${1:-}"

if [ -n "$slug" ]; then
  case "$slug" in
    *[!A-Za-z0-9._-]*|.|..|.*) echo "invalid slug '$slug' (use letters, digits, . _ -; no leading dot)" >&2; exit 2 ;;
  esac
fi

ITEMS=(.claude.json .claude .codex .spellbook .agents)
# shellcheck disable=SC2206
ITEMS+=(${SNAPSHOT_EXTRA:-})

mkdir -p "$DEST_ROOT"; chmod 700 "$DEST_ROOT"
stage="$DEST_ROOT/.staging-$$"
trap 'rm -rf "$stage"' EXIT
mkdir "$stage"; chmod 700 "$stage"

present=(); missing=()
for i in "${ITEMS[@]}"; do
  if [ -e "$HOME_DIR/$i" ] || [ -L "$HOME_DIR/$i" ]; then present+=("$i"); else missing+=("$i"); fi
done
[ ${#present[@]} -gt 0 ] || { echo "nothing to back up under $HOME_DIR" >&2; exit 1; }

# Runtime state, caches, logs and downloaded binaries are excluded: they are not config and are rebuilt by the tools.
# Anchored patterns are relative to $HOME_DIR (the transfer root).
EXCLUDES=(
  --exclude='.DS_Store'
  --exclude='*.sock'
  --exclude='*.lock'
  --exclude='/.claude/projects/*/*.jsonl'
  --exclude='/.claude/sessions'
  --exclude='/.claude/session-env'
  --exclude='/.claude/shell-snapshots'
  --exclude='/.claude/file-history'
  --exclude='/.claude/cache'
  --exclude='/.claude/backups'
  --exclude='/.claude/jobs'
  --exclude='/.claude/daemon'
  --exclude='/.claude/daemon.*'
  --exclude='/.codex/packages'
  --exclude='/.codex/tmp'
  --exclude='/.codex/cache'
  --exclude='/.codex/sessions'
  --exclude='/.codex/archived_sessions'
  --exclude='/.codex/shell_snapshots'
  --exclude='/.codex/app-server-*'
  --exclude='/.codex/log'
  --exclude='/.codex/models_cache.json'
  --exclude='/.codex/*.sqlite'
  --exclude='/.codex/*.sqlite-shm'
  --exclude='/.codex/*.sqlite-wal'
)

( cd "$HOME_DIR" && rsync -aR "${EXCLUDES[@]}" "${present[@]}" "$stage/" )

if [ -n "$slug" ]; then
  name="$slug"
else
  name="$(date +%Y-%m-%d)"
  [ -e "$DEST_ROOT/$name" ] && name="$name-$(date +%H%M%S)"
fi
target="$DEST_ROOT/$name"

if [ -e "$target" ]; then
  old="$DEST_ROOT/.old-$$"
  mv "$target" "$old"
  mv "$stage" "$target"
  rm -rf "$old"
  action="replaced"
else
  mv "$stage" "$target"
  action="created"
fi

files=$(find "$target" -type f | wc -l | tr -d ' ')
size=$(du -sh "$target" | cut -f1)
echo "snapshot $action: $target ($files files, $size)"
echo "included: ${present[*]}"
[ ${#missing[@]} -eq 0 ] || echo "not found (skipped): ${missing[*]}"
echo "contains credentials (e.g. .codex/auth.json, .claude.json); folder is mode 700."

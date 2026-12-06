---
name: configs-snapshot
description: Back up Claude Code, Codex and ~/.spellbook configuration (plus optional extra folders in the home directory) into ~/.spellbook-backups/<slug-or-date>/ so it can be restored by copying the folder contents back into the home directory. Run only when explicitly invoked.
disable-model-invocation: true
---

# Config snapshot

Run the script in this skill's `scripts/` directory with the user's argument (if any) and report its output unchanged:

```sh
bash <this skill's directory>/scripts/snapshot.sh [slug]
```

Needs `bash` and `rsync`. To include extra folders from the home directory, set `SNAPSHOT_EXTRA` to space-separated paths relative to `$HOME`. `SNAPSHOT_DEST` changes the backup root. The backup root inside `~/.spellbook/state/` is excluded from its own snapshots.

- No slug: creates `~/.spellbook-backups/YYYY-MM-DD/`. If that date already exists, creates `YYYY-MM-DD-HHMMSS` instead. Never overwrites a dated snapshot.
- With a slug (for example `clean`): creates or atomically replaces `~/.spellbook-backups/<slug>/`.
- Slug allows letters, digits, `.`, `_`, `-`; no leading dot.

## What is copied

The snapshot mirrors `$HOME`: `.claude.json`, `.claude/`, `.codex/`, `.spellbook/`, `.agents/`, plus anything in `SNAPSHOT_EXTRA`. Missing items are skipped and reported.

Left out on purpose (runtime state, caches, logs, reinstallable binaries): Claude session transcripts (`projects/*/*.jsonl`), `sessions`, `shell-snapshots`, `file-history`, `cache`, `backups`, `jobs`, `daemon*`; Codex `packages`, `tmp`, `cache`, `sessions`, `archived_sessions`, `shell_snapshots`, `log`, `models_cache.json`, all `*.sqlite*` databases, `app-server-*`; `.DS_Store`, `*.lock`, `*.sock`.

## Restore

Restore only when the user asks. Do not run it yourself without explicit instruction.

Copy the contents of `~/.spellbook-backups/<name>/` over `$HOME`. To merge without deleting anything that is not in the snapshot:

```sh
rsync -a ~/.spellbook-backups/<name>/ ~/
```

Replacing a whole folder (for example by dragging it in a file manager) removes the items excluded above, such as sessions and databases. Prefer rsync, or quit Claude Code and Codex before replacing.

## Safety

- Snapshots can contain credentials (for example `.codex/auth.json`, `.claude.json`). The backup folder is mode 700. Never print file contents, never commit or upload the backup folder.
- The script only reads from the home directory; it writes only inside the backup root.
- Close Claude Code and Codex first for a fully consistent copy; open sessions may be mid-write.

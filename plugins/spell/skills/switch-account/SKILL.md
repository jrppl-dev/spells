---
name: switch-account
description: Switch work to another Claude Code or Codex account profile (for example to spend a different plan's tokens). Run only when explicitly invoked.
disable-model-invocation: true
---

# Switch account

An account is a home folder: `~/.claude-<slug>` for Claude Code, `~/.codex-<slug>` for Codex; the default home is `~/.claude` and `~/.codex`. The slug is the user's choice. A running session cannot change its own account (`CLAUDE_CONFIG_DIR` and `CODEX_HOME` are fixed at launch), so switching means saving the work and continuing in a new session on the target account.

Accounts are per tool: one slug may exist for Claude and not for Codex, or the reverse. Create nothing automatically for either tool.

`<home>` is `$AI_HOME` or `~/.spellbook`; `<skill>` is this skill's folder.

## Steps

1. **Resolve the request.** Take the tool (this session's own, unless the user names the other) and the slug from the arguments; ask for what is missing. `default` means the base folder.
2. **Inspect.** Run `python3 <skill>/scripts/accounts.py list`. Done when you know, for the target tool, whether the folder `~/.<tool>-<slug>` exists and whether it is registered.
3. **Missing folder.** Ask the user which it is: a typo (show the existing slugs for that tool and let them pick), or a new account to log in to. Only on "new account", give the user the login command to run themselves (interactive browser login, needs a `!` prefix in Claude Code):
   - Claude Code: `mkdir -p ~/.claude-<slug> && CLAUDE_CONFIG_DIR=~/.claude-<slug> claude auth login`
   - Codex: `mkdir -p ~/.codex-<slug> && CODEX_HOME=~/.codex-<slug> codex login`

   Stop until the user confirms the login finished and the folder exists. A slug that exists only for the other tool does not make this tool's folder: ask again for this tool, never copy or link credentials between tools.
4. **Register.** A target listed under `unregistered`: ask, then run `python3 <skill>/scripts/accounts.py register <tool> <slug>`. Registered accounts receive the shared settings, skills and hooks on every launch (`ai:sync`); an unregistered folder gets none of them. `default` is always synced.
5. **Checkpoint.** Decide whether this session holds work worth carrying over. An explicit `fresh` or `handoff` in the arguments wins. Otherwise it is **fresh** only when the switch is the session's first real request and nothing has happened yet: no task discussed, no files edited, no commands run for a task. Pre-existing uncommitted changes do not count. Any doubt means handoff.
   - **Fresh:** skip the handoff; step 6 starts a clean session.
   - **Handoff:** invoke spell:handoff with a slug that names the work in progress (do not ask), passing "save only" (step 6 launches, on the target account), so the new session resumes the same work. Done when the note is saved; if it fails, say so and ask before continuing.
6. **Launch.** Handoff: `bash <skill>/../handoff/scripts/continue.sh --account <slug> <tool> <handoff-slug> "$PWD"`. Fresh: `bash <skill>/../handoff/scripts/continue.sh --fresh --account <slug> <tool> "$PWD"`. It starts `claude-as <slug>` or `codex-as <slug>` (zsh functions from `<home>/shell/account-profiles.zsh`; they sync, refuse a missing folder and never create one), with the prompt `resume <handoff-slug>` (none when fresh), in a new Orca terminal beside this chat or a new macOS terminal window. Exit 3 or 4: print the command it shows for the user to run in a new terminal.
7. **Report** in one line: tool, slug, folder, handoff slug or "fresh, no handoff", where the new session runs. The current session stays on its old account; tell the user to close it once the new one has started.

## Guards

- Credentials stay in their account folder: never read, print, copy or link `auth.json`, keychain entries or tokens.
- The user runs every login themselves; do not run `auth login` or `codex login`.
- Never run the launcher for a slug whose folder step 2 did not confirm.

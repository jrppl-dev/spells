---
name: switch-account
description: Switch work to another Claude Code or Codex account profile (for example to spend a different plan's tokens). Run only when explicitly invoked.
disable-model-invocation: true
---

# Switch account

A spellbook account is a marked folder `<home>/runtime/<tool>/<account>/`; each harness the account has run is a folder beneath it (`…/<account>/<harness>/`), used as `CLAUDE_CONFIG_DIR` or `CODEX_HOME`. A running session cannot change its own account, so switching means saving the work and continuing in a new session through `spellbook <tool> --account <account> --harness <harness>`.

Accounts are per tool: one name may exist for Claude and not for Codex. Codex shares one login per account; Claude needs one login per harness of an account. Spellbook creates a missing account on its first launch, so a mistyped name silently becomes a new account: confirm the name first.

`<home>` is `$AI_HOME` or `~/.spellbook`; `<skill>` is this skill's folder.

## Steps

1. **Resolve the request.** Take the tool (this session's own, unless the user names the other), the target account and, optionally, the harness from the arguments; ask for a missing account. The harness defaults to this session's harness (`current` in step 2); when `current` is null (for example under Orca's own Codex home), ask for the harness.
2. **Inspect.** Run `python3 <skill>/scripts/accounts.py list`, then `python3 <skill>/scripts/accounts.py status <tool> <account> <harness>`. Done when you know the account's existing names and the status word: `ready`, `login` or `new`.
3. **New account.** Status `new`: ask the user whether it is a typo (show the existing accounts for that tool and let them pick) or a new account. Continue only on an explicit "new account" in this conversation. Never create a runtime folder yourself; spellbook creates and marks it on launch.
4. **Checkpoint.** Decide whether this session holds work worth carrying over. An explicit `fresh` or `handoff` in the arguments wins. Otherwise it is **fresh** only when the switch is the session's first real request and nothing has happened yet: no task discussed, no files edited, no commands run for a task. Pre-existing uncommitted changes do not count. Any doubt means handoff.
   - **Fresh:** skip the handoff; step 5 starts a clean session.
   - **Handoff:** invoke spell:handoff with a slug that names the work in progress (do not ask), passing "save only" (step 5 launches, on the target account), so the new session resumes the same work. Done when the note is saved; if it fails, say so and ask before continuing.
5. **Launch.** Status `ready` with a handoff: `bash <skill>/../handoff/scripts/continue.sh --account <account> --harness <harness> <tool> <handoff-slug> "$PWD"`. Fresh, or status `login` / `new`: `bash <skill>/../handoff/scripts/continue.sh --fresh --account <account> --harness <harness> <tool> "$PWD"`, because the first launch opens with a login and a prompt sent before it may be lost. Exit 2: relay its message (for example a harness that does not list this tool) and ask for another harness. Exit 3 or 4: print the command it shows for the user to run in a new terminal.
6. **Report** in one line: tool, account, harness, handoff slug or "fresh, no handoff", where the new session runs. Status `login` / `new` with a handoff: tell the user to log in in the new session, then type `resume <handoff-slug>`. The current session stays on its old account; tell the user to close it once the new one has started.

## Guards

- Credentials stay in their runtime folder: never read, print, copy or link `auth.json`, keychain entries or tokens.
- The user runs every login, inside the new session; do not run `auth login` or `codex login`.
- Never launch an account that `accounts.py list` did not show, unless the user confirmed in this conversation that it is new.
- Never create, rename or delete runtime folders by hand.

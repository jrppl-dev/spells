---
name: spell:handoff
description: >
  /spell:handoff alone: terminate + fresh session on this provider. With slug:
  save or resume ("/spell:handoff <slug> [claude|codex|cursor]", "resume <slug>")
  for a fresh session.
---

# Handoff

## Invoke

- **Bare** `/spell:handoff` or `spell:handoff` (no slug, no other args): do **not**
  ask for a slug. Pick provider = current session (`claude` if Claude Code,
  `codex` if Codex, `cursor` if Cursor agent). Run
  `bash <skill dir>/scripts/continue.sh --fresh <provider> "$PWD"`
  (same as switch-account fresh). Print the script's one-line result as the last
  message; the tab closes after success. Relay exit 3/4 as in Save step 11
  (print the command; close nothing).
- **With a slug** (`/spell:handoff <slug> …` or `resume <slug>`): save or resume
  as below. Existing save / resume / continue behavior is unchanged.

Saves and resumes compact session state so a fresh session can continue a
specific piece of work without re-deriving context, using the least text
needed to do it.

Each handoff is scoped to one slug (e.g. `billing-refactor`). Multiple
active handoffs can exist side by side — one file per slug. There is a
single note format.

## Storage

Use the first tier the current surface supports:

1. **Local files** (Claude Code, Codex, any surface that can write files):
   `<home>/state/handoff-notes/session-<slug>.md`, where `<home>` is `$AI_HOME`
   or `~/.spellbook` when it is unset. Create the folders if missing. One home folder
   keeps every skill's state in one place.
2. **Anything else** — including chat sandboxes whose files do not survive:
   - Save: reply with one line `Save to: handoff-notes/session-<slug>.md`, then the
     complete note (frontmatter + body) as one fenced `markdown` block. Nothing else.
   - Recover: if the note is not already in the conversation, ask the user to
     paste it and stop. Work only from what was pasted; never reconstruct
     missing state from memory or guesses.

Never say a note was saved unless the write actually succeeded.

## Save

1. If the user invoked this skill with **no slug and no other args** (including
   `/spell:handoff` alone), follow **Invoke → Bare**: run
   `bash <skill dir>/scripts/continue.sh --fresh <provider> "$PWD"` and stop —
   never ask for a slug, never infer one from the repo or folder. When a slug
   was given, normalize it: lowercase, hyphen-separated.
2. Tier 1: search the store for an existing note by, in order: exact
   `handoff_slug: <slug>` → filename `session-<slug>.md` → `aliases`. If
   found and it is this session's own note (this session saved or resumed
   it), update it in place. If it belongs to another session, keep that
   note intact and save under the first free `<slug>-2`, `<slug>-3`, …;
   use that slug from here on and name it in the reply.
3. Write `session-<slug>.md` using the Storage tier above.
4. Keep it fully self-contained — a fresh session must not need to open any
   other note first.
5. Target length 150-300 words, hard ceiling 500. This is a working note for
   resuming, not a log: cut anything that doesn't help the next session act.
6. If a repo is involved, run `git status --short` and record only the facts
   that matter for resuming (branch, dirty/untracked files) — not full diffs.
7. Redact before writing: never put API keys, tokens, passwords, connection
   strings or personal data in the note, including in pasted errors or
   commands. Replace each with `<redacted>`. The note persists on disk.
8. Reference, don't copy: for anything already captured elsewhere (specs,
   plans, ADRs, tickets, PRs, commits, diffs) write the path, URL or SHA
   instead of restating the content.
9. Arguments after the slug: `/spell:handoff <slug> [provider] [focus]`. If the word right after the slug is exactly
   `claude`, `codex` or `cursor` (any case), it is the provider that continues the work (step 11), not part of the
   focus. Any remaining text is the focus: what the next session will work on; tailor `## Next Steps` and
   `## Suggested Skills` to it. A word that merely starts like a provider name ("claude-code setup") is focus.
10. Tier 1 only, for Codex sessions: use the current session's Spellbook profile, not defaults based on the working directory. `CODEX_HOME` identifies the profile; verify its hook list with `<home>/engine/spellbook show <profile>`. When that profile lists `handoff-resume` and `<home>/catalog/hooks/handoff-resume/handoff-resume-hook.py` exists, run
    `python3 -I <home>/catalog/hooks/handoff-resume/handoff-resume-hook.py record --slug <slug> --path <note path> --cwd "$PWD"`
    so the next session started or cleared in this project loads the note once on its own. Skip the pointer record when the profile does not list `handoff-resume` or the script is absent. Keep the normal note and explicit resume step below.
11. Tier 1 only, continue: unless the user said "save only", use the provider from step 9 when one was given,
    otherwise ask which provider continues the work: `claude`, `codex` or `cursor` (or "none, save only").
    A provider named anywhere in the request also skips the question. Then run
    `bash <skill dir>/scripts/continue.sh [--account <a>] [--harness <h>] <provider> <slug> "$PWD"`.
    Run it on every handoff, even when an earlier run in this session was blocked or failed: hooks and guards change
    between calls, so only this run's result counts. The new session runs
    `spellbook <provider> --account <a> --harness <h>`; each flag left out comes from this session's spellbook runtime.
    Pass `--account` / `--harness` only when the caller named a target, or when the script exits 2 asking for one
    (for example, this session's harness does not list the target provider). It opens a new session that starts with
    `resume <slug>` (inside Orca through `orca agent launch`, otherwise in a new macOS Terminal or iTerm window; automatic launch needs Orca or macOS),
    and only after the launch succeeds schedules the close of this session's terminal tab a few seconds later.
    From an IDE terminal (JetBrains IDEs, VS Code) it opens Terminal.app and leaves this tab open, since an IDE tab cannot be
    scripted or closed from outside.
    The transcript stays on disk; nothing is deleted. Print the script's one-line result as your last message, with
    nothing after it, because the tab closes right away. Exit 3 (no supported launcher, or the provider's binary is
    missing) and exit 4 (launch failed) close nothing: relay the printed command so the user can start the session
    themselves. When the script is absent, tell the user to start a new session (or `/clear`) in the same
    directory and say `resume <slug>`.

Frontmatter:

```yaml
---
type: handoff
status: in-progress
created: YYYY-MM-DD
updated: YYYY-MM-DD
handoff_slug: my-slug
aliases: [my-slug]
---
```

Body — use only these sections, in this order:

- `# Handoff: <human title>`
- `## Goal` — one to two sentences: what this work is trying to achieve
- `## Current State` — where things stand right now, a few lines max
- `## Active Files` — specific paths currently being worked on, not the
   whole repo
- `## Changes Made` — what has actually been done so far, briefly
- `## Failed Attempts` — approaches already ruled out and why, so they
  aren't retried
- `## Next Steps` — the next action(s), most important first
- `## Suggested Skills` — skills the next session should load for these
  steps, by exact name

Section rules:

- Every section stays terse — bullets over prose, one line where possible.
- If a section is genuinely empty, keep the header and write "None yet".
- On update, overwrite sections in place with current state — do not append
  a new dated block, do not preserve superseded content "for history".

## Recover

1. No slug and no other args: same as **Invoke → Bare** (`continue.sh --fresh`);
   do not ask for a slug. Tier 2 with a slug but no note in the conversation:
   ask for the note and stop; otherwise go to step 3.
   With a slug: search exact `handoff_slug` first, then filename/alias match.
2. If more than one note plausibly matches the slug, don't guess — ask the
   user which one.
3. Summarize the note's state rather than dumping it raw.
4. Start from `## Next Steps`.
5. Verify any referenced code, files, or external state before acting on it
   — the note is a snapshot, not current ground truth.
6. A note that doesn't match this contract (old field names, extra
   sections) is stale — rewrite it into the current format on next save
   rather than working around it.

## Anti-patterns

- Keep one file per slug: update your own note in place; another session's
  note gets a suffixed slug, never an overwrite.
- Don't paste raw conversation history.
- Don't write secrets or personal data into a note, and don't duplicate
  content that a spec, ticket, ADR or commit already holds — link it.
- Don't let a note exceed its size budget "just in case" — trim, don't hedge.
- Don't trust file paths or line numbers in the note without re-checking
  them against the live repo.

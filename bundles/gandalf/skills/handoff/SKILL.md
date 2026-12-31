---
name: handoff
description: Save a short note so another session, in Claude Code or Codex, can continue this work, also on another account profile, or resume from one. Use for "handoff", "save a handoff", "handoff profile work" or "resume <slug>".
allowed-tools: mcp__gandalf__switch_profile
---

# Handoff

Notes live in `.handoffs/<slug>.md` at the project root, so both apps can read them. If the folder is missing, create it with a `.gitignore` containing only `*`, which keeps the notes out of Git.

## Save

1. Use the slug the user gave. Without one, make a short one from the goal and state it.
2. If that note exists and this session wrote or resumed it, replace its content. If it belongs to other work, use `<slug>-2`.
3. Write 150 to 300 words that a fresh session can follow alone, with these sections: Goal, Current state, Changes made, Failed attempts, Next steps, Suggested skills. Write "None" in an empty section.
4. Point to specs, plans, commits and diffs by path, URL or SHA. Replace secrets and personal data with `<redacted>`.
5. End by telling the user how to continue. With no profile and no other app named, on the default profile: open a new session in this folder and say `resume <slug>`. Otherwise follow Profiles.

## Resume

1. Read `.handoffs/<slug>.md`. Without a slug, list the notes; if there is more than one, ask which.
2. Check the files, branch and results it mentions, because the note is a snapshot.
3. Summarize where the work stands in a few lines, then continue from Next steps.

## Profiles

A profile is one signed-in account with its own config folder. `profile <name>` in the request picks it, and `default` is the one the app uses on its own (`~/.claude`, `~/.codex`). Slugs and profile names use only lowercase letters, digits and `-`. Without it, keep this session's profile, read from `CLAUDE_CONFIG_DIR` or `CODEX_HOME`. The app stays the same too, unless the user names the other one.

A running session keeps its account, so save the note first. Then continue in one of two ways.

**Same tab.** When the user asked for a profile in Claude Code and you have the tool `mcp__gandalf__switch_profile`, call it with the profile and the slug, then end the turn in one short line. It checks the profile itself. The new session opens in this tab when the turn ends, and this one closes after it. Its chat stays in its own profile. If the tool refuses, say why and give the command.

**Command.** In every other case, give one command to run in a terminal, from the project root. Without a note, leave out `"resume <slug>"`:

| App | `default` | Any other `<name>` |
|---|---|---|
| Claude Code | `env -u CLAUDE_CONFIG_DIR claude "resume <slug>"` | `CLAUDE_CONFIG_DIR="$HOME/.claude-<name>" claude "resume <slug>"` |
| Codex | `env -u CODEX_HOME codex "resume <slug>"` | `CODEX_HOME="$HOME/.codex-<name>" codex "resume <slug>"` |

- Before giving a command, check that the folder exists. If a profile is missing, list the `~/.claude-*` or `~/.codex-*` folders and ask: a mistyped name would start an empty profile. To create one, the user types `/gandalf:profile create <name>`, or `$gandalf:profile create <name>` in Codex; if the `profile` skill is already loaded, follow its `create` section instead.
- If this session's folder does not follow these names, use its full path in the command.
- Add that a profile that is not signed in asks for a login first, and that the user then says `resume <slug>` again.
- The user does any login. Folder names are all you need: leave the files inside a profile unread.

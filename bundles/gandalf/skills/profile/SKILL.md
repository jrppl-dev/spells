---
name: profile
description: Show, switch, create, lock or unlock the profile (account) that Claude Code or Codex uses, such as "work". Locking makes a folder always start with one profile.
argument-hint: "[<name> | create <name> | lock <name> [folder] | unlock [folder]]"
disable-model-invocation: true
allowed-tools: mcp__gandalf__switch_profile
---

# Profile

A profile is one account with its own sign-in, settings, plugins and chat history.

| Profile | Claude Code | Codex |
|---|---|---|
| `default` | `~/.claude` | `~/.codex` |
| any other | `~/.claude-<name>` | `~/.codex-<name>` |

Names use only lowercase letters, digits and `-`. Refuse anything else, because the name goes into shell commands.

An app picks its profile when it starts, so switching opens a new session.

## No argument: show

List the folder names only. Say which profile this session uses, from `CLAUDE_CONFIG_DIR` or `CODEX_HOME`: unset means `default`, and a folder outside the table above belongs to another tool. List the profiles that exist, and any lock on this folder.

## `<name>`: switch

Go straight to the `handoff` skill with `profile <name>`, without checking anything first. It saves a note and continues the work in the new profile. Skip the note, and switch without a slug, only in a session that has neither done nor resumed any work.

## `create <name>`: set up a new one

Follow [setup.md](setup.md) for the app this session runs in, unless the user names the other. If the profile is already complete, say so and stop.

## `lock <name> [folder]`: always start there

The folder is the current one unless given. The lock covers its subfolders, for both apps, in every new terminal session. It uses [direnv](https://direnv.net), which sets variables per folder.

1. Check that direnv is installed and hooked into the user's shell. If not, give the official install step and stop.
2. Look for a `.envrc` in the folder and its subfolders. direnv reads only the closest one, so one inside would hide this lock: tell the user which.
3. If a profile folder is missing for either app, follow [setup.md](setup.md) for it.
4. Show the change and wait for a yes. Add these lines to the folder's `.envrc`, keep what is already there, then run `direnv allow` on it:

   ```sh
   # spells profile lock
   export CLAUDE_CONFIG_DIR="${CLAUDE_CONFIG_DIR:-$HOME/.claude-<name>}"
   export CODEX_HOME="${CODEX_HOME:-$HOME/.codex-<name>}"
   ```

   A value that is already set wins, so another tool can still choose. If the folder is already locked, replace its lines. To lock to `default` inside a locked folder, add only the comment line: a closer `.envrc` is enough to hide the lock above it.
5. In a Git repository, keep `.envrc` out of commits through `.git/info/exclude`. If Git already tracks it, stop and ask first.
6. Check it in a new shell with both variables unset: they point to the profile inside the folder and stay unset outside. Tell the user to open a new terminal.

Apps that don't start from a terminal may ignore the lock.

## `unlock [folder]`

Show the lock's lines, then after a yes remove only those from `.envrc` and run `direnv allow` again. Delete the file if nothing is left. Keep the profile's folders: they hold its sign-in and chats.

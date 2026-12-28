# The old `spell` plugin

[← Back to the README](../README.md)

**No longer installed.** The [bundles](../README.md#what-you-get) replaced it. The files stay here for reference.

## Where its skills went

| Old skill | Now |
|---|---|
| `code-design-patterns`, `code-review`, `standards`, `systematic-debugging-extras` | `spells-dev` |
| `context`, `handoff`, `recap` | `spells-base` |
| `autopilot` | [Retired](../skills/deprecated/README.md) |
| `configs-snapshot`, `popular-skills`, `reload`, `switch-account` | Only here, in [`plugins/spell/skills/`](../plugins/spell/skills) |

The `handoff` in `spells-base` is a new, simpler one. It saves a note and does not close or open sessions.

## The panes

Four side panels for Claude Code. No catalog offers them, but you can try one from a checkout:

```sh
claude --plugin-dir plugins/spell-tasks
```

| Pane | Shows |
|---|---|
| [spell-tasks](../plugins/spell-tasks/README.md) | Task lists you tick off beside the chat |
| [spell-agents-panel](../plugins/spell-agents-panel/README.md) | Installed agents and where they come from |
| [spell-skills-panel](../plugins/spell-skills-panel/README.md) | Installed skills and where they come from |
| [spell-instructions-panel](../plugins/spell-instructions-panel/README.md) | What fills the context |

## Building it

`bin/skills-sync` checks the skills in `plugins/spell/` and builds a copy for each app in `build/`.

| Command | Does |
|---|---|
| `bin/skills-sync --check` | Checks only, changes nothing. Needs PyYAML and the `claude` command |
| `bin/skills-sync --claude` | Builds the Claude Code copy |
| `bin/skills-sync --list-json` | Lists the skills and which are on |

Run without options, it also tries to install the Codex copy. That step fails, because the catalogs no longer offer `spell`.

- **Turn a skill off:** list it in `state/spells.json`, such as `{"disabled": ["recap"]}`. `standards` and `code-design-patterns` always stay on.
- **Skills for one computer only:** keep them in `local/<name>/` and link them into `plugins/spell/skills/`. Git ignores `local/`; add the link to `.git/info/exclude` yourself.

- **Where they write:** under `$AI_HOME` (default `~/.spellbook`). `configs-snapshot` also writes to `~/.spellbook-backups/`.

Tests: `tests/skills-sync.test.sh` and `tests/spell-tasks-default.test.sh`.

# Side panels

[← Back to the README](../README.md)

Four side panels for Claude Code. **They are not installed**, but you can try one from a checkout:

```sh
claude --plugin-dir plugins/spell-tasks
```

| Panel | Shows |
|---|---|
| [spell-tasks](../plugins/spell-tasks/README.md) | Task lists you tick off beside the chat |
| [spell-agents-panel](../plugins/spell-agents-panel/README.md) | Installed agents and where they come from |
| [spell-skills-panel](../plugins/spell-skills-panel/README.md) | Installed skills and where they come from |
| [spell-instructions-panel](../plugins/spell-instructions-panel/README.md) | What fills the context |

`spell-tasks` keeps its lists under `$AI_HOME`, or `~/.spellbook` when that is not set. Its extra test is `tests/spell-tasks-default.test.sh`.

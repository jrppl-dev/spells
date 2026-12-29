---
name: ghost
description: Turn ghost mode on or off on this computer. When on, commits and pull requests carry no Claude, Codex or other AI signature.
argument-hint: "[on | off]"
disable-model-invocation: true
---

# Ghost

Ghost mode is on when the file `~/.config/spells/ghost` exists. It belongs to this computer and covers every project and profile, in Claude Code and Codex. Never put it in a repository.

- **No argument:** say whether it is on.
- **`on`:** create the empty file, and its folder if needed. Then read [rules.md](rules.md) and follow it from now on in this session.
- **`off`:** delete that file only. Stop following those rules in this session.

After a change, check that the file is there or gone, and report the result. New sessions follow it by themselves. Sessions already open need a restart. Cloud sessions run on another computer, so they never see it.

# In progress

Skills still being worked on. No bundle ships them, so installing Spells doesn't install these. When one is ready, move it to a bundle's `skills/` folder and follow [Release a change](../../CONTRIBUTING.md#release-a-change).

To try one in Claude Code, copy its folder into a test project's `.claude/skills/`.

- **[harness-eval](./harness-eval/SKILL.md)**: Measure whether an instruction, skill or hook change makes agents write better code. Its scripts read the `standards` skills in this repository, so run them from a checkout.
- **[harness-tokens](./harness-tokens/SKILL.md)**: Report boot tokens and per-turn context growth with and without your configuration.

# Set up a profile

For a profile folder that is missing, or has no `spells-base`. The names are in [SKILL.md](SKILL.md).

Show the exact changes and wait for a yes before making them.

1. Create the missing folder with mode 700. Codex requires it to exist.
2. Install `spells-base` with the commands from the Spells README, with the profile's `CLAUDE_CONFIG_DIR` or `CODEX_HOME` in front of each one. This brings the shared rules, the skills and, in Claude Code, the status line.
3. Compare the default profile's settings with the new one's. List the names of the settings that differ, without values, and copy only those the user picks. Back up the file before changing it. Never copy sign-ins, tokens, `env` values or chat history.
4. The user signs in when the new session opens. In Codex they also type `/hooks` and approve the `spells-base` hooks. Never read, copy or print credentials.

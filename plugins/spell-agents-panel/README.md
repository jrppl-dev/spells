# spell-agents-panel

> **Not installed.** This pane belongs to the [old `spell` plugin](../../docs/old-spell-plugin.md), and no catalog offers it.

A Claude Code pane that lists your agents. To try it, run `claude --plugin-dir plugins/spell-agents-panel` from a checkout, then `/spell-agents-panel`.

Discovers user agents and plugin registries from the active `CLAUDE_CONFIG_DIR`; project `.claude/agents` and project settings retain their normal scope. An unset runtime directory produces an explicit error. Shows descriptions, provenance, paths, shadowing and invalid metadata. Search, navigation, pins and Use remain; Use only drafts a delegation for review. No uninstall actions.

Only pin identifiers persist in the plugin store. No prompt text is stored. No network requests; the optional iTerm background probe uses osascript only when the pane command is run. Drafted names have line breaks removed and are capped at 80 characters.

Run `claude plugin validate plugins/spell-agents-panel` and `claude plugin test plugins/spell-agents-panel` from the repository root.

Upgrading from the former plugin name starts a new plugin-scoped store; pinned items must be pinned again. The store API only exposes the current plugin namespace, so this rename does not migrate the old pinned list.

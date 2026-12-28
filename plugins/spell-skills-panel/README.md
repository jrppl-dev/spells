# spell-skills-panel

> **Not installed.** This pane belongs to the [old `spell` plugin](../../docs/old-spell-plugin.md), and no catalog offers it.

A Claude Code pane that lists your skills. To try it, run `claude --plugin-dir plugins/spell-skills-panel` from a checkout, then `/spell-skills-panel`.

Discovers user skills and plugin registries from the active `CLAUDE_CONFIG_DIR`; project `.claude/skills` and project settings retain their normal scope. An unset runtime directory produces an explicit error. Shows descriptions, provenance and repository metadata. Search, navigation, pins and Use remain; Use only drafts an invocation for review. No uninstall actions or GitHub star fetch/cache. Open GitHub launches the public source URL only when clicked.

Only pin identifiers persist in the plugin store. No prompt text is stored. No background network requests; the optional iTerm background probe uses osascript only when the pane command is run. Drafted names have line breaks removed and are capped at 80 characters.

Run `claude plugin validate plugins/spell-skills-panel` and `claude plugin test plugins/spell-skills-panel` from the repository root.

Upgrading from the former plugin name starts a new plugin-scoped store; pinned items must be pinned again. The store API only exposes the current plugin namespace, so this rename does not migrate the old pinned list.

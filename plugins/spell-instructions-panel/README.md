# spell-instructions-panel

> **Not installed.** This pane belongs to the [old `spell` plugin](../../docs/old-spell-plugin.md), and no catalog offers it.

A Claude Code pane that shows what fills the context. To try it, run `claude --plugin-dir plugins/spell-instructions-panel` from a checkout, then `/spell-instructions-panel [on|off]` (no argument toggles).

Observes hook results and context attachments without changing them. Observation failures are swallowed so the original downstream result always passes through. Displays character counts, hook delivery counts, dropped attachments, system section sizes, instruction file paths, skill use and token estimates. Full token breakdown runs only when requested and may call the host token API.

The current spellbook boot hook reports `hookSpecificOutput.additionalContext`, containing rule sections and possible budget/trust notices. It supplies no bundle digest or disk preflight. This panel measures observed SessionStart delivery; it does not rerun the boot hook or claim disk parity. Prompt/hook previews and old bundle parsing have been removed.

Records contain metadata only, live in session memory and are bounded to 100 prompts. Only the on/off preference persists; no prompt text is written to disk. No subprocesses or network requests by this plugin itself.

Run `claude plugin validate plugins/spell-instructions-panel` and `claude plugin test plugins/spell-instructions-panel` from the repository root.

Upgrading from the former plugin name starts a new plugin-scoped store; run `/spell-instructions-panel on` to enable diagnostics again.

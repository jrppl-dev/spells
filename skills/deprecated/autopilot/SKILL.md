---
name: autopilot
description: >-
  Keep an active task moving in autopilot mode when the user explicitly enables it, and hand off at agent-visible context or quota limits. Not for creating or discussing this skill.
---

# Autopilot

Autopilot keeps one user-requested task moving and manages its session handoffs. It is opt-in and task-scoped. A request to create, edit, or explain this skill does not enable autopilot for that work.

## Run the task

- Continue the active task without routine check-ins. Ask only when a missing decision changes scope, cost, data, security, or external state, and follow all existing approval rules.
- At each user turn, inspect context and quota signals supplied in model-visible messages or by a supported tool. A terminal status line or other UI visible only to the user is not an agent-visible signal.
- Use the configured handoff threshold when the runtime exposes it. On a Spellbook install, read `HANDOFF_AT` and `HANDOFF_WARN` from `$AI_HOME/catalog/statusline/default/statusline.sh` (or `~/.spellbook/catalog/statusline/default/statusline.sh` when `AI_HOME` is unset); example defaults are 150,000 and 100,000 tokens; set your own in that file. Prepare the handoff at the warning threshold. Trigger it at `HANDOFF_AT`, at 90% of the model context window, or when the platform says the session may be cut off, whichever comes first.
- Treat a quota as nearly exhausted when a visible five-hour or weekly limit is at least 90% used, or when the platform gives an earlier warning. Do not estimate context or quota from message count. If no live signal is exposed, act when an explicit platform warning appears; exact threshold automation requires the host to expose its status to the agent.
- Finish only the current safe atomic action, then hand off immediately. If the task is complete, stop without handing off.

## Hand off

Use the existing `handoff` skill; it owns note format, storage, launch behavior, and recovery. Derive a short lowercase hyphenated slug from the task subject so the user is not asked for one. Pass the active provider when the context limit is reached. When a quota is nearly exhausted, pass a different available provider: switch Claude Code to Codex, or Codex to Claude Code; on another host, choose an available supported provider other than the current one. If both conditions apply, use the quota branch. Follow the handoff skill's failure instructions if the selected provider cannot launch, and never claim a continuation started unless it did.

Invoke with the host's skill syntax, for example `/spell:handoff <slug> <provider> <focus>` or `$spell-handoff <slug> <provider> <focus>`. Include in the handoff note's `Next Steps` that `spell:autopilot` remains active, and list the exact target skill name under `Suggested Skills` (`spell:autopilot` in Claude Code; `spell-autopilot` in Codex), so the next session continues the same task and manages later handoffs.

# Gandalf

[← Back to the README](../../README.md)

<p align="center"><img src="../../docs/img/meme-gandalf.jpg" alt="Gandalf looks lost in the mines. Me, opening yesterday's session: I have no memory of this place." width="420"></p>

<p align="center"><em>For that moment there is <code>/gandalf:context</code>.</em></p>

**Gandalf goes with you everywhere.** He brings the shared rules, everyday skills and a guard for your secrets. Turn him on in every project.

## What he brings

| Part | What it does | Claude Code | Codex |
|---|---|---|---|
| [Shared rules](instructions.md) | Check facts, ask before risky steps, answer briefly | Yes | Yes |
| [Secrets guard](../../docs/how-it-works.md#the-secrets-guard) | Stops tool calls that name secret files | Yes | Yes |
| [Skills](../../docs/skills.md#gandalf) | Help with any kind of work | Yes | Yes |
| [Agents](agents) | `developer` writes one change with tests. `reviewer` checks a change without editing it. | Yes | No |
| [Status line](../../docs/status-line.md) | Shows the model, the context and the quota | Yes | No |

## Try him

| You want to… | Say this |
|---|---|
| remember what you were doing | `/gandalf:context` |
| turn a vague idea into a design | `/gandalf:brainstorming` |
| find the holes in a plan | "Grill me on this plan" |
| continue in a new session | "Save a handoff" |

In Codex, type `$` instead of `/`. [See all his skills](../../docs/skills.md#gandalf).

## Turn him on

Follow [the install steps](../../README.md#install). In Codex, also approve his three hooks with `/hooks`.

**The rest of the team:** [Frodo](../frodo/README.md) · [Galadriel](../galadriel/README.md)

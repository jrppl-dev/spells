# How it works

[← Back to the README](../README.md)

Spells is a set of plugins. GitHub holds the only source, and each app keeps its own copy.

```mermaid
flowchart LR
    repo["This repository"] --> claude["Claude Code"]
    repo --> codex["Codex"]
    claude --> all["Shared rules<br>Skills<br>Secrets guard"]
    codex --> all
    claude --> only["Agents<br>Status line"]
```

## When each part loads

| Moment | What happens |
|---|---|
| A session or a helper agent starts | A hook gives it the [shared rules](../bundles/gandalf/instructions.md) and the [style guide](../bundles/gandalf/style.md) |
| You ask for something | The agent sees the skill names and descriptions, and opens only the ones that fit |
| Before every tool call | The guard checks for secret files |
| While you work, in Claude Code | The status line updates. It costs no tokens |

A **hook** is a small script the app runs at a fixed moment.

## The shared rules

They cover what the agent must check and what needs your approval. In short:

- Facts get checked before they are stated.
- Nothing is changed, sent or deleted without your approval.
- Secrets stay out of code, commits and replies.
- Coding standards load before any code work. SOLID, KISS and the other design principles are checked on every code change, even where `frodo` is off.

[Read them in full](../bundles/gandalf/instructions.md). To change them, see [Contributing](../CONTRIBUTING.md).

## The style guide

How the agent writes: short answers that start with the answer, and one question at a time. In a voice call it says one idea, then waits for you. [Read it in full](../bundles/gandalf/style.md).

**Want another style?** Write your own in `~/.config/spells/style.md`. It replaces the default in both apps, from the next session. An empty file means no style guide. The shared rules always load, and they win when the two disagree.

## The secrets guard

**Stops** tool calls that name:

- a `.env` file, such as `.env` or `.env.local`
- `~/.ssh`, `~/.aws`, `~/.gnupg` or `~/.config/gh`

**Allows** `.env.example`, `.env.sample` and `.env.template`.

> [!WARNING]
> It reads the name in the call, not what the command does. A search across a whole folder, or a file name built while a script runs, still gets through. For real protection, add deny rules or a sandbox on the computer.

It can also stop harmless commands that only mention `.env`.

<p align="center"><img src="img/meme-pigeon.jpg" alt="The butterfly meme. The secrets guard, in a wizard hat, looks at a harmless command and asks: is this a leak?" width="480"></p>

## The agents

Helpers that Claude Code and Codex can hand work to. They come with `frodo`, and its skills start them.

A Codex plugin can't install agents. There, the skill starts Codex's own subagents and each one reads the same agent file, so there is nothing extra to set up. One difference: in Codex, `judge` and `reviewer` are told not to edit, but nothing locks them. The skill checks afterwards that no file changed.

| Agent | Does |
|---|---|
| [`developer`](../bundles/frodo/agents/developer.md) | Makes one small, clear code change, with tests |
| [`judge`](../bundles/frodo/agents/judge.md) | Runs the checks on a finished change and says pass, fail or not checked for each thing that was agreed. Never sees how the code was made |
| [`reviewer`](../bundles/frodo/agents/reviewer.md) | Senior engineer and architect. Reviews a change without editing it. Uses the `code-review` rules |

## Claude Code and Codex side by side

| | Claude Code | Codex |
|---|---|---|
| Shared rules and guard | Yes | Yes, after you approve the hooks |
| Skills | Yes | Yes |
| Call a skill | `/gandalf:recap` | `$gandalf:recap` |
| `developer`, `judge` and `reviewer` agents | Yes | Yes, when a skill starts them |
| Status line and themes | Yes | No |
| Switch account in the same tab | Yes, in a terminal | No, it gives a command |
| Whiteboard in `brainstorming` | Yes, signed in with claude.ai | No, it uses text |

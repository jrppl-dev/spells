<p align="center"><img src="docs/img/cover.jpg" alt="Gandalf on a cliff at night, staff blazing, a glowing spellbook open in front of him. Title: Spells, one spellbook for Claude Code and Codex." width="100%"></p>

**Spells teaches Claude Code and Codex to work your way.** Install it once and both follow the same rules, know the same skills and keep away from your secrets.

[The team](#meet-the-team) · [Install](#install) · [What to say](#what-to-say) · [All skills](docs/skills.md) · [How it works](docs/how-it-works.md) · [Status line](docs/status-line.md) · [3D review](docs/review-3d.md) · [Change it](CONTRIBUTING.md)

## Meet the team

<p align="center"><img src="docs/img/team.jpg" alt="Frodo, Gandalf and Galadriel walk into a bar. Frodo goes where the code is, Gandalf goes with you everywhere and Galadriel makes the web beautiful. Gandalf frowns at a very long bill. Bartender: so, who pays for the tokens?" width="100%"></p>

Spells comes in three bundles. Click a name to meet them.

| Bundle | What is inside | Where to turn it on |
|---|---|---|
| [**`gandalf`**](bundles/gandalf/README.md) | Shared rules, everyday skills, a guard for secret files. In Claude Code also a status line. | Everywhere |
| [**`frodo`**](bundles/frodo/README.md) | Coding standards, reviews, debugging, tests, code maps. In Claude Code also three agents. | Projects with code |
| [**`galadriel`**](bundles/galadriel/README.md) | Popular third-party skills for the look, usability and motion of web pages | Projects with a web interface |

<p align="center"><img src="docs/img/meme-handshake.jpg" alt="The epic handshake meme in wizard robes. Claude Code and Codex agree on: same rules, same skills." width="480"></p>

## Install

You need `python3`.

**Claude Code**

```sh
claude plugin marketplace add jrppl-dev/spells
claude plugin install gandalf@spells
```

**Codex**

```sh
codex plugin marketplace add jrppl-dev/spells
codex plugin add gandalf@spells
codex features disable omit_skill_descriptions   # lets Codex pick skills by itself
```

Then open Codex, type `/hooks` and approve the three `gandalf` hooks.

> [!IMPORTANT]
> Until you approve the hooks, Codex runs **without** the shared rules and the secrets guard.

**Did it work?** Open a new session and ask: *"What is the Spells harness marker?"* The answer is `SPELLS-7F3A`.

Next: [turn on the coding skills in a project](docs/install.md#turn-on-frodo-in-one-project), [update](docs/install.md#update) or [fix a problem](docs/install.md#something-is-wrong).

## What to say

Most skills start by themselves when you talk normally. The ones with a command start only when you call them.

| You want to… | Say this | Skill |
|---|---|---|
| 💡 turn a vague idea into a design | `/gandalf:brainstorming` | [brainstorming](docs/skills.md#gandalf) |
| 🔥 find the holes in a plan | "Grill me on this plan" | [grilling](docs/skills.md#gandalf) |
| 🗺️ understand code or your own changes | "Explain my changes" | [code-explainer](docs/skills.md#frodo) |
| 🔍 check a branch before you merge | "Review this branch" | [code-review](docs/skills.md#frodo) |
| 🏛️ check a whole solution: its architecture, and whether it is too complex | `/frodo:architecture-review` | [architecture-review](docs/skills.md#frodo) |
| 🧊 see your PHP or Python changes in 3D | `/frodo:code-review-3d` | [code-review-3d](docs/review-3d.md) |
| 🐛 find a stubborn bug | "Diagnose this" | [diagnosing-bugs](docs/skills.md#frodo) |
| 🧭 remember what you were doing here | `/gandalf:context` | [context](docs/skills.md#gandalf) |
| 🤝 continue in a new session, or in the other app | "Save a handoff" | [handoff](docs/skills.md#gandalf) |

The review, bug and code map skills need [`frodo` turned on](docs/install.md#turn-on-frodo-in-one-project) in the project.

In Codex, type `$` instead of `/`: `$gandalf:brainstorming`. [See all skills](docs/skills.md).

## See it

**Brainstorm on a whiteboard.** Claude draws what you have today, leaves you space and asks one question. You draw back. Claude Code only.

<p align="center"><img src="docs/img/whiteboard.png" alt="A whiteboard for a recipe page: three sketched screens, one question, one wild card idea and an empty space to draw in" width="100%"></p>

**Understand any code.** `code-explainer` makes a page with a map, the reasons, the risks and a quiz. Every part links to the real lines.

<p align="center"><img src="docs/img/code-explainer.png" alt="A code map of the Spells status line. One part is selected, with what it does, why it is built this way and what it connects to." width="100%"></p>

**Review PHP or Python changes in 3D.** Fly through the calls, with changed code in green. Leave notes on lines and the agent handles them, or talk it over with Claude while you look. [See more](docs/review-3d.md).

<p align="center"><a href="docs/review-3d.md"><img src="docs/img/review-3d-map.jpg" alt="Methods float in a dark blue space, joined by the calls between them. Changed code is green." width="100%"></a></p>

| Pick a change | Read the code |
|---|---|
| <img src="docs/img/review-3d-changes.jpg" alt="folders and files with changes, in green"> | <img src="docs/img/review-3d-code.jpg" alt="one method, with its changed lines in green"> |
| **Go inside a call** | **Leave notes for Claude** |
| <img src="docs/img/review-3d-tunnel.jpg" alt="a method framed inside the method that calls it"> | <img src="docs/img/review-3d-notes.jpg" alt="a note being written on a line, and an older note that Claude answered"> |

## The status line

Claude Code shows your model, context size and quota while you work. Three looks, one command: `/statusline-theme`.

<p align="center"><img src="docs/img/statusline-default.svg" alt="The default theme: short rows with an emoji for each figure" width="100%"></p>
<p align="center"><img src="docs/img/statusline-matrix.svg" alt="The matrix theme: green text, thin gauges and digital rain" width="100%"></p>
<p align="center"><img src="docs/img/statusline-fallout.svg" alt="The fallout theme: amber text and block gauges, with the context shown as RADS" width="100%"></p>

[What each row means](docs/status-line.md).

## The secrets guard

<p align="center"><img src="docs/img/meme-exit.jpg" alt="The highway exit meme. The sign says: ask first, or read the secrets. A car in a wizard hat, the agent, skids towards the secrets." width="480"></p>

It stops any tool call that names a `.env` file or a credentials folder such as `~/.ssh`. It is a safety net, not a wall. [What it misses](docs/how-it-works.md#the-secrets-guard).

## More

- [How it works](docs/how-it-works.md): what loads and when, and how Claude Code and Codex differ
- [Contributing](CONTRIBUTING.md): change a skill, add one, release it
- [Third-party skills](bundles/THIRD-PARTY.md): where the borrowed skills come from
- [Security](SECURITY.md): report a problem in private

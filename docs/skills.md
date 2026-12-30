# The skills

[← Back to the README](../README.md)

<p align="center"><img src="img/meme-doge.jpg" alt="Doge in a wizard hat with a spellbook: such skills, very review, much test first, so few words, wow" width="480"></p>

**How they start**

- **By itself**: the agent starts it when your request fits. You can call it too.
- **You call it**: it never starts alone.

**How to call one**

| App | Type |
|---|---|
| Claude Code | `/spells-base:recap` |
| Codex | `$spells-base:recap` |

## `spells-base`

For any kind of work.

<p align="center"><img src="img/meme-raptor.jpg" alt="Philosoraptor in a wizard hat: if my plan has no holes, why am I on question 14?" width="360"></p>

<p align="center"><em>You, after saying "Grill me on this plan".</em></p>

| Skill | Starts | What it does | Try |
|---|---|---|---|
| [brainstorming](../bundles/base/skills/brainstorming/SKILL.md) | You call it | Turns a vague idea into a short design you approve, one question at a time. In Claude Code it can use a whiteboard. | `/spells-base:brainstorming a page for my recipes` |
| [caveman](../bundles/base/skills/caveman/SKILL.md) | By itself | Very short answers with every fact kept. Stays on until you say "normal mode". | "Caveman mode" |
| [context](../bundles/base/skills/context/SKILL.md) | You call it | Tells you where you were: before, now, why, next. | `/spells-base:context` |
| [grilling](../bundles/base/skills/grilling/SKILL.md) | By itself | Questions your plan, round after round, until nothing is left unclear. | "Grill me on this plan" |
| [handoff](../bundles/base/skills/handoff/SKILL.md) | By itself | Saves a short note so a new session, in either app or on another account, can carry on. | "Save a handoff", then "resume checkout-fix". To switch account: "handoff profile work" |
| [profile](../bundles/base/skills/profile/SKILL.md) | You call it | Switches to another account, such as work. In a terminal, Claude Code does it in the same tab; elsewhere you get a command to run. It can also lock a folder so it always starts with it. The lock needs [direnv](https://direnv.net). | `/spells-base:profile work`, `/spells-base:profile lock work .` |
| [recap](../bundles/base/skills/recap/SKILL.md) | By itself | Gives the session a title and a two-line summary. | "Recap this session" |
| [research](../bundles/base/skills/research/SKILL.md) | By itself | Reads official sources in the background and saves the findings in a file. | "Research how passkeys work" |
| [retro](../bundles/base/skills/retro/SKILL.md) | You call it | Looks back at a session and suggests what would make the next one go better. | `/spells-base:retro` |
| [teach](../bundles/base/skills/teach/SKILL.md) | You call it | Teaches you a subject over several sessions, with lessons saved in the folder. | `/spells-base:teach SQL joins` |
| [writing-for-agents](../bundles/base/skills/writing-for-agents/SKILL.md) | By itself | Helps write skills, `AGENTS.md` and `CLAUDE.md` so agents follow them. | "Improve this CLAUDE.md" |

## `spells-dev`

For projects with code. [Turn it on per project](install.md#turn-on-spells-dev-in-one-project).

| Skill | Starts | What it does | Try |
|---|---|---|---|
| [code-analysis](../bundles/dev/skills/code-analysis/SKILL.md) | You call it | Two Claude judges and one Codex judge say whether a solution is too big for its goal, and how to make it simpler. They also list every unclear name and useless comment as must-fix. Nothing changes until you pick. It costs several times more than a review, sends the code to your Codex account, and starts from Claude Code only. | `/spells-dev:code-analysis src/Checkout` |
| [code-design-patterns](../bundles/dev/skills/code-design-patterns/SKILL.md) | By itself | A catalog of design patterns and code smells. Works with `standards`. | "Which pattern fits here?" |
| [code-explainer](../bundles/dev/skills/code-explainer/SKILL.md) | By itself | Explains a project or your changes in a page you can open: what, why, risks, and a quiz. Saved in `.code-maps/` in your project. | "Explain my changes" |
| [code-review](../bundles/dev/skills/code-review/SKILL.md) | By itself | Checks a change, uncommitted work included, for bugs, missing requirements and broken standards. Unclear names and useless comments are always must-fix. Tests its fix for serious bugs in a throwaway copy. Add `judges` for a deeper review by Claude, Codex and a second Claude: it costs several times more, sends the changes to your Codex account, and starts from Claude Code only. | "Review this branch", `/spells-dev:code-review judges` |
| [code-review-3d](../bundles/dev/skills/code-review-3d/SKILL.md) | You call it | Shows your PHP or Python changes, or one file, as code you can fly through. Leave notes on lines, or talk it over and see the ideas on the page. [See it](review-3d.md). | `/spells-dev:code-review-3d` |
| [codebase-design](../bundles/dev/skills/codebase-design/SKILL.md) | By itself | Helps design parts that do a lot behind a small, simple surface. | "Is this module too shallow?" |
| [diagnosing-bugs](../bundles/dev/skills/diagnosing-bugs/SKILL.md) | By itself | A step-by-step hunt for hard bugs and slow code. | "Diagnose this" |
| [prototype](../bundles/dev/skills/prototype/SKILL.md) | By itself | Builds throwaway code to answer one question. | "Prototype three layouts" |
| [standards](../bundles/dev/skills/standards/SKILL.md) | By itself | The coding rules. The shared rules load it before any code work. | Nothing to say, it just loads |
| [systematic-debugging-extras](../bundles/dev/skills/systematic-debugging-extras/SKILL.md) | By itself | Extra debugging checks, loaded with `diagnosing-bugs`: flaky tests, bad values, Docker mounts. | "This test only fails in the full run" |
| [tdd](../bundles/dev/skills/tdd/SKILL.md) | By itself | Writes the test first, then the code. | "Build this test-first" |

## `spells-design`

Popular skills by other people, for projects with a web interface. Turn it on per project, [like `spells-dev`](install.md#turn-on-spells-dev-in-one-project).

| Skill | Starts | What it does | Try |
|---|---|---|---|
| [emil-design-eng](../bundles/design/skills/emil-design-eng/SKILL.md) | By itself | Polishes motion and small details, and says when not to animate. | "Make this menu feel better" |
| [frontend-design](../bundles/design/skills/frontend-design/SKILL.md) | By itself | Gives a new page its own look instead of a template one. | "Design a page for my bakery" |
| [web-design-guidelines](../bundles/design/skills/web-design-guidelines/SKILL.md) | By itself | Checks UI code for accessibility and usability problems. | "Check the accessibility of this page" |

## Not installed

[Skills in progress](../skills/in-progress/README.md) stay out of every bundle.

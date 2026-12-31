# The skills

[← Back to the README](../README.md)

<p align="center"><img src="img/meme-doge.jpg" alt="Doge in a wizard hat with a spellbook: such skills, very review, much test first, so few words, wow" width="480"></p>

**How they start**

- **By itself**: the agent starts it when your request fits. You can call it too.
- **You call it**: it never starts alone.
- **Other skills call it**: steps that two or more skills share. Claude Code hides it from your menu; Codex can't hide it.

**How to call one**

| App | Type |
|---|---|
| Claude Code | `/gandalf:recap` |
| Codex | `$gandalf:recap` |

## `gandalf`

For any kind of work.

<p align="center"><img src="img/meme-raptor.jpg" alt="Philosoraptor in a wizard hat: if my plan has no holes, why am I on question 14?" width="360"></p>

<p align="center"><em>You, after saying "Grill me on this plan".</em></p>

| Skill | Starts | What it does | Try |
|---|---|---|---|
| [brainstorming](../bundles/gandalf/skills/brainstorming/SKILL.md) | You call it | Turns a vague idea into a short design you approve, one question at a time. In Claude Code it can use a whiteboard. | `/gandalf:brainstorming a page for my recipes` |
| [browser](../bundles/gandalf/skills/browser/SKILL.md) | By itself | Reads a public page with [Kitesurf](https://blog.cloudflare.com/kitesurf/), Cloudflare's browser, or with a clean Chrome if that fails, when the normal way gets it empty because it needs JavaScript. Optional: it needs [an install](install.md#add-the-browser) per computer. | "Read this page, it comes back empty" |
| [caveman](../bundles/gandalf/skills/caveman/SKILL.md) | By itself | Very short answers with every fact kept. Stays on until you say "normal mode". | "Caveman mode" |
| [context](../bundles/gandalf/skills/context/SKILL.md) | You call it | Tells you where you were: before, now, why, next. | `/gandalf:context` |
| [grilling](../bundles/gandalf/skills/grilling/SKILL.md) | By itself | Questions your plan, round after round, until nothing is left unclear. | "Grill me on this plan" |
| [handoff](../bundles/gandalf/skills/handoff/SKILL.md) | By itself | Saves a short note so a new session, in either app or on another account, can carry on. | "Save a handoff", then "resume checkout-fix". To switch account: "handoff profile work" |
| [profile](../bundles/gandalf/skills/profile/SKILL.md) | You call it | Switches to another account, such as work. In a terminal, Claude Code does it in the same tab; elsewhere you get a command to run. It can also lock a folder so it always starts with it. The lock needs [direnv](https://direnv.net). | `/gandalf:profile work`, `/gandalf:profile create work`, `/gandalf:profile lock work .` |
| [recap](../bundles/gandalf/skills/recap/SKILL.md) | By itself | Gives the session a title and a two-line summary. | "Recap this session" |
| [research](../bundles/gandalf/skills/research/SKILL.md) | By itself | Reads official sources in the background and saves the findings in a file. | "Research how passkeys work" |
| [retro](../bundles/gandalf/skills/retro/SKILL.md) | You call it | Looks back at a session and suggests what would make the next one go better. | `/gandalf:retro` |
| [teach](../bundles/gandalf/skills/teach/SKILL.md) | You call it | Teaches you a subject over several sessions, with lessons saved in the folder. | `/gandalf:teach SQL joins` |
| [writing-for-agents](../bundles/gandalf/skills/writing-for-agents/SKILL.md) | By itself | Helps write skills, `AGENTS.md` and `CLAUDE.md` so agents follow them. | "Improve this CLAUDE.md" |

## `frodo`

For projects with code. [Turn it on per project](install.md#turn-on-frodo-in-one-project).

| Skill | Starts | What it does | Try |
|---|---|---|---|
| [architecture-review](../bundles/frodo/skills/architecture-review/SKILL.md) | You call it | Two Claude judges and one Codex judge look at a whole solution or module, from the top down: broken architecture and patterns, then SOLID and KISS, then what can be simpler. They also list every unclear name and useless comment as must-fix. Nothing changes until you pick. It costs several times more than a review, sends the code to your Codex account, and starts from Claude Code only. | `/frodo:architecture-review src/Checkout` |
| [build-feature](../bundles/frodo/skills/build-feature/SKILL.md) | You call it | Takes one feature from idea to ready for release. It questions you first, one question at a time, with [grilling](#gandalf); fill in [this brief](../bundles/frodo/skills/build-feature/references/brief.md) to get fewer questions. For screens, it follows the project's design system. Then: plan, build, security review, and a judge that runs the checks. You decide at three stops: the plan, the finished work, the release. Pick `small`, `normal` or `risky`; risky costs several times more. | `/frodo:build-feature normal export orders to CSV` |
| [check-change](../bundles/frodo/skills/check-change/SKILL.md) | Other skills call it | The checking steps that `build-feature` and `refactor` share: tools, threats, review, judge and release. | |
| [code-explainer](../bundles/frodo/skills/code-explainer/SKILL.md) | By itself | Explains a project or your changes in a page you can open: what, why, risks, and a quiz. Saved in `.code-maps/` in your project. | "Explain my changes" |
| [code-review](../bundles/frodo/skills/code-review/SKILL.md) | By itself | Checks a change, uncommitted work included, for bugs, missing requirements and broken standards. Unclear names, useless comments and hard-to-read code are always must-fix. Tests its fix for serious bugs in a throwaway copy. Pick a [level](#code-review-levels) for tiny or risky changes. | "Review this branch", `/frodo:code-review high` |
| [code-review-3d](../bundles/frodo/skills/code-review-3d/SKILL.md) | You call it | Shows your PHP or Python changes, or one file, as code you can fly through. Leave notes on lines, or talk it over and see the ideas on the page. [See it](review-3d.md). | `/frodo:code-review-3d` |
| [codebase-design](../bundles/frodo/skills/codebase-design/SKILL.md) | By itself | Helps design parts that do a lot behind a small, simple surface. | "Is this module too shallow?" |
| [codex-agents](../bundles/frodo/skills/codex-agents/SKILL.md) | Other skills call it | How the skills run their developer, reviewer and judge in Codex. | |
| [diagnosing-bugs](../bundles/frodo/skills/diagnosing-bugs/SKILL.md) | By itself | A step-by-step hunt for hard bugs and slow code. | "Diagnose this" |
| [prototype](../bundles/frodo/skills/prototype/SKILL.md) | By itself | Builds throwaway code to answer one question. | "Prototype three layouts" |
| [readable-code](../bundles/frodo/skills/readable-code/SKILL.md) | By itself | Finds where a reader gets stuck and makes the code easier to follow, even if it gets longer. It suggests first, or applies the changes when you ask for them. | "Make this more readable" |
| [refactor](../bundles/frodo/skills/refactor/SKILL.md) | You call it | Gives the code you name a better design while it keeps doing the same thing. Your guideline files set the direction. Without them, it works like a senior in that language and tells you why. It first says whether the refactoring is a good idea. Then it writes a plan, adds tests that pin what the code does today, and goes in small steps. **You in the loop** (the default): you decide on the plan, a few milestones and every big change. **An agent in the loop** (add `agent`): it never stops to ask, a separate agent checks the work, and you get a report. Want fewer questions? Fill in [the brief](../bundles/frodo/skills/refactor/references/brief.md). | `/frodo:refactor src/Checkout docs/architecture.md`, `/frodo:refactor agent src/report.py` |
| [standards](../bundles/frodo/skills/standards/SKILL.md) | By itself | The coding rules, with SOLID, DRY, KISS and similar principles for every edit, and a catalog of design patterns and code smells. The shared rules load it before any code work. | Nothing to say, it just loads |
| [systematic-debugging-extras](../bundles/frodo/skills/systematic-debugging-extras/SKILL.md) | By itself | Extra debugging checks, loaded with `diagnosing-bugs`: flaky tests, bad values, Docker mounts. | "This test only fails in the full run" |
| [tdd](../bundles/frodo/skills/tdd/SKILL.md) | By itself | Writes the test first, then the code. | "Build this test-first" |
| [three-judges](../bundles/frodo/skills/three-judges/SKILL.md) | Other skills call it | How two Claude judges and one Codex judge work, debate and agree, for `code-review` and `architecture-review`. | |

### `code-review` levels

Type the level after the name, such as `/frodo:code-review high`. Keep the `frodo:`, because Claude Code has its own `/code-review` with some of the same level names.

| Level | Reviewers | Use it for |
|---|---|---|
| `low` | One Sonnet | Tiny changes |
| none | Sonnet, one each for bugs, requirements and standards | Everyday changes |
| `high` | The same on Opus, at high effort | Security, money, data, big changes |
| `judges` | Two Claudes and Codex, who debate. It costs several times more and sends the changes to your Codex account. | When you want a debate |

For a risky change it suggests `high`, but you decide, because it costs more. In Codex, `high` means Sol at high effort, the other levels use Codex's default model, and `judges` does not run.

## `galadriel`

Popular skills by other people, for projects with a web interface. Turn it on per project, [like `frodo`](install.md#turn-on-frodo-in-one-project).

| Skill | Starts | What it does | Try |
|---|---|---|---|
| [emil-design-eng](../bundles/galadriel/skills/emil-design-eng/SKILL.md) | By itself | Polishes motion and small details, and says when not to animate. | "Make this menu feel better" |
| [frontend-design](../bundles/galadriel/skills/frontend-design/SKILL.md) | By itself | Gives a new page its own look instead of a template one. | "Design a page for my bakery" |
| [web-design-guidelines](../bundles/galadriel/skills/web-design-guidelines/SKILL.md) | By itself | Checks UI code for accessibility and usability problems. | "Check the accessibility of this page" |

## Not installed

[Skills in progress](../skills/in-progress/README.md) stay out of every bundle.

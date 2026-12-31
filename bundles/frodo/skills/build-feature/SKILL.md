---
name: build-feature
description: Takes one feature from idea to a finished change ready for release, starting with questions to the user, with separate agents for design, review and judging, security checks, and three stops where the user decides.
disable-model-invocation: true
argument-hint: "[small | normal | risky] [what to build]"
---

# Build a feature

Invoke `frodo:check-change` first. It holds the risk list and the steps this skill shares with others. If it is not available, say so and stop.

You lead the work in this session. Agents get one job each and report to you; they never talk to each other. The user decides at three gates: the plan, the finished work, the release.

Everything passes through one file, the plan. Copy [plan.md](references/plan.md) to where the repository keeps specs, or to `.spec/<feature>.md` when it has no such place. Keep it short and current: an agent sees only the files you give it.

## Size

Use the size the user names. Otherwise choose one and say why in one line. When in doubt between two, take the larger.

| Size | When | Design | Review level | Judge |
|---|---|---|---|---|
| `small` | A few files, one obvious way to do it, nothing on the risk list | You, a few lines | `low` | No |
| `normal` | New behaviour, nothing on the risk list | You, with one rejected alternative | none | Yes |
| `risky` | Anything on the risk list, a new service or public contract, or a choice that is hard to undo | Two architects | `high` | Yes |

**Risk list:** the one in `frodo:check-change`.

`risky` costs several times more. When the user did not name it, ask before starting the architects.

If the work grows into a bigger size, stop, say so and go back to Gate 1.

## 1. Understand

1. Read the request, the code it touches, and the project's agent file, `CONTRIBUTING.md` and CI files.
2. When the feature has screens, look for the project's design system: shared components, colour and spacing values, design documents, a Figma link. Found: name it in the plan and don't ask. Not found: one of the questions below asks for a link or a file, or whether to follow the screens that exist.
3. **Grill the user** with `gandalf:grilling`, before any design, in every size. The tree is this feature: who uses it, what they can do, what happens at the edges and when it fails, what must never happen, what is out of scope. Changes to that skill:
   - One question per turn, with your recommended answer first, even when several are open. Say how many you know are left.
   - What the request or a [brief](references/brief.md) already answers is settled: don't ask it again, unless it contradicts itself or the code. When the user leaves small details to you, decide them and list them in the plan.
   - With a one-line request, say once, with the first question, that a filled-in brief means fewer questions, and give its path.
   - Ask only what changes the criteria, the threats or the design, and look up the rest yourself. A `small` feature may need one question or none; say so when it is none.
   - It ends with a summary of at most ten lines. For `risky`, wait for a yes to it before the architects start. For the other sizes, Gate 1 is that yes.

   If `gandalf:grilling` is not available, say so and question the user in the same way. If they are still choosing what to build, suggest `/gandalf:brainstorming` and stop.
4. Write each answer in the plan's Decisions, as the user's own. Then write the goal, what is out of scope, and acceptance criteria. Each criterion can be shown true or false by a test, a command or a screen.

## 2. Pick the tools

Follow "Tools" in `frodo:check-change`.

## 3. Design

Invoke `frodo:standards` and follow its design gate; the plan holds the summary.

**`risky` only: the architects.** Start two `Plan` agents together, `model: "opus"`, each with the goal, the criteria, the relevant paths and one instruction:

- A: "Meet the criteria with the smallest change to what exists."
- B: "Meet the criteria with the boundaries you would want in two years. Add nothing for needs that do not exist today."

Each returns, in under 500 words: the design, the files, what can fail, how to undo it, and the strongest argument against it. They don't see each other's work and there is no debate. Read the code behind their claims, then pick one or combine them, and write down why the other lost.

**Every size: threats.** Follow "Threats" in `frodo:check-change`.

Then cut the work into slices. Each slice works on its own and has a test. Say which slices share no files.

## Gate 1: the plan

Show, on one screen: what will exist, the design and the rejected one, the threats and their answers, the slices, the review level, the missing tools, and what you are least sure of. In Claude Code use plan mode when the session offers it.

Ask the user to approve. Write no product code before a clear yes. The yes covers this plan and this review level, nothing else.

## 4. Build

You write the code, one slice at a time, with `frodo:tdd` where the project has tests. The seams in the approved plan are the confirmed ones. After each slice, run its tests and the static checks, and update the plan's Progress.

Use `frodo:developer` agents only when slices share no files and the contract between them is already written in the plan, such as an API between a backend and a frontend. Give each its slice, that contract, its tools and its files. When they are done, read what they wrote and run all the tests yourself.

**Stop and ask** during the build when:

- the plan turns out wrong, or something outside it must change
- a new dependency, permission, credential or network address is needed
- the same problem survives two different fixes

## 5. Check

Follow "Check" in `frodo:check-change`. The level is the one approved at Gate 1. `small` ends after its review: no judge.

## Gate 2: the finished work

Show, in this order:

1. How to try it: the command, page or request, and what they should see.
2. The judge's table, with every `NOT CHECKED` first.
3. **Read these lines yourself:** at most five places, `file:line`, where a mistake costs most: risk-list code first, then what the reviewers disagreed on.
4. What changed from the plan, and what remains risky.

Ask: accept, change something, or drop it. On a yes, commit and open the pull request only if they ask for it. Changes after the yes go through step 5 again.

## Gate 3: the release

Follow "Release" in `frodo:check-change`.

## In Codex

Follow "In Codex" in `frodo:check-change` before the first step that starts an agent: the architects, `developer`, `reviewer` and `judge`.

First use in a project: suggest [project-setup.md](references/project-setup.md), which puts the gates where an agent cannot skip them.

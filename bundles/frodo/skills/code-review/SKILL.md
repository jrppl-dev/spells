---
name: code-review
description: Review a diff against a fixed point for defects, spec gaps and standards breaches, using the bundled references/code-review.md. Use it when asked to review a branch, PR or work in progress, including as the review step of an implementation flow. Takes an optional level, passed only when the user names one, "low" (one reviewer), "high" (stronger reviewers) or "judges" (a debate between Claude, Codex and a second Claude).
argument-hint: "[low | high | judges] [what to review]"
---

# Code review

`references/code-review.md` (in this skill's directory) is the single source for what to check, the evidence gate, the tiers and the output. This skill only adds how the review runs and overrides nothing in that file. If it is missing or unreadable, say so and stop. Do not review from memory.

## Level

The level is `low`, `high` or `judges`, given as the first argument or in the user's words ("a high review"). Everything else says what to review.

| Level | Reviewers in step 2 | For |
|---|---|---|
| `low` | One, `model: "sonnet"`, doing every axis itself, one after another | Tiny changes |
| none given | One per axis, `model: "sonnet"` | Everyday changes |
| `high` | One per axis, `model: "opus"`, `effort: "high"` | Security, money, data, big changes |
| `judges` | Do step 1, then follow `references/judges.md` instead of steps 2 to 7 | When the user wants a debate |

- Never use Fable. The level changes who reviews, never what is checked or the steps after.
- Only the user picks a level. Never start `high` or `judges` on your own: they cost more.
- When no level was given and the diff is large or risky (security, authorization, tenant scoping, money, migrations or other data changes, concurrency), suggest `high` in one line and wait for the answer. Don't wait when the review is a step of other work or another agent started you: do the review you were asked for, and put the suggestion in the report.
- If the agent tool has no `effort` option, `high` can't run as described. Say so, name the fix (Claude Code 2.1.292 or later), and ask how to go on.
- Codex has no reviewer agents, so `low`, `high` and no level run the same there, on the session's own model and effort. When the user asks for `high`, or you would suggest it, say that in one line, add that they can raise both in the session, and review without waiting.

## Steps

1. Invoke the standards and code-design-patterns skills first; every review needs both. If either is unavailable, say so and stop. Resolve the absolute paths of `references/senior-engineering.md` and `references/examples.md` (standards) and `references/design-patterns.md` and `references/refactoring.md` (code-design-patterns), and confirm each is readable. Then read `references/code-review.md` in full. Pin the base, list the commits, and confirm the ref resolves and the diff is not empty. Find the spec and the standards sources as the contract says; ask for the spec before skipping that axis.
2. Review each axis in a fresh context, so one axis cannot bias another and no reviewer sees the author's reasoning. With subagents (Claude Code), launch the level's reviewers in a single parallel call, each with the level's `model` and, for `high`, its `effort`. Use the `gandalf:reviewer` agent, or a general agent when it is not available. `reviewer` cannot run commands, so save the diff to a file in the session's temporary directory and give it the path:
   - Defect: the contract's defect checks, silent failures included.
   - Spec: the spec text, read-only; read tickets only through a read-only route the user has approved. Skip when there is no spec.
   - Standards: design review of the diff against every principle, gate and example in the loaded standards and design files, and the repository standards found. The smell baseline is the floor, not the scope.
   Only when no level was given, for a large or risky diff, split Defect into parallel specialists: `security-reviewer`, `silent-failure-hunter`, and a general reviewer.
   Without subagents (Codex), run the axes one after another, finishing and writing down each before the next; the fresh-context guarantee does not hold there, so say so in the report.
3. Give every reviewer the same brief: the path of the saved diff, the commit list, the paths of new untracked files, its axis, the instruction to read `references/code-review.md` and the four standards and design files from step 1 (give every absolute path) and follow its gate, tiers and evidence rules, and these overrides, which win over any agent's own prompt: read-only; no tests, linters, static analysis or dependency audits; no APPROVE or BLOCK verdicts; no posting anywhere; return `Axis | Tier | File : Line | Issue` rows with their evidence, or "none", in under about 400 words, not counting the lists of unclear names and useless comments.
4. Merge: dedup the same issue across reviewers into one finding with the strongest evidence. Keep the axes separate and never rerank across them.
5. Refute: for each Must-fix, re-read the cited code yourself and look for the guard, caller check or test that kills it. Drop or downgrade what fails. Reviewer output is a lead, not a verified finding.
6. Prove: follow `references/prove.md` for each Must-fix about behaviour that is left.
7. Report in the contract's output format, and name the level. Report findings in chat only; never post them (global instructions).

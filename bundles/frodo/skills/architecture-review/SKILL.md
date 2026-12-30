---
name: architecture-review
description: Three judges, two Claude and one Codex, review a whole solution from the top down. First architecture and pattern violations, then principles such as SOLID and KISS, then what can be simpler.
disable-model-invocation: true
---

# Architecture review

Three judges look at a whole solution, not at its lines, from the top down:

1. **Architecture:** are the layers, boundaries and dependencies right, and are any patterns broken or misused?
2. **Principles:** SOLID, KISS, and each rule in the type that should own it.
3. **Simplicity:** is it bigger than its goal needs, and what can go?

The result is a short list of refactorings. Bugs belong to the `frodo:code-review` skill; unclear names and useless comments are checked in both.

This needs Claude Code. In Codex, say so and stop.

Invoke the `frodo:standards` and `frodo:code-design-patterns` skills first. Then read [judges.md](../code-review/references/judges.md): it holds the judges, their models, the discussion round and what to do when a judge fails. If a skill or file is missing, say so and stop.

## 1. Name the goal

1. Pin what is judged: the files, folder or module the user names, except files that hold secrets. When they name a change, find it by the Procedure in [code-review.md](../code-review/references/code-review.md), save the diff, and judge the code as it is now, not only the changed lines. When they name nothing, ask: the whole solution, or which module?
2. Write the goal from the ticket, the spec or the user's words: one or two sentences on what must be true for the user, then the needs the solution must meet, with the source of each. Leave out how the solution does it. If no source gives the goal, ask the user. Never take it from the code alone: the code would then always look right.
3. Find where the project states its architecture: decision records, architecture pages, `CONTRIBUTING.md`, `CODING_STANDARDS.md`, or dependency rules in a tool's configuration. Name an agent file (`CLAUDE.md`, `AGENTS.md`) as "description, not a rule". When no document states a rule, write "not stated" and name two or three of the newest modules of the same kind, outside the paths under judgement when there are any. Date them with `git log --diff-filter=A`: the Claude judges cannot run commands.
4. In a new folder inside the session's temporary directory, write `brief.md` with:
   - "You are a senior software engineer and solution architect. Read `judge.md` and do what it says."
   - the goal and needs, the paths under judgement and the files left out because they hold secrets, not to be opened, the architecture documents, or "not stated" with those modules, and the diff's path if there is one
   - the absolute paths of this skill's `references/judge.md`, of `code-review.md`, of `references/senior-engineering.md` and `references/examples.md` (standards), and of `references/design-patterns.md` and `references/refactoring.md` (code-design-patterns)

## 2. Judge, then discuss

Run `codex login status`, then steps 2 and 3 of `judges.md`, with this brief. The discussion covers the findings of all three levels; check the bugs, names and comments yourself. Before it starts, look in `git log` for why each piece was added, since the Claude judges cannot run commands, and send what you find with the finding. In the discussion, `holds` means:

- Architecture: the code breaks the rule as described, the project states that rule, follows it elsewhere, or names the code after the pattern it breaks, and the cost named is real.
- Principles: the code breaks the principle as described, the cost named is real, and no written project rule allows it.
- Simplicity: every need and stated architecture rule is still met without the piece, and the code is easier to read. Ask the judges to look for the caller, need or failure that the piece is there for.

## 3. Decide

For each finding, read the code yourself. For a dependency, read the import; for a piece that goes, search for every use. Then sort it as step 4 of `judges.md` does: agreed, dropped or disputed. Replace any fix that breaks a need or the regression guard in `senior-engineering.md`; drop the finding with it only when it was a simplification. One that changes behaviour, a public contract or stored data is not a refactoring: mark it "changes behaviour".

Then merge the judges' unclear names and useless comments into one list. One judge is enough. Check each against "Names and comments" in `code-review.md` and drop only those that pass it.

Check the agreed fixes against each other, from the top level down. When a higher fix also solves a lower finding, keep only the higher. When one adds a piece that another would remove, a rule the project states decides; without one, keep the one that meets the needs with fewer things to understand. Say so.

When an agreed fix is big, or the agreed ones together mean a different design, follow step 5 of `judges.md`, with the current design as one row of the table.

## 4. Report

In chat only:

1. The verdict, one line per level, with the votes, such as "Architecture: has violations (3/3)". For a change, while a name or comment from point 4 is open, add "not ready to merge".
2. The goal and the intended architecture, as you used them, so the user can correct them. Say when the architecture is inferred, what a judge did not read, and how many findings it left out.
3. A table, in the order to do them, architecture first unless a lower fix must come before: `# | Level | Problem | Where | Fix | Judges | Risk`. Then the designs compared in step 3, if any, and the one you recommend.
4. **Must-fix names and comments**, every one: `File : Line | Now | Fix`. Write "none" when there are none.
5. What looks wrong or heavy but should stay, one line each.
6. Disputed ones, both sides in one line each, and how many were dropped.
7. Bugs the judges saw on the way that you confirmed in the code, one line each. Offer the `frodo:code-review` skill for more.

Then ask which to apply. Edit nothing before the answer.

## 5. Apply what the user picked

Follow "Refactoring rules" in `senior-engineering.md`: start from green tests, one refactoring at a time, tests after each. Where no test covers the code, first write one that pins what it does now. Commit only when the user asks. Finish with what changed, what went away and the test results.

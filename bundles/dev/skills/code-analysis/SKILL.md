---
name: code-analysis
description: Three judges, two Claude and one Codex, say whether a solution is over-engineered for its goal and how to make it simpler and easier to read.
disable-model-invocation: true
---

# Code analysis

Three judges look at a whole solution, not at its lines: what is it for, is it bigger than that needs, and what would make it easier to read? The result is a short list of refactorings. Bugs belong to the `spells-dev:code-review` skill.

This needs Claude Code. In Codex, say so and stop.

Invoke the `spells-dev:standards` and `spells-dev:code-design-patterns` skills first. Then read [judges.md](../code-review/references/judges.md): it holds the judges, their models, the discussion round and what to do when a judge fails. If a skill or file is missing, say so and stop.

## 1. Name the goal

1. Pin what is judged: the files, folder or module the user names, or else the change found by the Procedure in [code-review.md](../code-review/references/code-review.md). For a change, save the diff; judge the code as it is now, not only the changed lines.
2. Write the goal from the ticket, the spec or the user's words: one or two sentences on what must be true for the user, then the needs the solution must meet, with the source of each. Leave out how the solution does it. If no source gives the goal, ask the user. Never take it from the code alone: the code would then always look right.
3. In a new folder inside the session's temporary directory, write `brief.md` with:
   - "You are a senior software engineer and solution architect. Read `judge.md` and do what it says."
   - the goal and needs, the paths under judgement, and the diff's path if there is one
   - the absolute paths of this skill's `references/judge.md`, of `code-review.md`, of `references/senior-engineering.md` and `references/examples.md` (standards), and of `references/design-patterns.md` and `references/refactoring.md` (code-design-patterns)

## 2. Judge, then discuss

Run `codex login status`, then steps 2 and 3 of `judges.md`, with this brief. The discussion covers only the simplifications; check the bugs, names and comments yourself. Before it starts, look in `git log` for why each piece was added, since the Claude judges cannot run commands, and send what you find with the simplification. In the discussion, `holds` means: every need is still met without the piece, and the code is easier to read. Ask the judges to look for the caller, need or failure that the piece is there for.

## 3. Decide

For each simplification, read the code yourself, and search for every use of what goes. Then sort it as step 4 of `judges.md` does: agreed, dropped or disputed. Drop any that breaks a need or the regression guard in `senior-engineering.md`. One that changes behaviour, a public contract or stored data is not a refactoring: mark it "changes behaviour".

Then merge the judges' unclear names and useless comments into one list. One judge is enough. Check each against "Names and comments" in `code-review.md` and drop only those that pass it.

When the agreed ones together mean a different design, compare the current design with the simpler one in a small table: what goes, what is lost, how hard it is to undo.

## 4. Report

In chat only:

1. The verdict in one sentence, with the votes, such as "Heavier than needed (3/3)". While a name or comment from point 4 is open, add "not ready to merge".
2. The goal, as you wrote it, so the user can correct it.
3. A table, in the order to do them: `# | Simplify | Where | Judges | Risk`.
4. **Must-fix names and comments**, every one: `File : Line | Now | Fix`. Write "none" when there are none.
5. What looks heavy but should stay, one line each.
6. Disputed ones, both sides in one line each, and how many were dropped.
7. Bugs the judges saw on the way that you confirmed in the code, one line each. Offer the `spells-dev:code-review` skill for more.

Then ask which to apply. Edit nothing before the answer.

## 5. Apply what the user picked

Follow "Refactoring rules" in `senior-engineering.md`: start from green tests, one refactoring at a time, tests after each. Where no test covers the code, first write one that pins what it does now. Commit only when the user asks. Finish with what went away and the test results.

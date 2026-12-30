---
name: readable-code
description: Make existing code easier to read without changing what it does, by suggesting changes or applying them. Use when asked to make code more readable, clearer or easier to follow, or to judge how readable it is. Not for explaining code, finding bugs or reviewing a branch before merge.
---

# Readable code

The goal is less mental effort for the next reader, not less code. The result often has more lines.

Invoke the standards skill first and read "Readable code", "Zero comments" and "Refactoring rules" in its `references/senior-engineering.md`, and `references/examples.md`. They hold the rule and its limits; this skill only adds how to find and make the changes. If they are missing, say so and stop.

Bugs belong to the `code-review` skill. Whether the whole solution has the right shape or size is for `/frodo:architecture-review`, which only the user starts: suggest it in one line when that is the real problem, and carry on with what reading can fix.

## 1. Scope and mode

- **Scope:** the files, folder or function the user names. Without one, the uncommitted changes, or else the branch's changes against the default branch. Never the whole repository unless asked.
- **Suggest** is the default: "is this readable?", "how could this be clearer?", or an unclear request. Edit nothing.
- **Apply** when the user asks for the change itself: "make this more readable", "clean this up", "apply 1 and 3".

## 2. Read as a newcomer

Read each function top to bottom once, as someone who knows the language but not this code. Write down each place where you stop, reread, open another file or have to remember something, and why. Those stops are the findings; a rule that is broken where nobody stops is not one.

| The reader stops because | Move |
|---|---|
| a name hides or misstates what the thing is | Rename Variable, Change Function Declaration |
| one line does several things, or is clever | one step per line; plain language features |
| a condition or formula must be decoded | Extract Variable or Decompose Conditional, named for the meaning |
| the main path is buried in nesting | Replace Nested Conditional with Guard Clauses |
| a block needs a heading | Extract Function, when its name saves reading its body |
| a small helper must be opened to follow its caller | Inline Function |
| one variable means two things, or lives too long | Split Variable, Slide Statements |
| a call reads `save(order, true, false)` | Remove Flag Argument, named arguments or an enumeration |
| a bare number or string has a hidden meaning | Replace Magic Literal |
| steps are out of order, or related lines are apart | Slide Statements, Split Phase, a blank line between steps |

## 3. Keep only what helps

Write the new version of each finding, then keep it only when all hold:

1. A newcomer now reads it without the stop, and without a new one elsewhere.
2. Behaviour is the same, including evaluation order, short-circuiting, errors, and null and empty cases.
3. It meets "Limits" in the rule: no added jump that explains nothing, no hidden slowdown.

Best gain first. "Already easy to read" is a good answer; never invent a change to have something to show.

## 4. Suggest

Report in chat only:

1. One line: how easy the code is to follow, and the main thing in the way.
2. A table: `# | File : Line | Where the reader stops | Change | Cost`. Cost is extra lines, a slowdown or a wider rename; write "none" when there is none.
3. Before and after code for the three best.

Then ask which to apply.

## 5. Apply

1. Start from green tests. Where no test covers the code, first write one that pins what it does now; if that is not possible, say so and make only renames and other changes that cannot alter behaviour.
2. One change at a time, tests after each. Undo one that breaks behaviour. Leave public names, serialized fields and stored values alone unless the user agrees. A change that adds a type, moves a rule to another owner or changes a public contract is a design change: suggest it, do not apply it here.
3. Read the result once more from the top. Undo a change that did not make it easier.
4. Leave behaviour changes and bugs for the report. Commit only when asked, and never together with a behaviour change.

Finish with what changed and why it reads better, the cost in lines or speed, and the test results.

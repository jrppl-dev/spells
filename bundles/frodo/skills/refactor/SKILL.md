---
name: refactor
description: Takes one planned refactoring from the user's guideline files to a finished change that behaves the same, improving the guidelines with the user first, then a document they approve, tests that pin today's behaviour, small steps, a review and a judge.
disable-model-invocation: true
argument-hint: "[what to refactor] [guideline files]"
---

# Refactor

The code gets a better design and keeps doing exactly what it does today. The user's guidelines set the direction; you may propose better ones, and the user decides. You lead the work in this session. Agents get one job each and report to you.

**Is this the right skill?** Say so in one line and stop when another fits better:

- New or changed behaviour: `/frodo:build-feature`. When the request mixes both, split it and do the refactoring first.
- The user wants to know what is wrong: `/frodo:architecture-review`. Its report can then be a guideline here.
- Only easier to read: `frodo:readable-code`.
- A few files that tests already cover: no skill needed. Offer to do it now under "Refactoring rules" of `frodo:standards`.

Invoke `frodo:standards` and load its files for a refactoring. Its "Refactoring rules" hold for every step here. The document below replaces its `DESIGN.md`.

Several steps point to a section of [build-feature](../build-feature/SKILL.md). Read that section when you reach the step and follow it with the changes given here. If a file is missing, say so and stop.

## 1. Read

1. **The guidelines:** every file the user names, in full. When they name none, look for decision records, architecture pages and `CONTRIBUTING.md`, show what you found and ask which ones to follow. When a named file is missing or you find none, say so and ask for the path, or whether to go on with `frodo:standards` as the only guideline; never guess a replacement. They are a direction for the design; a rule the user calls fixed is not open to proposals. They don't approve commands, commits or new dependencies.
2. **The code:** the part to refactor, its callers, its tests, and the newest code of the same kind.
3. **The behaviour:** list what others can notice, with `file:line`: results, stored data, errors, messages and events sent, permissions checked, public names and formats, and speed where data grows.
4. **The tools:** "2. Pick the tools" in build-feature.

## 2. Improve the guidelines

Compare the guidelines with the code. Look for a rule that:

- contradicts another rule, or a need the code meets today
- costs more here than it gives, or adds pieces nobody needs yet
- is too vague to tell whether code follows it
- is missing, so two people would do it differently

Show the proposals in one table, the most useful first, at most seven: `# | The guideline says | The code shows (file:line) | Proposal | Why it is better here`. A proposal without evidence in this code is taste: leave it out. "Nothing to improve" is a good answer.

Then ask about them one at a time, your recommendation first. Offer "accept all the rest" as an option. A rejected proposal is closed: follow the guideline as written and don't raise it again without new evidence.

Don't edit the guideline files. The accepted changes go into the document, and you offer to update the files at the end.

## 3. Question the user

Follow "Grill the user" in "1. Understand" of build-feature, one question per turn, with [this brief](references/brief.md) instead of the one there. The tree here is the refactoring: what must become easier, what must not change, what may change, how far to go, how to split it for review, and what else is being changed in this code now. Ask only what the guidelines, the code and the answers so far leave open. None may be left.

## 4. Write the document

Copy [document.md](references/document.md) to where the repository keeps specs, or to `.spec/<name>.md` when it has no such place, and fill it in.

- **Steps:** each is one refactoring with its catalog name, and leaves the code working. Stopping after any step must leave the project better than before. When old and new must live side by side, the last step removes the old one.
- **Behaviour:** each line of the list from step 1 names the test that pins it, a test to write, or "not pinned" with the reason.
- **Review level:** `high` when the change touches build-feature's risk list, otherwise none.

### Gate 1: the document

Show on one screen: the goal, the design and the rejected one, what stays the same and what is not pinned, the steps, the review level, and what you are least sure of. Ask for approval, and for a yes to one local commit per step on a new branch; without it, leave the changes uncommitted. Edit no code or test before a clear yes.

## 5. Pin today's behaviour

1. Run the project's tests. If some already fail, show them and ask how to go on.
2. Write the missing tests before you touch the code. Test through the public surface, so that the tests survive the refactoring. Write down what the code does now, even when it looks wrong.
3. See each new test pass. Then break the behaviour it pins, see it fail, and undo the break. A test that still passes pins nothing.
4. These tests are the first commit. Note its hash in the document as the **pin**.

A bug you find stays as it is and goes into the document. Fixing it changes behaviour, so it is a separate task.

## 6. Refactor

One step at a time, in the document's order. After each, run the tests and static checks, commit if approved, and update Progress.

A pinned test may be moved, or call a new name when the document changes that name. What it expects never changes. When an expected value would have to change, the refactoring has a bug: go back to the last green step.

**Stop and ask** when:

- behaviour, a public contract or stored data would have to change
- the document turns out wrong, or code outside it must change
- a guideline does not work in the real code: show where, and propose a new wording
- the same step fails twice

## 7. Check

Follow "5. Check" in build-feature, with these changes:

- The diff runs from before the pin to the finished work.
- **Review:** the document is the spec. For `high`, tell the security reviewer to compare each access check before and after: it must still run on every path.
- **Judge:** its criteria are the goal, each line of "Stays the same", each accepted guideline, and "nothing else changed". Give it the pin's hash and say that what the pinned tests expect must be the same as in that commit. Without commits, save a copy of the pinned tests before step 6 and give it that path. The lines marked "not pinned" go in as they are.

### Gate 2: the finished work

Show, in this order:

1. What is easier now, with one short before and after from the code.
2. The judge's table, with every `NOT CHECKED` first, then what was not pinned.
3. **Read these lines yourself:** at most five places, `file:line`, where a mistake costs most.
4. Where the code still does not follow a guideline, and why.
5. The bugs you found and left alone.

Ask: accept, change something, or drop it. Changes after the yes go through step 7 again. After the yes, offer to write the accepted proposals into the guideline files. Push, open a pull request or merge only on a yes to that exact action. For a release, follow "Gate 3: the release" in build-feature.

## In Codex

Read [codex-agents.md](../code-review/references/codex-agents.md) before the first step that starts an agent.

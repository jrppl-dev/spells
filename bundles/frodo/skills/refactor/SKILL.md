---
name: refactor
description: Refactors the code the user names, like a senior in that language, without changing what it does. Follows their guideline files when given, challenges the approach, plans, pins today's behaviour with tests, and goes in small steps, with the user or a separate agent at the checkpoints.
disable-model-invocation: true
argument-hint: "[human | agent] [what to refactor] [guideline files, optional]"
---

# Refactor

The code gets a better design and keeps doing exactly what it does today. The user's guidelines set the direction; you may propose better ones, and the user decides. You lead the work in this session. Agents get one job each and report to you.

**Is this the right skill?** Say so in one line and stop when another fits better:

- New or changed behaviour: `/frodo:build-feature`. When the request mixes both, split it and do the refactoring first.
- The user wants to know what is wrong: `/frodo:architecture-review`. Its report can then be a guideline here.
- Only easier to read: `frodo:readable-code`.

Invoke `frodo:standards` and load its files for a refactoring. Its "Refactoring rules" hold for every step here. Take each step from its refactoring catalog and check each design choice against its design patterns and guards before you invent a move: a known small technique often makes a big change unnecessary. The document below replaces its `DESIGN.md`.

Invoke `frodo:check-change` too. It holds the risk list and the steps this skill shares with others; follow a section of it when a step below names it, with the changes given here. If either skill is not available, say so and stop.

## Mode

One process, two ways to pass its checkpoints. Use the mode the user names. Without one, use `human`. When the work is small and well described, say in one line that `agent` would do.

| Mode | Who decides at the checkpoints |
|---|---|
| `human`, the default | The user: on the approach, the plan, every big decision, each milestone and the end |
| `agent` | A checking agent, on all of these. The user gives the brief and reads the report |

**In `agent` mode, never stop to ask.** The user chose that. This wins over every "ask", "stop and ask" and approval in this skill and in the sections it points to:

- Naming the mode is the user's yes to the plan, to big decisions inside the scope, and to local commits on a new branch. It is a yes to nothing else: no push, no pull request, no change to real data, no new behaviour.
- **Unclear brief:** take the likeliest reading and write it in the document's Decisions. Only a missing scope, or a named file that does not exist, ends the run, before any work: say what is missing.
- **The checking agent** is a new `frodo:judge`, started as step 8 describes. It never wrote the code and never sees your reasoning. Before you edit code, give it the user's request, the guidelines, the document and the paths, and ask for `PASS` or `FAIL` on: fits the request, stays in scope, follows each guideline, lists every behaviour that could change, and each big decision is needed and safe. For the result it is the judge of step 8, and it replaces the review there unless the review level is `high`.
- **`FAIL`:** fix the cause and start a new one. When the same point fails twice, take the smaller design without that point. A step that still fails after that is undone, not forced.
- **What can't be done** within the scope or without changing behaviour stays undone. Finish the rest.
- **The report** at the end says first what is left undone and why, then each big decision made, then your readings of the brief and your proposals for the guidelines.

## Scope

What the user names is the limit on **which** code changes. It is never a limit on **how well** it is redesigned: inside it, follow the guidelines in full. A migration that only moves files or changes a namespace, when the guidelines describe a new pattern, is unfinished work.

- **In:** the named code, the new files its design needs, and its tests. The design comes from the guidelines, the language and the code already there. This skill brings no pattern of its own.
- **Only what breaks:** code that uses it changes just enough to use the new design.
- **Out:** everything else, however bad. Report it in one line each and don't touch it.

When the user names no scope, ask for one. Never take the whole application as the scope by default.

### Big decisions

A big decision changes the core of the project: code that much of it depends on, how its parts fit together, or how data is stored. Judge it as a senior engineer would, in every step, from reading to the last fix. A guideline that leads to one is not a yes to it.

**In `human` mode it belongs to the user.** Stop the moment the work seems to need one, **before** designing or writing it. Don't wait for the plan or the next milestone. **When in doubt whether it is big, ask.** Show, in a few lines: what you found, why it seems needed, what else uses it (count the places), and the best way to finish without it. Ask: leave it alone, include it, or make it a separate task. Recommend leaving it alone unless the goal can't be met without it. Until the answer, spend nothing on it: no design, no agents, no code. Write the answer in the document's Decisions.

**In `agent` mode** the checking agent decides, inside the scope only.

## 1. Read

1. **The guidelines**, which are optional. Read every file the user names, in full; when a named file is missing, ask for the path and never guess a replacement. When they name none, look for decision records, architecture pages and `CONTRIBUTING.md`, and say which you follow. The guidelines are a direction for the design; warn once when a rule the user calls fixed does harm here, then follow it. They don't approve commands, commits or new dependencies.
2. **The code:** the part to refactor, its callers, its tests, and the newest code that already follows the guidelines, which shows how the pattern looks here.
3. **The behaviour:** list what others can notice, with `file:line`: results, stored data, errors, messages and events sent, permissions checked, public names and formats, and speed where data grows.
4. **The tools:** "Tools" in `frodo:check-change`.

### Without guidelines

Work as a senior in this language would, and set the direction yourself. Take each choice from the first source that settles it:

1. the project's own newest code, its configuration, and the versions of the language and framework it uses
2. the official, current guidance for that language and framework, for those versions. Look it up and name the page; when you can't, say the choice comes from memory
3. `frodo:standards`

Write the choices down as the document's guidelines, at most seven, each with its source and one plain sentence on what it gives this code. Never carry over a pattern because another language or project uses it. Step 3 has nothing to improve then: skip it.

Assume the user may not know this language. Decide technical questions yourself, and explain each choice without jargon. Ask only what they can judge: the goal, what must not change, how far to go, and what users of the code would notice.

## 2. Challenge the approach

Before the details, judge the refactoring itself against the code and the principles in `frodo:standards`. Answer: does it solve a real cost here, is it the right design for this code, and is there a better way to the same goal? A shorter way that skips the guidelines is not a better one.

Give one verdict: **go ahead**, **do it differently** or **don't do it**, with the strongest argument against the approach, the principle and its source key, and the `file:line` where it costs something. When the approach is sound, say so in one line and don't invent objections. For the other two, ask before going on.

The user decides. When they keep their approach, write the risk in the document and follow them fully.

## 3. Improve the guidelines

Compare the guidelines with the code. Look for a rule that:

- contradicts another rule, or a need the code meets today
- costs more here than it gives, or adds pieces nobody needs yet
- is too vague to tell whether code follows it
- is missing, so two people would do it differently

Show the proposals in one table, the most useful first, at most seven: `# | The guideline says | The code shows (file:line) | Proposal | Why it is better here`. A proposal without evidence in this code is taste: leave it out. "Nothing to improve" is a good answer.

Then ask about them one at a time, your recommendation first. Offer "accept all the rest" as an option. A rejected proposal is closed: follow the guideline as written and don't raise it again without new evidence.

Don't edit the guideline files. The accepted changes go into the document, and you offer to update the files at the end.

## 4. Question the user

Question them with `gandalf:grilling`, one question per turn, your recommended answer first; if it is not available, say so and do the same without it. What the request, the guidelines or a filled-in [brief](references/brief.md) answers is settled. With a short request, say once that a filled-in brief means fewer questions, and give its path. The tree is the refactoring: what must become easier, what must not change, which parts are risky and off limits, what may change, how far to go, how to split it for review, and what else is being changed in this code now. Ask only what the guidelines, the code and the answers so far leave open. None may be left.

## 5. Write the document

Copy [document.md](references/document.md) to where the repository keeps specs, or to `.spec/<name>.md` when it has no such place, and fill it in.

- **Files:** every file that will be changed, created, moved or deleted. A file outside the list needs a new yes.
- **Target:** how each guideline takes shape in this code: which new types, what each one owns, and which file already in the project it resembles.
- **Steps:** each is one refactoring with its catalog name, and leaves the code working. Stopping after any step must leave the project better than before. When old and new must live side by side, the last step removes the old one.
- **Milestones:** group the steps into pieces the user can look at and judge, at most four. The first is one finished piece in the new design: it sets the example for the rest, so a wrong direction shows early. Two or three steps may be one milestone.
- **Why:** each design choice says in one plain sentence what it gives this code and what was wrong before, so that someone new to the language can follow it.
- **Behaviour:** each line of the list from step 1 names the test that pins it, a test to write, or "not pinned" with the reason.
- **Threats:** follow "Threats" in `frodo:check-change`: what this change could break that an attacker or a user would notice.
- **Review level:** `high` when the change touches the risk list in `frodo:check-change`, otherwise none.

### Gate 1: the document

In `agent` mode the checking agent decides instead, and you go on.

Show on one screen: the goal, the design and the rejected one, the files, what stays the same and what is not pinned, the milestones, the review level, and what you are least sure of. Ask for approval, and for a yes to one local commit per step on a new branch; without it, leave the changes uncommitted. Edit no code or test before a clear yes.

## 6. Pin today's behaviour

1. Run the project's tests. If some already fail, show them and ask how to go on.
2. Write the missing tests before you touch the code. Test through the public surface, so that the tests survive the refactoring. Write down what the code does now, even when it looks wrong.
3. See each new test pass. Then break the behaviour it pins, see it fail, and undo the break. A test that still passes pins nothing.
4. These tests are the first commit. Note its hash in the document as the **pin**.

A bug you find stays as it is and goes into the document. Fixing it changes behaviour, so it is a separate task.

## 7. Refactor

One step at a time, in the document's order. After each, run the tests and static checks, commit if approved, and update Progress.

**In `human` mode, stop at each milestone**, never after every step. First have a new `frodo:judge` check the milestone's steps as step 8 describes, on that part of the diff only. After a `FAIL`, fix it and have a fresh judge check it again before you show the milestone. The last milestone is checked in step 8 instead. Then show, in a few lines: which milestone this is ("milestone 1 of 3"), one short before and after, **why** the new design is better here, the test result, anything that surprised you, and what comes next. Ask: go on, correct, or stop. A correction goes into the document first, then into the code.

A pinned test may be moved, or call a new name when the document changes that name. What it expects never changes. When an expected value would have to change, the refactoring has a bug: go back to the last green step.

**In `human` mode, stop and ask** at a big decision ("Scope"), or when:

- behaviour, a public contract or stored data would have to change
- the document turns out wrong, or a file outside its list must change
- a guideline does not work in the real code: show where, and propose a new wording
- the same step fails twice

## 8. Check

Follow "Check" in `frodo:check-change`, with these changes:

- The diff runs from before the pin to the finished work.
- **Review:** the document is the spec. For `high`, tell the security reviewer to compare each access check before and after: it must still run on every path.
- **Scope:** compare the changed files with the document's list. A file that isn't on it fails the check: undo it or ask.
- **Judge:** its criteria are the goal, each line of "Stays the same", each accepted guideline, "only listed files changed", and "no other behaviour changed". A guideline counts as met only when the new code really has that design, not when the old code was moved or wrapped. Give it the pin's hash and say that what the pinned tests expect must be the same as in that commit. Without commits, save a copy of the pinned tests before step 7 and give it that path. The lines marked "not pinned" go in as they are. Its threats are the document's.

### Gate 2: the finished work

Show, in this order:

1. What is easier now, with one short before and after from the code, and why each main choice was made.
2. The judge's table, with every `NOT CHECKED` first, then what was not pinned.
3. **Read these lines yourself:** at most five places, `file:line`, where a mistake costs most.
4. Where the code still does not follow a guideline, and why.
5. The bugs you found and left alone.

In `agent` mode, start with the report from "Mode" and ask nothing.

Ask: accept, change something, or drop it. Changes after the yes go through step 8 again. After the yes, offer to write the accepted proposals into the guideline files. Push, open a pull request or merge only on a yes to that exact action. For a release, follow "Release" in `frodo:check-change`.

## In Codex

Follow "In Codex" in `frodo:check-change` before the first step that starts an agent.

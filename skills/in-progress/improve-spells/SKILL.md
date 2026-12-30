---
name: improve-spells
description: Improves the instructions of Spells by comparing the code Claude writes with and without them, on the same feature and the same refactor. The person and a council review the code blind, then change one rule and prove it helped. Starts only when the person calls it by name.
disable-model-invocation: true
argument-hint: "[feature | refactor | both]"
---

# Improve Spells

Models get better, so a rule that helped last year may do nothing today, or do harm. This finds out with code, not opinions.

You run the steps. The person decides three times: which code is better, which rule changes, and whether the change is merged. Run everything from a checkout of the Spells repository, with `python3 skills/in-progress/improve-spells/scripts/lab.py <command>`, called `lab` below.

Needs: `claude`, `codex` signed in, `git`, `php` and `composer`. This version compares code written by Claude. Codex only sits on the council.

## What keeps it fair

- Each session starts in a new copy of a small PHP app, in a temporary folder. It loads nothing from the computer, the account or another project: only Claude, or Claude with the rules and coding skills of one committed version of Spells. When anything else loads, `lab` stops.
- Both sides get the same task, model and permissions. Nobody can answer questions during a session.
- Never open `key.json`, `tries/` or `council/` before `lab reveal`, and never tell the person what you think of the code before they choose. What you say would steer them.

## 1. Agree on the cost

One round is one task. With 3 tries it is 6 coding sessions, then up to 18 short reviews: 12 by Claude and 6 by Codex. Say the number of sessions for what the person asked and wait for a yes. For a first run, offer `--tries 1`: 2 coding sessions and 6 reviews for each task. One try shows how it works. It proves nothing about a rule.

## 2. Write the code

```sh
lab new feature --setups none HEAD --tries 3 --model opus
lab run <round>
```

Do the same with `refactor`. `HEAD` is the last commit, so commit a rule before testing it. Sessions take minutes: run them in the background. If some fail, show the error, then run the same command again to do only those.

## 3. The person reviews blind

`lab page <round>` makes a page with code A and code B. Open it for them, or publish it as a private page when they are on another device. Ask which one they would merge, A, B or tie, and why. Then `lab choose <round> A "<their words>"`.

It comes before the council because the council judges with ideas close to those in Spells, and may prefer Spells for its style. The person is the only independent check.

## 4. The council reviews blind

`lab council <round>`. Opus, Sonnet and Codex each compare every pair twice, with the order swapped. A member who changes their mind with the order counts as a tie. Code that fails the checks loses without a vote. If a member is missing or signed out, stop and ask. Never replace one silently.

Then `lab reveal <round>` shows who wrote what.

## 5. Debate

Start with the result in one sentence, then where the person and the council disagree. Take one point at a time. `lab debate <round> "<question>"` asks all three members with the names known.

Look for the cause in Spells before proposing anything:

| What happened | Try |
|---|---|
| Claude alone did as well | Delete the rule |
| Spells was worse | Delete or reword the rule that caused it |
| The rule exists but was not followed | Reword it, or move it to where it is read |
| Both made the same mistake | Add a rule, or a check when a tool can catch it |

End with **one** change that the person picks. Two at once hide which one worked. A rule must help in any project: never name this app or its classes, and never write the answer to a task into Spells.

## 6. Prove it

Commit the change on a new branch, with the person's yes. Compare the old Spells with the new one on **both** tasks, 3 tries each:

```sh
lab new feature --setups main HEAD --council-only
lab new refactor --setups main HEAD --council-only
```

| Result over both tasks | Then |
|---|---|
| New wins more pairs than it loses, loses neither task, and fails no more checks | Better |
| A deleted rule: it ties or wins, and fails no more checks | Better, with less to read |
| Anything else | Undo it and go back to step 5 |

Three tries are a strong hint, not proof. Say so. Stop after 3 changes without a better result, and report what was learned.

## 7. The person approves

Show the change, the two tables from `lab reveal`, what it costs in time and money, and what was not tested. Open the pull request only after their yes, and follow `CONTRIBUTING.md`. Put the result in its description, because the rounds stay in `local/improve-spells/`, which is never committed.

## Add a task

Create `tasks/<name>/task.md` and `tasks/<name>/checks/*Test.php`, extending `LabTestCase`. The task says what people see, never how to build it. Checks use only the web pages, the API and the database, so they work with any design. On the untouched app, checks for a feature must fail and checks for a refactor must pass.

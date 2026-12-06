---
name: harness-eval
description: Measure whether a change to an agent configuration (instruction files, skills, hooks) makes agents write better code, with blind pairwise runs on a fixture repository. Run only when explicitly invoked.
disable-model-invocation: true
---

# Harness eval

A **probe** tests one hypothesis about an agent configuration: one rule change, run against a fixed task and compared blind with the best earlier run. The tooling is bundled in this skill's `scripts/`; its `README.md` is the source of truth for the scripts, task layout and isolation, so read it first and keep this skill to the method. Results live in the target repo under `.scratch/eval/`, never in the skill.

## Target
A fixture repository the user names (ideally a small project with planted defects; `ADDING-TASKS.md` explains how to build one). Tasks are in `<repo>/.scratch/eval/tasks/`, results in `.scratch/eval/runs/` and `.scratch/eval/LEDGER.md`. If the repo has no `.scratch/eval/`, create it from the README layout before the first run.

Fixtures that live on GitHub are cloned into `~/.spellbook-auxiliary/<name>` (override with `$SPELLBOOK_AUXILIARY`), deliberately outside the harness home so agents working there never load fixture code or its history by accident. Use a public fixture repository the user names; clone it there when the folder is missing and ask for the URL if it cannot be reached. Never commit the defect catalogue or expectations to a public fixture (`ADDING-TASKS.md`, "Neutral repo").

## Input
The skill measures; the agents under test implement. It takes either a task id to run, a hypothesis to probe, or a scenario to turn into a new task. A scenario ("a bug fix where the rule lives in three controllers") becomes a task directory through `ADDING-TASKS.md`; the change it asks for is made only by the eval agents in their sandboxes and by the reference solution in a scratch clone, so the fixture's history stays at its planted state.

## Steps
1. **Hypothesis.** Write in one line which loss you are trying to fix, citing the run and category from `LEDGER.md` or `runs/pairwise.tsv`, and which rule change should fix it. One rule change per probe; two at once make the result unattributable.
2. **Rule edit.** Make the change in the configuration under test, in the place every agent in the flow reads (a rule only a reviewer sees never reaches the author). Commit it when the configuration is in git, and list its files in `EVAL_CONFIG_FILES`: `config/version.txt` records the commit and the dirty-file count, and an uncommitted rule makes the run unattributable.
3. **Cost gate.** State the plan with its cost and get the user's yes. Every run is a full agent session and every pairwise judgment is a reviewer session; give a range from a first run's `metrics.json` once one exists, and say the cost is unknown before that. Runs fail when a spend limit is reached; `run.sh` then exits 3 and writes `INVALID`.
4. **Run.** `EVAL_VARIANT=configured scripts/run.sh <task-dir> claude` (`native` for the baseline). At most 3 runs in parallel. A task needs a baseline at the same `BASE`: when the ledger has no native or earlier run for it, run one first.
5. **Check each run** before judging: no `INVALID`; `acceptance.log` ends in `exit=0` or its failures are understood; `audit-paths.txt` empty (anything else is an isolation leak, so the run is void); `diff.patch` not empty. A void run is re-run, never judged.
6. **Judge.** `scripts/pairwise.sh <probe-run> <best-run> 3`. Compare only runs of the same task, base and model. Read the replies in `runs/pairwise/` for the deciding evidence per category, not only the counts. Absolute scores from `blind-score.sh` are noise; use pairwise.
7. **Decide.** The probe wins when it takes overall in at least 2 of 3 judgments. Confirm a win with 3 more runs and a second task before calling the rule an improvement; a single run is anecdote. A loss: name the category and the evidence that decided it, and that becomes the next hypothesis.
8. **Record** one row in `LEDGER.md`: date, task, the two runs, the configuration commit, result per category, decision. The ledger holds results; write them nowhere else unless the user asks.
9. **Clean up** the sandboxes of judged runs (`rm -rf` on the `wt` link target). Ask before deleting anything else in the sandbox folder.

Done when the ledger row is written and the user has the result, the deciding evidence and the next hypothesis.

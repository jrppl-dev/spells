# Three judges

A deeper review: three judges review the same changes alone, then try to disprove each other. They read and report; nobody edits. This needs Claude Code. In Codex, say so and offer the normal review.

## 1. Prepare

Work in a new folder inside the session's temporary directory, never in the repository.

1. Save the diff and the spec text there, and write `brief.md` with:
   - the paths of the diff, the new untracked files, the spec and the five reference files from step 1 of `SKILL.md`
   - the commit list
   - the role: "You are a senior software engineer and solution architect. Judge the solution as well as the lines, and name the refactors to do."
   - the job: read `code-review.md` in full, then review every axis yourself, one after another, with its gate, tiers and output
   - the overrides from step 3 of `SKILL.md`
2. Run `codex login status`. If it fails, go to "When a judge fails" before starting any judge.

## 2. Review alone

Start all three together. No judge sees another's work.

| Judge | How |
|---|---|
| Claude 1 | `spells-base:reviewer` agent, `model: "opus"`, `effort: "high"` |
| Claude 2 | `spells-base:reviewer` agent, `model: "sonnet"`, `effort: "high"` |
| Codex | `codex exec --ephemeral -s read-only -m gpt-6.2-sol --effort high -C <repository> -o <folder>/codex-review.md - < <folder>/brief.md`, in the background |

Always name the models: without `-m`, Codex can pick Astra, its most expensive one. Never use Fable or Astra. When a newer Sol is out, use it.

Codex writes its output file only when it ends, so wait for its process, not for the file.

Without the `reviewer` agent, use a general agent with the same brief.

## 3. Discuss

1. Merge repeats into one numbered list. Note privately who raised each finding.
2. Send each judge the findings it did not raise, without saying who did. Ask it to try to disprove each one in the code and answer `holds`, `holds with a change` (right, once the small change it names is made), `wrong` or `unsure`, with file, line and reason. When only running something or its documentation can settle it, such as how Docker or Git behaves, the answer is `unsure`, with what would settle it.
   - Claude judges: continue the same agent, or start a new one with the brief and its own review.
   - Codex: a new `codex exec` run with the same options, its own output file, and the brief, its review and the findings as input.

One round only.

## 4. Decide

Raising a finding counts as `holds`, and so does `holds with a change`: include the change when the code confirms it. Read the cited code yourself for every finding: votes are leads, not proof. When reading cannot settle one, check the official documentation or run a harmless command in a throwaway folder. If neither is possible, keep it under Disputed, marked "not checked".

- **Agreed:** at least two say `holds`, and the code confirms it.
- **Unclear names and useless comments:** one judge is enough. They are agreed unless they pass "Names and comments" in `code-review.md`.
- **Dropped:** the code shows it is wrong, whatever the votes.
- **Disputed:** everything else. Give both sides in one line each, and your own view.

Then follow `prove.md` for each agreed Must-fix about behaviour.

## 5. Design it twice

When an agreed finding is a big design problem, one whose fix moves a responsibility between modules or changes a public contract, sketch two or three really different solutions yourself. Compare them in a small table: what changes, what gets simpler, what it costs, how hard it is to undo. Recommend one. For a deeper study of one module's interface, offer the `codebase-design` skill.

## 6. Report

Report in chat only, in the output format of `code-review.md`, with a `Judges` column such as `3/3`. Then the disputed findings, the compared solutions, the refactors to do, and one line with how many findings were dropped.

## When a judge fails

A judge fails when it is missing, signed out, out of quota, stops with an error or returns nothing. Stop, name the judge, show its error, and ask whether to retry or go on with two. Never replace a judge silently, and never call the result a three-judge review when one is missing.

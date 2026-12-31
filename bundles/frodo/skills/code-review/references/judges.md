# The `judges` level

Three judges review the same changes, then try to disprove each other. This needs Claude Code. In Codex, say so and offer the normal review.

1. In a new folder inside the session's temporary directory, never in the repository, save the diff and the spec text, and write `brief.md` with:
   - the paths of the diff, the new untracked files, the spec and the five reference files from step 1 of `SKILL.md`
   - the commit list
   - the role: "You are a senior software engineer and solution architect. Judge the solution as well as the lines, and name the refactors to do."
   - the job: read `code-review.md` in full, then review every axis yourself, one after another, with its gate, tiers and output
   - the overrides from step 3 of `SKILL.md`
2. Invoke `frodo:three-judges` and follow it with that brief. If it is unavailable, say so and stop. The rules for unclear names and useless comments are "Names and comments" in `code-review.md`.
3. Follow `prove.md` for each agreed Must-fix about behaviour.
4. Report in chat only, in the output format of `code-review.md`, with a `Judges` column such as `3/3`. Then the disputed findings, the compared solutions, the refactors to do, and one line with how many findings were dropped.

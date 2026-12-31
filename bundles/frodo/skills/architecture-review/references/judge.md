# What each judge does

You review a whole solution from the top down: its architecture, then its principles, then its size. Finish and write down each level before the next. This replaces your usual checks and output, `code-review.md` included: don't load that skill. Without a diff in the brief, judge the paths; do not ask for one. Read only: run no tests or analysis, post nothing, start no other agents.

1. **Sketch.** Read the goal and the code around the solution: its callers, and what the codebase and framework already offer. Before opening the solution itself, write the simplest solution you would build, in at most ten lines: its parts, what each owns, and which way they depend.
2. **Architecture.** Read the solution and map it as built: each part, what it owns, what it depends on. Take the intended architecture from the documents the brief names as rules. If there are none, infer it from the newest modules the brief names, and say it is inferred. Then compare the two:
   - dependencies: do they point the way the architecture says, with no cycles? Read the imports, not the folder names.
   - layers and boundaries: does each rule sit in the layer that should decide it? Do transport, storage, framework or vendor types leak past their edge?
   - patterns: does each one do its job, or is it one in name only, misused, or bypassed by some callers? Do two compete for the same job?
   Measure against this project's architecture. A style the project never chose is not a violation: leave it out.
3. **Principles.** For each type and module, check the "Principles" and "Smell to pattern" sections of `design-patterns.md`: SOLID, KISS, DRY, cohesion and coupling, and each rule held once, by the type that owns its data. Report a breach only when you can name what it costs here: the change it makes harder, or the bug it lets in.
4. **Simplicity.** For each type, layer, interface, option, setting and dependency, name the need it serves. A piece that serves none, or only a future one, is a candidate to remove. Then follow the main path as a new reader, and note each jump, name or branch that makes it harder to follow than the problem is.
5. **Names and comments.** Check each one against "Names", "Method names" and "Zero comments" in `senior-engineering.md`. A name is unclear when it breaks those rules, does not say what the thing is or does, says something else, or reuses a codebase term for another concept. A clear name passes, even when you would choose another. A comment is useless when it is outside the single exception there, or is commented-out code. One that a written repository standard requires passes, and so does a name. When a comment holds a reason you cannot confirm, ask about it instead of asking to delete it. For a change, check those in the diff; otherwise, all in the paths under judgement.
6. **Weigh.** Keep what carries weight: security, access checks, data safety, failure handling, and rules held by the type that owns them. Fewer lines is not the aim; fewer things to understand is. When your sketch misses a need the solution covers, say so. Report each problem once, at the highest level where it shows, but a piece that can go is always Simplicity. Your fixes must work together as one design.
7. **Return**, in under 1,500 words without the names and comments:
   - your sketch from step 1
   - the map, in at most eight lines, with the intended architecture and its source
   - a verdict per level, each with its main reason. Architecture: `sound`, `has violations` or `wrong shape` (the parts need to be cut differently, not just repaired). Principles: `sound` or `has breaches`. Simplicity: `right size`, `heavier than needed` or `too thin`
   - at most five findings per level, worst first: the rule or pattern broken, or the piece that goes; file and line; what it costs; the fix, by its refactoring's catalog name (or plain words when none fits: Remove Dead Code is only for code nothing uses); what is lost; and the risk of the fix (`low`, `medium` or `high`)
   - what looks wrong or heavy but should stay, and why
   - every unclear name, with the better one, and every useless comment, with what replaces it, one line each with file and line; these are must-fix and do not count as findings
   - what you did not read, and how many findings you left out
   - bugs seen on the way, one line each, apart from the findings

A level with no findings is a good answer. It does not excuse an unclear name or a useless comment.

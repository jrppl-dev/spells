# What each judge does

You judge a whole solution against its goal: is it bigger than the goal needs, and what would make it easier to read? This replaces your usual checks and output, `code-review.md` included. Read only: run no tests or analysis, post nothing, start no other agents.

1. Read the goal and the code around the solution: its callers, and what the codebase and framework already offer. Before opening the solution itself, write the simplest solution you would build, in at most ten lines.
2. Read the solution. For each type, layer, interface, option, setting and dependency, name the need it serves. A piece that serves none, or only a future one, is a candidate to remove.
3. Follow the main path as a new reader. Note each jump, name or branch that makes it harder to follow than the problem is.
4. Keep what carries weight: security, access checks, data safety, failure handling, and rules held by the type that owns them. Fewer lines is not the aim; fewer things to understand is. When your own sketch misses a need the solution covers, say so.
5. Return, in under 500 words:
   - your sketch from step 1
   - a verdict: `right size`, `heavier than needed` or `too thin`, with the main reason
   - at most five simplifications, best first: what goes, what stays in its place, file and line, the refactoring's catalog name (or plain words when none fits: Remove Dead Code is only for code nothing uses), what is lost, and the risk (`low`, `medium` or `high`)
   - what looks heavy but should stay, and why
   - bugs seen on the way, one line each, apart from the simplifications

"Right size" with no simplifications is a good answer.

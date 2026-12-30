---
name: standards
description: Engineering standards for source code (coding rules, engineering and refactoring gates, design patterns, code smells and their refactorings, bad/good examples, source keys). Invoke whenever the task designs, writes, changes, reviews or gives an opinion on source code. Not for configuration, docs, notes, tickets or harness work that involves no code.
---

# Engineering standards

Load only what the task needs. Paths are relative to this skill's directory; if a file is missing or unreadable, say so and stop rather than work from memory.

1. Always, for code work: read `references/senior-engineering.md` (precedence, code rules, engineering and refactoring gates).
2. Design, a review, a refactoring or smell fix, or any change the design gate covers: also read `references/design-patterns.md` (principles, patterns, legacy versus current, smell to pattern), and `references/examples.md` before writing the design note or the review findings.
3. A refactoring or smell fix, a review that checks for smells, or a smell listed in the design gate's Analysis: also read `references/refactoring.md` (definitions, smell-to-refactoring moves). New code on clean code does not need it.
4. Only to check or add a citation (a bracketed key such as `[R2 ch. 3]`): read `references/sources.md`. To find or check a source, use the research skill when it is available, and quote only text read in the source itself.
5. The task is to make existing code easier to read: also invoke the readable-code skill.

Policy guards and the user's explicit instruction outrank these files (see the precedence section in `senior-engineering.md`). Repository conventions found in the code are evidence; build and test commands come from the repo.

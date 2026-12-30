---
name: standards
description: Engineering standards for source code (coding rules, engineering and refactoring gates, bad/good examples, source keys). Invoke whenever the task writes, changes, reviews or gives an opinion on source code. Not for configuration, docs, notes, tickets or harness work that involves no code.
---

# Engineering standards

Load only what the task needs. Paths are relative to this skill's directory; if a file is missing or unreadable, say so and stop rather than work from memory.

1. Always, for code work: read `references/senior-engineering.md` (precedence, code rules, engineering and refactoring gates).
2. Design, new types, a new endpoint or field, refactoring, mapping layers or a smell fix: also invoke the code-design-patterns skill (design and refactoring catalog), and read `references/examples.md` before writing the design note.
3. Only to check or add a citation (a bracketed key such as `[R2 ch. 3]`): read `references/sources.md`. To find or check a source, use the research skill when it is available, and quote only text read in the source itself.
4. The task is to make existing code easier to read: also invoke the readable-code skill.

Policy guards and the user's explicit instruction outrank these files (see the precedence section in `senior-engineering.md`). Repository conventions found in the code are evidence; build and test commands come from the repo.

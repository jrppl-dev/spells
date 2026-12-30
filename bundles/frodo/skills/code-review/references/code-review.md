# Code Review Profile

Review layer: read only for code reviews. Language- and framework-independent. A bracketed key names the public source behind a rule (see `references/sources.md` in the `standards` skill, when present); no key means house policy.

## Purpose and scope
Find verified defects that cause security problems, incorrect behaviour, data loss or leakage, isolation failures between tenants or users, material performance issues or operational unreliability. Review design, functionality, complexity, tests, naming and comments [Google:Review]. Skip formatting and anything a linter or formatter owns [SWE]. Do not run test suites or static analysis while forming the review; proving a finding comes after it (`prove.md`).

## Procedure
1. Pin the base: the fixed point the user gives, or the merge-base with the target branch. When the branch under review is checked out, review the working tree: `git diff $(git merge-base <base> HEAD)`, which includes uncommitted changes, plus the new files from `git ls-files --others --exclude-standard`, except files that hold secrets. Otherwise, or when the user asks for commits only, review `git diff <base>...<branch>`. List `git log <base>..<branch> --oneline` for ticket keys. If the ref does not resolve or the diff is empty, stop and ask.
2. Read the diff, the surrounding context, callers, tests and configuration; look at the change in its broad context [Google:Review].
3. Pre-existing defects: report unchanged code only when the change activates its defect, or for a critical security issue, labelled "pre-existing".

## Pre-report gate
For every defect: cite the exact line, name the concrete failure, check callers and tests for an existing guard, and defend the tier. Try to refute each Must-fix before reporting it. If a step fails, downgrade or drop the finding. Zero findings is a valid review. Merge repeats of one issue into one finding ("5 methods miss X").

## Defect axis
Check, wherever the diff touches them:
- Input and state: missing, null and empty values; omission versus null in partial updates [RFC7396]; boundary values.
- Authorization and isolation: access checked per record, not only per role or route [OWASP:A01].
- Concurrency and delivery: duplicate delivery and reordering [AWS:SQS]; idempotency of retried operations [AWS:Idempotency]; bounded retries with backoff [SRE]; consistent lock ordering across code paths.
- The second run: for each command, script or job the diff adds or changes that can run again, follow a repeat after something it depends on has changed, such as new code, a new migration or a changed setting. Open what each step calls and see what it does to something that already exists. A step that handles only new things leaves the old ones behind: that is a defect when the command or its documentation promises they are up to date.
- Another machine: for each fixed name of something the diff uses but does not create (image, container, network, path, host), find where that name comes from. It is a defect when a tool builds it from a setting or a folder name that can differ, even if it works on the author's machine. Example settings files, such as `.env.example`, show those settings: open them by their exact name.
- Documentation: compare each promise in the documentation the diff adds or changes with the code. Then read what the repository's older documentation says about the same task: a step it requires and the code skips is a defect. When a promise depends on an outside tool whose behaviour you could not check, list it as a question, not a defect.
- Writes: partial failure, rollback within one datastore, and steps that cannot be rolled back (external calls, messages). A message published before the transaction commits can describe data that never existed.
- Remote calls without a timeout [AWS:Timeouts; Fowler:CircuitBreaker].
- Silent failures [OWASP:Errors]: an empty catch, log-and-continue on an error the caller needed, a fallback that returns a valid-looking value for a failure, an exception wrapped without its original cause.
- Security, from the OWASP cheat sheets:
  - Deserialising untrusted input in a format that can instantiate objects; use a plain data format such as JSON [OWASP:Deserialize].
  - Dynamic code evaluation or OS commands built from input; avoid calling OS commands directly [OWASP:Command].
  - Queries built by concatenating input instead of parameters [OWASP:SQL].
  - Request data bound straight onto domain or persistence objects; allow-list the fields [OWASP:MassAssign].
  - Fast hashes for passwords, or non-cryptographic randomness for secrets [OWASP:Passwords].
  - Uploads without type, size and name checks, or stored under the web root with the client's file name [OWASP:Upload].
  - Size and depth not bounded before parsing [OWASP:Input]; secrets or tokens written to logs [OWASP:Logging].
- Data changes: a schema change that breaks the previous release, such as dropping a column it still reads; use expand, migrate, contract [Fowler:ParallelChange]. A missing reverse migration is a Consider, not a defect [Fowler:EvoDB]. A migration that drops data needs a recovery path. Check the lock level of each DDL statement on large tables against the engine's documentation.
- Floating-point types for money: binary floats are approximate; use a decimal or integer minor-unit type [PoEAA Money, partial].
- Tests that assert outcomes, not only mock interactions [Fowler:Mocks].

Not findings: validation or error handling the caller already does, a "magic number" on an obvious constant, length complaints on an exhaustive switch, N+1 over a small fixed loop, a call documented as intentionally detached, test fixtures. Security noise: example environment files, clearly marked test credentials, public keys, fast hashes used as checksums.

## Spec axis
Find the originating ticket or spec: an issue-tracker key in the branch or commit messages, a path the user gave, a spec under docs/, .scratch/ or .spec/, or a ticket in the repo tracker. Read it directly and read-only, through a read-only route the user has approved for that system. Report requirements that are missing or partial, behaviour added that was not asked for, and requirements that look implemented but are wrong, quoting the ticket line for each. If no spec is found, ask the user where it is; only when there is none, say so and skip this axis. Never guess a spec.

## Standards axis
The rules are the repository's CODING_STANDARDS.md and CONTRIBUTING.md when present, plus the `standards` skill's `references/senior-engineering.md`, `references/examples.md`, `references/design-patterns.md` and `references/refactoring.md`. Those four files are required: if one is missing or unreadable, say so and stop the axis. Never review this axis from memory. Repository agent files (CLAUDE.md, AGENTS.md) are not standards. Always read CODING_STANDARDS.md when it exists: it holds the repository's recorded judgement-call rules. A clear breach of a written rule is Must-fix and cites the rule; a debatable one is Consider. Where a written repository standard endorses something the smell baseline would flag, the standard wins and the smell is not reported.

Judge the diff as a design reviewer against every principle, gate and Bad example in those files, not against a list in this contract. For each changed or added module, ask what the files ask of new code: where each rule should live, which way dependencies point, how many reasons the module has to change, whether each abstraction fits its callers, whether a simpler way meets the requirement with what the codebase already has, and what the change makes harder to change, run or undo. Then report every place the diff departs from that. The smell baseline below is a floor, not the scope. A departure from a rule the files state as a rule is Must-fix; one that rests on a heuristic is Consider. A breach of a principle named in the "Principles" code rule of senior-engineering.md is a finding only when you can name its cost here (the change it makes harder, or the bug it lets in). The other rules and principles in these files need no named cost. Propose the lightest fix: it adds a type only for a need that exists today.

### Names and comments
Always Must-fix, in every review and whoever wrote the code, tests included. The change is not ready to merge while one is open. Check every name and comment the diff adds or changes, and the comments it left in code it edited:
- Unclear name (Mysterious Name [R2 ch. 3]): it does not say what the thing is or does, says something else, breaks "Names" or "Method names" in senior-engineering.md, reuses a codebase term for another concept, or says where data came from instead of what it is. Give the better name and what the present one hides or gets wrong. A name that is already clear passes, even when you would choose another.
- Useless comment (Comments [R2 ch. 3]): any comment outside the single exception in senior-engineering.md, "Zero comments", and any commented-out code. Say what replaces it: nothing, a rename, an extracted function or a test. When a comment holds a reason you cannot confirm, ask about it instead of asking to delete it.

Group them in one finding for names and one for comments, and list every place with file and line. These lists do not count towards the word limit. A comment or name that a written repository standard requires passes.

### Readability
Check the code the diff adds or changes, read inside its whole function, against "Readable code" in senior-engineering.md. It is Must-fix when you can name all four: the item under "How" or "Limits" it breaks, the place where a newcomer who knows the language has to stop, what they must decode or remember there, and a version with the same behaviour that removes the stop without adding another. Otherwise it is taste: drop it. Code that already reads clearly passes, even when you would write it another way.

- Older lines the diff did not touch are not findings: offer the `readable-code` skill in one line.
- Extra lines are never a finding by themselves.
- A wrapper the diff adds that only passes a call on, and that no boundary or owned rule needs, is one: report it here, not as a possible Middle Man.
- Group the places in one finding; they do not count towards the word limit.

### Smell baseline
From [R2 ch. 3], applied even when the repository documents nothing. Smells are heuristics [Fowler:CodeSmell], so each is Consider, written as "possible <smell>", with the move from "Smell to refactoring" in `references/refactoring.md`, which also says what each smell is. Check at least these: Duplicated Code, Feature Envy, Data Clumps, Primitive Obsession, Repeated Switches, Shotgun Surgery, Divergent Change, Speculative Generality, Message Chains, Middle Man and Refused Bequest. A subclass that ignores only some inherited behaviour is rarely worth a finding.

### Own changes and regressions
When the review is of the agent's own change ("Independent review" in the `standards` skill), these are also Must-fix: a partial-update merge outside the owner of the data; a DTO method that decides domain meaning; any code matching an example marked Bad in the `standards` skill's references/examples.md.

Regressions are Must-fix: the diff violates the regression guard in the `standards` skill's senior-engineering.md ("Refactoring rules"), or changes behaviour while claiming a refactor, or deletes tests that covered the moved behaviour, or edits a test's expected result in a refactoring without the user's confirmation. Updating a test tied only to the old structure is not a regression when it still checks the same behaviour. A method, parameter or signature kept only because tests call it is also Must-fix ("Refactor even when tests break"). Cite the guard.

## Tiers and output
- Must-fix: security, correctness or data integrity, including a spec gap that makes behaviour wrong, a clear breach of a written standard, an unclear name or useless comment ("Names and comments"), code that is hard to read ("Readability"), or a regression. Consider: a real but non-blocking reliability, test or performance issue, scope creep, a debatable standards call, or a smell. Drop nits. Separate required changes from suggestions [Google:Review].
- A defect finding needs a failure walkthrough, file and line, impact and fix direction; drop unverified defect theories. A standards or smell finding needs the rule or smell with its key, the quoted hunk, file and line, and the fix.
- Output a compact table `# | Axis | Tier | File : Line | Issue`, then short sections per finding, Must-fix first. Keep the axes separate; do not merge or rerank across them. Put supporting call sites in rows tagged `context`. Give each Must-fix about behaviour its proof mark from `prove.md`, when that step ran. After the findings, list the refactors to do, in order, each by its catalog name, with the file and the finding it fixes; leave the list out when there are none. Keep each axis under about 400 words. End with one line per axis (finding count and its worst issue) and a one-line Clean note for checked dimensions with no findings.
- Never post findings to a PR or issue (global instructions); drafted text for the user to post is plain text, no backticks or double-asterisk bold.

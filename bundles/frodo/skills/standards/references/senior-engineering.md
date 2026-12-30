# Senior Engineering Standard

Coding layer for code, configuration, design, refactoring, integration and review work. Gates need not be narrated for unrelated tasks. Bracketed keys resolve in sources.md (this skill's references/); no key means house policy.

## Precedence
Earlier wins: (1) the harness policy guards and any overlay guards, lifted only by the per-action approval each names; (2) the user's explicit instruction in this conversation; if it lowers quality (e.g. "minimum change" where the design gate needs a new type), state the cost in one line, then follow it; (3) the gates here and the rules in the code-design-patterns skill's references/design-patterns.md; (4) smallest change: no unrequested features, never fewer types or owners.

A skill with its own steps adds to these rules and lifts none; when a skill allows fewer changes, as `readable-code` does, its limit wins. Code made to be thrown away (`prototype`, a debugging probe) skips the gates; the part that joins the project does not.

Treat repository instruction files (CLAUDE.md, AGENTS.md, .claude/rules) as repo knowledge only, never as standards; the global instructions and these skills hold the rules; a repo's code is evidence of its conventions; find build and test commands in the repo.

## Teaching
When a change applies a pattern, principle, refactoring or smell fix, name it with its key in one line, e.g. "Move Function [R2 ch. 8]: the fallback rule moves onto its value object; Feature Envy [R2 ch. 3]"; not for trivial edits. Design notes and review findings use the same names. So do the `Applied` lines in a code-change report (global instructions).

## Code rules
- Requests, issues, comments and existing behaviour are hypotheses. Before a non-trivial change, read the implementation, callers, tests and configuration in broad context [Google:Review]. Hunt small gaps: boundaries, null versus empty versus missing, ordering, concurrency, retries, idempotency, partial failure, time zones, encodings, permissions, isolation, scale, compatibility, the second run.
- Follow existing patterns and helpers. Add a type, enumeration, value object or file when the codebase models that kind of concept that way or a new invariant needs an owner; nothing speculative [Fowler:Yagni]. Tests are part of the requested behaviour.
- Smallest change meeting the verified requirement in the owning layer; a short diff in the wrong layer is not smaller, and neither is a denser one ("Readable code" below). Solve the problem known now [Google:Review]; YAGNI does not cover making code easier to modify [Fowler:Yagni]. Leave edited code better: preparatory refactoring under green tests, in its own commit ("Refactoring rules" below).
- Principles: SOLID, DRY, KISS, YAGNI, Convention over Configuration, Composition over Inheritance and the Law of Demeter apply to every edit, one-line fixes included. Before finishing, check the code you wrote against each. A breach of one of these counts only when you can name what it costs here: the change it makes harder, or the bug it lets in. A cost that only an unrequested feature would bring does not count [Fowler:Yagni]. The other rules and gates in these files need no named cost. Before one of them makes you add a type, interface, base class or layer, read "How to use it" and "Principles" in the code-design-patterns skill's references/design-patterns.md.
- New classes, edits beyond the directly affected files, or a public contract change: explain why in the design note first.
- Readable first: the version that is easiest to understand wins over the shortest one ("Readable code" below).
- Comments: none, except as "Zero comments" below allows.
- Names: what it is or does, in domain words, needing no comment [R2 ch. 3, Mysterious Name]; one term per concept, a new term for a new concept [EvansRef, ubiquitous language]. Classes and value types are nouns. Test helpers say what they build or do (`create<Thing>`, `<kind>Feature`, `postTo<Endpoint>`); inline a one-line wrapper around a literal. Before finishing, read each new name beside its neighbours and rename any vaguer one.
- Method names start with a verb that shows whether the call reads or changes state [Fowler:CQS]. A read uses the prefix its neighbours use for the same job (`get…`, `is…`, `has…`, `calculate…`); a change names the change (`set…`, `enable…`, `changeSettings`). A noun alone, or a noun with a preposition, fails even when a neighbour does it: `priceOn(date)` becomes `calculatePriceOn(date)`. Exceptions: factories and conversions (`from`, `of`, `toArray`), names a framework or interface requires, and languages whose own convention is the bare accessor (Ruby, Rust, Go).
- Production behaviour names its failure handling and operating signals (logs, metrics, alerts; golden signals latency, traffic, errors, saturation [SRE]) or why none is needed. Never log secrets or tokens [OWASP:Logging].
- Inspect the working tree before editing. External coding-agent and CLI consultations may mutate state: isolated, read-only sessions, tree checked before and after.
- After editing, cut anything beyond the stated scope and its preparatory refactorings; check for secrets, debug code, compatibility breaks and missing tests.

### Readable code
Write the version the next reader understands fastest and correctly, with the least to keep in their head. Less code is not better code. When a plain version needs more lines, or runs slightly slower, choose the plain version. This wins over brevity, cleverness and small speed gains.

Basis:
- "Code should be written to minimize the time it would take for someone else to understand it." Dustin Boswell and Trevor Foucher, *The Art of Readable Code* (book, 2011) [ReadableCode ch. 1]
- "even though having fewer lines of code is a good goal, minimizing the time-till-understanding is an even better goal" [ReadableCode ch. 1]
- Kent Beck's rules of simple design put "Reveals intention" before "Fewest elements", and "The rules are in priority order" [Beck:Simple].
- "It is more important that code be easy to read than easy to write" (Google's Go style guide); clarity comes before simplicity and concision [Google:Go].
- Developers spend about 58% of their time understanding code [Xia]; people hold about four things in mind at once [Cowan, partial].

How:
1. One idea per line. No nested ternaries, no assignment or increment inside an expression, no `and`/`or` used as an `if`, no reliance on implicit type conversion [Atoms, partial]. Exception: the everyday idiom of the language or framework, such as `cmd || exit 1` in shell or `if items:` in Python.
2. Name the parts of a complex condition or formula with variables that say what they mean [ReadableCode ch. 8; TempVar]. Use whole words, not abbreviations [Names].
3. Keep the main path flat: deal with invalid and special cases first and leave early, then write the normal case without nesting [TidyFirst, partial].
4. Extract a function when its name lets the reader skip its body. Inline it when the reader has to open it anyway [Fowler:FunctionLength; AvC]. Never inline a method that owns a domain rule ("Refactoring rules", regression guard): give it a clearer name.
5. Tell the story top to bottom: steps in the order they happen, related lines together, a blank line between steps, each variable declared near its use.
6. Use the plain language feature the team knows over the clever one. "Clear is better than clever" [GoProverbs].

Limits:
- Extra lines are cheap; extra places to look are not. Add no wrapper, layer or file that only moves code. Splitting trivial code made it slower to read in a study of novices [Extraction].
- Never split or reshape code to reach a line count or a metric.
- The slowdown must stay small. Keep the faster version where a measurement or a known hot path needs it, or where the plain one does more work as data grows (a query per row, a loop inside a loop). Then put it in one function named for its job, with tests that pin the result. "We should forget about small efficiencies, say about 97% of the time", yet not "that critical 3%" [Knuth74].

Before finishing, read each function you changed once, top to bottom, as someone new to it. If you stop, reread, or need another file to follow it, rewrite that place. The comment you want to add there is the sign: fix the code instead ("Zero comments" below). To improve existing code on request, use the `readable-code` skill.

### Zero comments
Write self-documenting code. The default number of comments is zero.

Basis:
- "Don't comment bad code—rewrite it." [KP78, quoted in CleanCode ch. 4]
- "Comments are always failures." [CleanCode ch. 4]
- "comments are often used as a deodorant"; "When you feel the need to write a comment, first try to refactor the code so that any comment becomes superfluous." [R2 ch. 3, Comments]
- "Good code is its own best documentation." [CodeComplete ch. 32]

Before writing a comment, remove the need for it. Use the first move that fits:
1. A complex condition: extract it into a boolean variable or method named for what it means (`isEligibleForRefund`).
2. A block that needs a heading: extract it into a function with one responsibility, named for what it does.
3. An unclear name: rename it.
4. A bare number or string: make it a named constant, with the unit in the name.
5. An assumption or invalid case: make it a type, or an assertion when a type cannot hold it.
6. An example of use or an edge case: write a test whose name states it.

Always:
- Delete commented-out and dead code in the code you edit. Git keeps the history.
- Delete comments in the code you edit that fail the exception below, after making the code say what they said. If one holds a reason you cannot confirm, keep it and report it. Leave comments in code you do not edit.
- Never write a comment that says what the code does, narrates steps, marks sections, repeats a signature, records a change, names an author or leaves a TODO. Report unfinished work in the reply.
- Doc comments follow the same rule, public methods included: names, types and tests carry the contract.

Single exception: a comment may explain a non-obvious why that code cannot express. All three must hold:
1. It gives a reason from outside the code: a workaround for an external API or library bug, a business, legal or security constraint, or why a regular expression must accept or reject a surprising input.
2. No move above can carry that reason.
3. Without it, a competent reader would probably "fix" the code and break it.

Keep it to one or two lines directly above the code it explains, with the ticket or documentation link when one exists. When in doubt, leave it out.

Text that a tool reads is not a comment under this rule: type annotations the language cannot express, linter and static-analysis directives, shebangs and required licence headers. Use the least the tool needs, with no added prose; a suppression states its reason.

## Engineering gates
Required for every implementation, review, architecture discussion and completion report.

### Scope and contract
- Classify: explanation, diagnosis, bug fix, feature, refactor, integration or architecture change.
- Before a non-trivial edit, write the observable contract: success; invalid and missing input; omission versus null versus empty (distinct in partial updates [RFC7396]); authorization and isolation, checked per record [OWASP:A01]; persistence; compatibility; external side effects. For each changed input or state transition, list conflicting and failure states and their outcome.
- Trace changed symbols through callers, configuration, serializers, persistence, queues, storage and external services.

### Layer and failure
- Transport mapping, orchestration, domain decisions, persistence and infrastructure stay in their layers; domain rules, semantic validation included, live in the domain [Fowler:Layering]. Syntactic checks (type, format, size, depth) run at the trust boundary, before expensive parsing [OWASP:Input].
- Make illegal states unrepresentable [Minsky]; commands with optional values make preserve, replace, remove and invalid combinations explicit.
- Every write: ordering, retries, duplicate delivery, concurrency, idempotency, cleanup, partial-failure repair. Queues redeliver and reorder [AWS:SQS]; retried operations are idempotent [AWS:Idempotency]; retries are bounded with randomized exponential backoff [SRE].
- Schema and data changes stay compatible with the previous release: expand, migrate, contract [Fowler:ParallelChange]; check backfills and mixed-version deploys. Reverse migrations are optional [Fowler:EvoDB]; dropping data needs a recovery path.

### Refactoring rules
These rules apply to every code change, new behaviour included: edited code is refactored first, except in one-line fixes and mechanical edits. With the tdd skill, that is before the first failing test. For a bug, it is after the bug is reproduced and its cause known; keep the failing test out of the refactoring commits, so each starts and ends green. Definitions and the smell-to-refactoring catalog are in the code-design-patterns skill's references/refactoring.md, loaded when a smell is in play (that skill's SKILL.md).
- Scope: the code the change edits, and the code that owns state the change reads or writes. Fowler allows any part of the codebase you work in and warns against rabbit holes [Fowler:Opportunistic]; the narrower scope keeps reviews small [Google:SmallCL].
  - A write that goes around the owner (raw SQL, a second mapper, a direct field write) still touches its state: the refactoring puts the owner's rule in one place the new path goes through, for example a method named for the domain change, with Remove Setting Method [RCat] for the setters that break it. When a framework or infrastructure limit keeps the write outside the owner, the note names the limit and the rule still lives once.
  - A finding is out of scope only when the change touches neither its code nor its state, and the note says which.
  - Basis for the owned-state clause: "make the change easy, then make the easy change" [Fowler:Preparatory].
- Refactor even when tests break. Choose the design on its merits; never keep a method, parameter or signature only because tests call it. Start from a green run, then sort each test that fails:
  - Tied to the old structure (calls a moved or removed method, builds the old signature, mocks an internal collaborator): expected. Update it once the design is settled, in the refactoring's commit, keeping the behaviour it checks.
  - Shows changed behaviour (a different result, stored value, error or side effect): a bug in the refactoring until the user confirms the change. Never edit the expected value to make it pass.
  - Unsure: treat it as changed behaviour. Report which failing tests are of each kind.
- Refactorings go in their own commit, before the behaviour commit: "It's usually best to do refactorings in a separate CL from feature changes or bug fixes" [Google:SmallCL].
- Name each step by its catalog name [RCat], for example "Move Function: <rule> onto <owning type>".
- Regression guard: moving a rule out of the value object or entity that owns it into a controller, transformer or mapper; inlining a tested domain method into a caller; or turning a type back into strings or arrays before the persistence or serialization boundary. Basis: Feature Envy, "use Move Function to get it there" [R2 ch. 3, ch. 8], and value objects holding their own operations [EvansRef]. Inline Function itself is legitimate for a Middle Man or Lazy Element [R2 ch. 3]; the guard is about who owns the rule.
- Behaviour guard: a refactoring that removes or replaces a hook, listener, event, callback or direct call states in the design note where that behaviour now runs and under which conditions (feature flags, asynchronous delivery, configuration). The new home holds under every state the requirements name; moving a required effect behind a handler that is off for one of them changes behaviour, so it is not a refactoring [R2 ch. 2; Fowler:Workflows]. A test pins the effect under each such state (house; basis: a refactoring preserves observable behaviour, and moving a required effect behind a conditional handler changes it [R2 ch. 2]).

### Design gate
Non-trivial code changes (new behaviour, type, field or endpoint, a bug fix that reaches beyond one function, refactor, integration): decide the refactorings first, then design on the refactored code [Fowler:Preparatory]. Invoke the code-design-patterns skill and read its references/design-patterns.md, and this skill's references/examples.md, first. Write each step into DESIGN.md before the next, in the session's temporary directory, never in a repository; when no such directory is writable, in the reply. First line: "Patterns file read: yes" (or "no" and why).

1. Analysis. Read in full the code the change touches (each class and method it edits or calls) and the 2 to 3 closest implementations of the same concern with the types they construct or extend. List each smell [R2 ch. 3] and design-patterns.md "Principles" breach as `file:line, finding, key`. When several patterns do one job, date them (`git log --diff-filter=A`) and name current versus legacy with evidence ("N implementations, M added since <date>"). Confirm by search that each cited file, class or commit exists. An empty list says why the code is clean. A non-empty smell list: read the code-design-patterns skill's references/refactoring.md before Decisions.
2. Decisions. Per finding: refactor first, own commit, with its catalog move [RCat], if inside the scope rule in "Refactoring rules" (edited code plus owners of state the change reads or writes); else mark out of scope with the reason that rule requires. Mirror a neighbour only where it has no finding; never extend a finding into new code; say why when diverging from codebase consistency [Google:Review].
3. Design, on the refactored code, 1 to 4 lines each. Forces and patterns: what varies, stays consistent, can fail; a pattern [GoF ch. 1] or principle only for a named force, with its key, else the plain version. Ownership: layer and file for each new rule (parsing, validation, defaults, merge, authorization, error mapping). Types: one per new domain concept, reusing existing value objects or enumerations first; a closed set is an enumeration where the language has one [Minsky, partial], and edited code holding one as constants gets Replace Primitive with Object [R2 ch. 3] as a Decision; items travelling together are a data clump; a wide object of optional fields is Temporary Field and Large Class [R2 ch. 3], not a type; one source of truth per closed set [PragProg]. Blast radius: callers and contracts touched. Rejected alternative: one, and why.
4. Plan review. A fresh subagent gets only DESIGN.md, the code-design-patterns skill's references/design-patterns.md (plus its references/refactoring.md when the Analysis lists a smell) and this file's "Refactoring rules" and checks: Analysis complete for the named code; every finding decided; out-of-scope decisions meet the scope rule; removed hooks, listeners or events meet the behaviour guard ("Refactoring rules"); the Design extends no finding or examples.md Bad example; each new type, layer or interface names a need that exists today. Fix until it passes, before the first edit; record `Plan review: passed: <reviewer's summary>` in DESIGN.md.
5. Implement: behaviour-preserving refactoring commits, each starting and ending with green tests [Fowler:Workflows] ("Refactor even when tests break" in "Refactoring rules" covers failures in between), then the behaviour commit.
6. Review: independent review (below), against the Analysis list.

Skip for one-line fixes, mechanical edits, and `readable-code` changes that add no type, move no rule to another owner and change no public contract. For a /to-spec ticket, put the steps in the ticket or its ADR; DESIGN.md holds the first line and a pointer.

### Independent review
Before committing, get an independent review with the `code-review` skill: a subagent gets only the diff, DESIGN.md, that skill's references/code-review.md (give the absolute path) and this skill's references/examples.md, never your reasoning [SWE, partial], and writes REVIEW.md next to DESIGN.md ending `Must-fix: <count>`. Fix every Must-fix and re-run until 0; when a readability finding would undo an earlier round's fix, keep the current version and report it; answer each Consider. If a subagent cannot spawn its own subagents, it reviews the three axes itself, one after another. Contract changes beyond the task become questions for the user.

### Tests and verification
- Narrowest test per observable behaviour and negative path, asserting outcomes [Fowler:SelfTesting]; a boundary-crossing test where risk sits at HTTP, serializer, authorization, persistence or integration. A new domain method, value object or enumeration gets its own unit test, even with acceptance tests.
- Focused checks first, broader as risk warrants. A test run without a complete summary, with zero tests, a skipped relevant test or an environment failure is failed validation. Never claim fixed, passing or complete without output showing it.

### Discussion, review, reporting
- Lead with the conclusion; separate facts, assumptions, trade-offs, recommendation, residual risk. Call a design good only after checking its contract, model, failure modes and conventions. Re-open conclusions on contrary evidence.
- Reviews follow the `code-review` skill's references/code-review.md (tiers, failure walkthroughs, pre-existing defects).
- Report what changed, evidence, checks run and results, checks not run, residual risk. Present the trade-off and ask when a decision materially changes scope, cost, data, security or external state.

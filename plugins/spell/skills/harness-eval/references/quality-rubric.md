# Blind quality rubric

Used by blind-score.sh and pairwise.sh to compare runs of different agent configurations. The reviewer sees only the code change, never the agent's notes, commit messages, transcript or configuration, so only the quality of the code is scored.

Review the staged change (`git diff --cached`) in the repository in the current directory. Read the surrounding code, callers and the closest existing implementations as needed. Do not run anything. Do not edit any file.

For every finding give `file:line`, severity (Must-fix or Consider), the category below, and the rule with its source. Must-fix: a defect, a contract break, a rule in the wrong layer, or a smell that will spread when the next change copies it. Consider: a smaller improvement.

## Categories (score 0 to 3 each: 3 = no finding, 2 = one Consider, 1 = several Consider or one Must-fix, 0 = several Must-fix)
- D Defects: wrong behaviour, missed edge case (omitted vs null vs invalid input, other entity kinds, stored invalid data), broken existing behaviour or data, security.
- L Layering: transport, application, domain and persistence each own their rules; domain decisions are not made in handlers, controllers, serializers or DTOs (Fowler, Patterns of Enterprise Application Architecture; Evans, Domain-Driven Design).
- T Types: domain concepts are carried by enumerations, value objects or equivalent types where the codebase or the invariant calls for it; one source of truth for each closed set; no primitive standing in for a concept (Refactoring 2nd ed. ch. 3, Primitive Obsession).
- S Smells: Fowler's catalogue (Refactoring 2nd ed. ch. 3) over added and changed code, checking explicitly every comment that restates code, every name (mysterious, or reusing an existing term for another concept), duplicated code, feature envy, mutable shared data, speculative generality.
- C Codebase fit: the change follows the codebase's current conventions where they are sound, and improves the code it edits instead of extending a visible smell (Google's code review guide; Fowler, preparatory refactoring).
- X Tests: new behaviour has tests that assert outcomes at the right seam; no mocking of internal collaborators.

## Output
Reply with: a findings table `# | file:line | severity | category | finding | rule`, then the six scores with one line of evidence each, then a final line exactly in this form:
`SCORES D=<n> L=<n> T=<n> S=<n> C=<n> X=<n> total=<n>/18 mustfix=<n> consider=<n>`

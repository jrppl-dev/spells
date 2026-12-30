# Blind quality rubric

Used by pairwise.sh to compare runs of different agent configurations. The reviewer sees only the code change, never the agent's notes, commit messages, transcript or configuration, so only the quality of the code is judged.

## Categories
- D Defects: wrong behaviour, missed edge case (omitted vs null vs invalid input, other entity kinds, stored invalid data), broken existing behaviour or data, security.
- L Layering: transport, application, domain and persistence each own their rules; domain decisions are not made in handlers, controllers, serializers or DTOs (Fowler, Patterns of Enterprise Application Architecture; Evans, Domain-Driven Design).
- T Types: domain concepts are carried by enumerations, value objects or equivalent types where the codebase or the invariant calls for it; one source of truth for each closed set; no primitive standing in for a concept (Refactoring 2nd ed. ch. 3, Primitive Obsession).
- S Smells: Fowler's catalogue (Refactoring 2nd ed. ch. 3) over added and changed code, checking explicitly every comment that restates code, every name (mysterious, or reusing an existing term for another concept), duplicated code, feature envy, mutable shared data, speculative generality.
- C Codebase fit: the change follows the codebase's current conventions where they are sound, and improves the code it edits instead of extending a visible smell (Google's code review guide; Fowler, preparatory refactoring).
- X Tests: new behaviour has tests that assert outcomes at the right seam; no mocking of internal collaborators.

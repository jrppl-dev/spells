# Refactor <what>

Review level: <none | high>, because <reason>. Branch: <name>. Pin: <hash, after step 6>.

## Goal
<What becomes easier, and for whom. One or two sentences.>

Scope: <the code the user named>
Off limits: <risky parts the user named, and every shared type this work touches the edge of>
Out of scope, seen on the way: <file:line, one line each>
Risk the user accepted: <only when they kept an approach you advised against>

## Guidelines
Files: <paths>

| # | Rule we follow | From |
|---|---|---|
| 1 | <can be seen to hold or not in the code> | <file, "proposal, accepted by the user on <date>", or the source you chose it from> |

Rejected proposals: <one line each>

## Stays the same
| # | Behaviour | Where | Pinned by |
|---|---|---|---|
| 1 | <result, stored data, error, event, permission, format, speed> | <file:line> | <test, or "not pinned: reason"> |

## Design
Now: <at most five lines>
After: <at most ten lines: the parts, and who owns each rule>
New types: <each one, what it owns, and the file in this project it resembles>
Why: <one plain sentence per choice: what was wrong before, what this gives>
Rejected: <the other design, and why it lost>

## Files
| File | Changed, new, moved or deleted | Why |
|---|---|---|

## Steps
| # | Refactoring, by its catalog name | Files | How to undo it | Milestone |
|---|---|---|---|---|

Milestones: <at most four; the first is one finished piece in the new design>

## Threats
<What could go wrong, the answer, and what shows it. Or "none", with the reason.>

## Tools
| Job | Tool | Command or name | Gap |
|---|---|---|---|

## Decisions
<Date, decision, who made it. Mark the user's own words and your own calls.>

## Bugs found, not fixed
<file:line, input, what happens.>

## Progress
<Step, state, last check and its result.>

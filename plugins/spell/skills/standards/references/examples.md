# Examples

Loaded by the design gate with the spell:code-design-patterns skill's references/design-patterns.md. Each example shows one rule that agents repeatedly break, as a bad and a good version in language-neutral pseudocode. The rule and its key are in that design-patterns.md or in senior-engineering.md; this file only illustrates them.

## 1. A partial update is applied by the owner of the data
Rule: design-patterns.md, "Mapping layers and type flow"; [Fowler:TellDontAsk].

Bad: the controller merges field by field, or calls a generic merge on the owner.
```
controller.update(request, task):
    policy = request.policy ?? task.policy
    limit  = request.limit  ?? task.limit
    options = task.optionsWith(arrayOf(request.policy))   // generic merge of raw values
    save(task.copy(policy, limit, options))
```

Good: the controller maps input to one domain change; the owner applies it.
```
controller.update(request, task):
    change = SettingsChange.from(request)        // which fields were sent, already typed
    task.changeSettings(change)
    save(task)

Task.changeSettings(change):
    if change.has(policy): this.policy = change.policy
    if change.has(limit):  this.limit  = change.limit
```

## 2. A name replaces a comment
Rule: senior-engineering.md, Code rules, Comments; [R2 ch. 3, Comments].

Bad:
```
// Upper bound of the signed INT column
const MAX = 2147483647
// only the flags that were sent
fn providedFlags(request)
```

Good:
```
const MAX_SECONDS = 2 ** 31 - 1
fn requestedActionChanges(request)
```
The second name says what the value is, not where it came from.

## 3. A DTO carries shape, not rules
Rule: design-patterns.md, "Enterprise patterns" (DTO holds shape only); Feature Envy [R2 ch. 3].

Bad: a factory on the DTO decides domain meaning.
```
ActionDto.fromFlag(name, enabled):
    return ActionDto(name, enabled ? STATUS_ON : STATUS_OFF)
```

Good: the owner of the meaning decides it.
```
Task.enableAction(name)  / Task.disableAction(name)
```

## 4. An enumeration is the single source of a closed set
Rule: senior-engineering.md, design gate, Types; [PragProg]; Replace Primitive with Object [R2 ch. 3].

Bad: the enum exists, but the old constant list is kept and filled from it, or the value is checked and then passed on as a string.
```
enum Policy { REQUIRED, OPTIONAL }
const POLICIES = [Policy.REQUIRED.value, Policy.OPTIONAL.value]
task.policy = request.policy                   // still a string
```

Good: callers use the enum; the type flows to the persistence boundary.
```
enum Policy { REQUIRED, OPTIONAL }
task.policy = Policy.from(request.policy)
```

## 5. A value object is kept, not unwrapped
Rule: design-patterns.md, "Mapping layers and type flow" (types flow to the boundary).

Bad: `limit = TimeLimit.fromSeconds(request.limit).seconds()`
Good: `task.changeLimit(TimeLimit.fromSeconds(request.limit))`, unwrapped only when stored.

## 6. Invariants live in the constructor
Rule: design-patterns.md, "Domain-driven design building blocks" (value object).

Bad: `static fromInput(raw) { check start <= end; return new DateRange(parse(raw.start), parse(raw.end)) }` with an unchecked `private constructor(start, end)`: a later `fromStorage(row)` skips the check.
Good: `private constructor(start, end) { check start <= end }` and `static fromInput(raw) { return new DateRange(parse(raw.start), parse(raw.end)) }`, where `parse` checks only the raw input (type, format, required keys).

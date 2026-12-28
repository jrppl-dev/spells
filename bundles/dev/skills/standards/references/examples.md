# Examples

Loaded by the design gate with the code-design-patterns skill's references/design-patterns.md. Each example shows one rule that agents repeatedly break, as a bad and a good version in language-neutral pseudocode. The rule and its key are in that design-patterns.md or in senior-engineering.md; this file only illustrates them.

## 1. A partial update is applied by the owner of the data
Rule: design-patterns.md, "Mapping layers and type flow"; [Fowler:TellDontAsk].

Bad: the controller merges field by field, or calls a generic merge on the owner.
```
controller.update(request, recipe):
    difficulty = request.difficulty ?? recipe.difficulty
    servings   = request.servings   ?? recipe.servings
    labels = recipe.labelsWith(arrayOf(request.difficulty))   // generic merge of raw values
    save(recipe.copy(difficulty, servings, labels))
```

Good: the controller maps input to one domain change; the owner applies it.
```
controller.update(request, recipe):
    change = RecipeChange.from(request)        // which fields were sent, already typed
    recipe.applyChange(change)
    save(recipe)

Recipe.applyChange(change):
    if change.has(difficulty): this.difficulty = change.difficulty
    if change.has(servings):   this.servings   = change.servings
```

## 2. A name replaces a comment
Rule: senior-engineering.md, Code rules, Comments; [R2 ch. 3, Comments].

Bad:
```
// Longest time the oven timer accepts, in minutes
const MAX = 240
// only the toppings the customer picked
fn toppingsFromForm(order)
```

Good:
```
const MAX_BAKE_MINUTES = 4 * 60
fn getChosenToppings(order)
```
The second name says what the value is, not where it came from.

## 3. A DTO carries shape, not rules
Rule: design-patterns.md, "Enterprise patterns" (DTO holds shape only); Feature Envy [R2 ch. 3].

Bad: a factory on the DTO decides domain meaning.
```
ToppingDto.fromFlag(name, isExtra):
    return ToppingDto(name, isExtra ? PORTION_DOUBLE : PORTION_NORMAL)
```

Good: the owner of the meaning decides it.
```
Pizza.addTopping(name)  / Pizza.addDoubleTopping(name)
```

## 4. An enumeration is the single source of a closed set
Rule: senior-engineering.md, design gate, Types; [PragProg]; Replace Primitive with Object [R2 ch. 3].

Bad: the enum exists, but the old constant list is kept and filled from it, or the value is checked and then passed on as a string.
```
enum Difficulty { EASY, HARD }
const DIFFICULTIES = [Difficulty.EASY.value, Difficulty.HARD.value]
recipe.difficulty = request.difficulty         // still a string
```

Good: callers use the enum; the type flows to the persistence boundary.
```
enum Difficulty { EASY, HARD }
recipe.difficulty = Difficulty.from(request.difficulty)
```

## 5. A value object is kept, not unwrapped
Rule: design-patterns.md, "Mapping layers and type flow" (types flow to the boundary).

Bad: `bakeTime = BakeTime.fromMinutes(request.bakeTime).minutes()`
Good: `recipe.changeBakeTime(BakeTime.fromMinutes(request.bakeTime))`, unwrapped only when stored.

## 6. Invariants live in the constructor
Rule: design-patterns.md, "Domain-driven design building blocks" (value object).

Bad: `static fromInput(raw) { check start <= end; return new DateRange(parse(raw.start), parse(raw.end)) }` with an unchecked `private constructor(start, end)`: a later `fromStorage(row)` skips the check.
Good: `private constructor(start, end) { check start <= end }` and `static fromInput(raw) { return new DateRange(parse(raw.start), parse(raw.end)) }`, where `parse` checks only the raw input (type, format, required keys).

## 7. A method name says whether it reads or changes
Rule: senior-engineering.md, Code rules, Method names; [Fowler:CQS].

Bad: nothing says whether the call reads the price or sets it.
```
Product.priceOn(date)
Product.discount(percent)
```

Good:
```
Product.calculatePriceOn(date)    // reads, changes nothing
Product.applyDiscount(percent)    // changes the product
```

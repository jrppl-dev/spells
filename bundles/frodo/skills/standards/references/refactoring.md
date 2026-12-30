# Refactoring catalog

Loaded for a refactoring or smell-fix task, for a review that checks smells, and whenever the design gate's Analysis (senior-engineering.md) lists a smell. Keys in brackets resolve in sources.md. The house rules for refactoring (scope, own commit, catalog names, regression guard, behaviour guard) are gates in senior-engineering.md, "Refactoring rules"; this file holds definitions and moves only.

## Definitions [R2; Fowler:Workflows]
- Refactoring is a small behaviour-preserving change: "You only refactor with green tests" [Fowler:Workflows], which means starting from a green run, not keeping a poor design because tests call it (standards skill, "Refactoring rules", "Refactor even when tests break"); self-testing code comes first [R2 ch. 4; Fowler:SelfTesting].
- Two hats: "You can only wear one hat at a time": either refactor or add behaviour [R2 ch. 2; Fowler:Workflows]. Switching hats every few minutes is normal.
- Preparatory refactoring: when the code resists the change, "begin by refactoring the existing code into the shape you now know is the right shape", then make the change [Fowler:Workflows; Fowler:Preparatory]. Beck: "make the change easy (warning: this may be hard), then make the easy change" [Beck:Tweet].
- Litter-pickup refactoring and the Boy Scout Rule: "Always leave the code better than when you found it" [Fowler:Workflows]; "Always check a module in cleaner than when you checked it out" [CleanCode].
- Characterization test: when the edited code has no test, first pin "your system's actual behavior" [Feathers].

Moves for code that is hard to read, by what stops the reader, are in the readable-code skill.

## Smell to refactoring [R2 ch. 3]
The 24 smells of the 2nd edition with the moves the chapter prescribes. Refactoring names follow [RCat]; 1st-edition names are in parentheses where they differ. "Smells don't always indicate a problem" [Fowler:CodeSmell].
- Mysterious Name: Change Function Declaration (Rename Method), Rename Variable, Rename Field. "When you can't think of a good name for something, it's often a sign of a deeper design malaise."
- Duplicated Code (the same code structure in more than one place): Extract Function (Extract Method), Slide Statements, Pull Up Method.
- Long Function: Extract Function, Replace Temp with Query, Introduce Parameter Object, Preserve Whole Object, Replace Function with Command, Decompose Conditional, Replace Conditional with Polymorphism, Split Loop.
- Long Parameter List: Replace Parameter with Query, Preserve Whole Object, Introduce Parameter Object, Remove Flag Argument, Combine Functions into Class.
- Global Data: Encapsulate Variable.
- Mutable Data: Encapsulate Variable, Split Variable, Slide Statements, Extract Function, Separate Query from Modifier, Remove Setting Method, Replace Derived Variable with Query, Combine Functions into Class, Combine Functions into Transform, Change Reference to Value.
- Divergent Change (one module changed for several unrelated reasons): Split Phase, Extract Function, Move Function, Extract Class.
- Shotgun Surgery (one change forces small edits across many modules): Move Function, Move Field, Combine Functions into Class, Combine Functions into Transform, Split Phase, Inline Function, Inline Class.
- Feature Envy (a function that talks more to another module's data than to its own): Extract Function on the envious part, then Move Function (Move Method).
- Data Clumps (the same few data items together in several places): Extract Class, Introduce Parameter Object, Preserve Whole Object. Replacing two or more fields with the new object already pays off.
- Primitive Obsession (a primitive standing in for a domain concept): Replace Primitive with Object (Replace Data Value with Object, Replace Type Code with Class); for type codes that select behaviour, Replace Type Code with Subclasses followed by Replace Conditional with Polymorphism; Extract Class or Introduce Parameter Object for primitives that travel together.
- Repeated Switches: Replace Conditional with Polymorphism. The smell is the same switch or if-cascade in several places, not a single switch.
- Loops: Replace Loop with Pipeline.
- Lazy Element: Inline Function, Inline Class, Collapse Hierarchy.
- Speculative Generality (hooks and special cases for things that are not required): Collapse Hierarchy, Inline Function, Inline Class, Change Function Declaration, Remove Dead Code.
- Temporary Field (a field set only in some circumstances): Extract Class, Move Function, Introduce Special Case (Introduce Null Object).
- Message Chains (long navigation through intermediate objects): Hide Delegate, or Extract Function and Move Function to push the use down the chain. Hiding every link turns each intermediate object into a middle man.
- Middle Man (half a class's methods delegate elsewhere): Remove Middle Man, Inline Function, Replace Superclass with Delegate, Replace Subclass with Delegate.
- Insider Trading: Move Function, Move Field, Hide Delegate, Replace Subclass with Delegate, Replace Superclass with Delegate.
- Large Class: Extract Class, Extract Superclass, Replace Type Code with Subclasses.
- Alternative Classes with Different Interfaces: Change Function Declaration, Move Function, Extract Superclass.
- Data Class: Encapsulate Record, Remove Setting Method, Move Function, Extract Function. Exception: the result record of a distinct phase, such as the intermediate structure after Split Phase.
- Refused Bequest (a subclass refuses the superclass interface or part of what it inherits): Push Down Method and Push Down Field. When the subclass reuses behaviour but refuses the superclass interface: Replace Subclass with Delegate or Replace Superclass with Delegate (Replace Inheritance with Delegation). "Nine times out of ten this smell is too faint to be worth cleaning."
- Comments: Extract Function, Change Function Declaration, Introduce Assertion. "When you feel the need to write a comment, first try to refactor the code so that any comment becomes superfluous". What may stay: "Zero comments" in senior-engineering.md.

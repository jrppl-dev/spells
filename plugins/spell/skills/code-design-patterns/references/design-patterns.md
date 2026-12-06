# Design Principles and Patterns

Loaded by the design gate in the spell:standards skill's senior-engineering.md for non-trivial code changes. It is a decision aid and a shared vocabulary, independent of language and framework. Keys in brackets resolve in the spell:standards skill's references/sources.md; a rule with no key is local policy and states its basis where it has one; `(unverified)` marks a source whose text was not checked. When a change applies an entry, name it and its key in the reply.

## How to use it
1. Name the forces first. "Consider what should be variable in your design" [GoF ch. 1]. Also name what must stay consistent and what can fail.
2. Apply a pattern only for a named force. "A design pattern should only be applied when the flexibility it affords is actually needed"; patterns add indirection, "and that can complicate a design" [GoF ch. 1]. With no force named, the plain version is the answer.
3. Rule of three: extract duplication at the third occurrence (Don Roberts, in [R2], unverified at page level). Exception: a closed set of values or an invariant gets one owner at the first copy, because DRY is about knowledge, not repetition count [PragProg].
4. The codebase's current direction wins (see "Legacy versus current patterns").
5. A pattern that costs more code than the problem it solves is the wrong choice; say so and use the plain version [GoF ch. 1].

## Principles
- Single Responsibility: "each software module should have one and only one reason to change"; "gather together the things that change for the same reasons" [Martin:SRP]. Heuristic with no traced source: try to describe the module without "and".
- Open-Closed: "open for extension, but closed for modification" [Meyer, partial]. The signal "the same switch on a type in several places" comes from Repeated Switches [R2 ch. 3], not from Meyer.
- Liskov Substitution: a subtype keeps what holds for the base type: no strengthened preconditions, no weakened postconditions, no new exceptions [Liskov, partial]. Type checks and empty overrides are heuristic signals (house).
- Interface Segregation: "Keep interfaces small so that users don't end up depending on things they don't need" [Martin:SOLID].
- Dependency Inversion: "High level modules should not depend upon low level details" [Martin:SOLID]. Declaring the interface in the client's package, apart from its implementation, is Separated Interface [PoEAA].
- DRY: "Every piece of knowledge must have a single, unambiguous, authoritative representation within a system." Not all code duplication is knowledge duplication: identical code with different intent stays separate [PragProg].
- YAGNI: a capability presumed for the future "should not be built now"; it "does not apply to effort to make the software easier to modify" [Fowler:Yagni]. Giving a real invariant an owner today is modifiability work, not a presumed feature (house inference).
- KISS: the least machinery that solves the stated problem. An aphorism of aerospace origin with no software source.
- Tell, Don't Ask: "Don't get values from an object, transform them, and then stick them back. Make the object do the work" [PragProg]. Fowler notes it can remove useful query methods and does not apply it rigidly [Fowler:TellDontAsk].
- Law of Demeter: "Only talk to your friends" [LoD].
- "Favor object composition over class inheritance" [GoF ch. 1].
- Immutability: "Treat the value object as immutable" [EvansRef; Fowler:ValueObject]. Immutability by default for other types is house policy.
- Fail fast: "when a problem occurs, it fails immediately and visibly" [Shore].
- Make illegal states unrepresentable [Minsky]; parse input into types that carry what was checked instead of validating and discarding [King].
- Command-Query Separation: a query does not change observable state; a command changes state and returns no value. Meyer and Fowler accept exceptions such as a stack pop [Fowler:CQS].
- High cohesion, low coupling [Stevens, partial].
- "Source code dependencies can only point inwards" [Martin:Clean].

## Architecture styles
- Layering: presentation, domain and data. "Get as much logic as you can into a domain layer"; the domain layer holds "validations and calculations" [Fowler:Layering]. Syntactic checks of type and format also run where input crosses a trust boundary [OWASP:Input]. A controller or handler that decides business rules has moved domain logic into presentation [Fowler:Layering; EvansRef, Layered Architecture].
- Hexagonal (ports and adapters): "A port identifies a purposeful conversation"; a technology-specific adapter converts between the outside and the core [Cockburn]. Onion: "all coupling is toward the center" [Palermo]. Clean Architecture is the same family with the inward dependency rule [Martin:Clean]. Keeping framework and vendor types out of the core entirely is house strictness; the sources say inner code must not depend on outer details.
- Domain-driven design building blocks [EvansRef]:
  - Entity: distinguished by identity, not attributes.
  - Value object: no identity, immutable, side-effect-free operations; equality by value [Fowler:ValueObject]. Its invariants are checked in the one constructor every creation path goes through, private where the language allows; named constructors only parse raw input into the constructor's types and delegate, so a second named constructor cannot skip a rule (house; basis: parsing turns input into a type that carries the guarantee [King]).
  - Aggregate: its boundary governs transactions and distribution; consistency rules apply synchronously inside it.
  - Domain service: a significant process that is "not a natural responsibility of an entity or value object".
  - Repository: query access to aggregates in the ubiquitous language.
  - Factory: creation of an internally consistent aggregate or a complex value object.
  - Domain event: "something happened that domain experts care about" (in the 2015 Reference, not the 2003 book).
  - Bounded context, ubiquitous language, anticorruption layer: "an isolating layer to provide your system with functionality of the upstream system in terms of your own domain model."
  - Specification: Evans 2003, ch. 9 (unverified).
- CQRS: "for most systems CQRS adds risky complexity"; use it only on specific portions of a system [Fowler:CQRS]. Event sourcing records every change as an event; use it for audit, replay or temporal queries [Fowler:EventSourcing]. Saga and transactional outbox solve multi-service transactions and atomic publish [Richardson]; use them only when the system is actually distributed (house).
- Enterprise patterns [PoEAA]: Service Layer, Data Mapper, Active Record, Unit of Work, Repository, Gateway. A Data Transfer Object in PoEAA "carries data between processes in order to reduce the number of method calls"; inside one process such DTOs "are actually harmful" [Fowler:LocalDTO]. A request or response model at a transport edge is a different idiom: it holds shape only, never rules (house).

## Creational patterns [GoF]
- Abstract Factory: "Provide an interface for creating families of related or dependent objects without specifying their concrete classes." Use when a family of products must be used together.
- Builder: "Separate the construction of a complex object from its representation so that the same construction process can create different representations." A builder that replaces a constructor with many optional parameters is Bloch's variant [Bloch, partial], not the GoF intent.
- Factory Method: "Define an interface for creating an object, but let subclasses decide which class to instantiate." Two different idioms are often confused with it: a static factory method or named constructor, which Bloch says "is not the same as the Factory Method pattern" [Bloch, partial], and a simple factory (one function that picks the class), which is not a GoF pattern.
- Prototype: "Specify the kinds of objects to create using a prototypical instance, and create new objects by copying this prototype." Use when instances differ only in a few combinations of state.
- Singleton: "Ensure a class only has one instance, and provide a global point of access to it." GoF call it "an improvement over global variables". Later critics (Hevery, Button, Yegge; unverified, reported by Wikipedia) object to its hidden global state and test difficulty. Prefer one instance created and passed in by the composition root (house).

## Structural patterns [GoF]
- Adapter: "Convert the interface of a class into another interface clients expect." The adapter of hexagonal architecture [Cockburn] and the usual mechanism of an anticorruption layer [EvansRef].
- Bridge: "Decouple an abstraction from its implementation so that the two can vary independently." Signal: "a proliferation of classes" from combining two dimensions.
- Composite: "Compose objects into tree structures to represent part-whole hierarchies", so clients treat leaves and compositions uniformly.
- Decorator: "Attach additional responsibilities to an object dynamically"; the decorator conforms to the interface it decorates. Signal: an explosion of subclasses for combinations of extensions. Access control by a stand-in is Proxy, not Decorator.
- Facade: "Provide a unified interface to a set of interfaces in a subsystem."
- Flyweight: "Use sharing to support large numbers of fine-grained objects efficiently." All of: storage cost from sheer quantity, most state can be extrinsic, no dependence on object identity.
- Proxy: "Provide a surrogate or placeholder for another object to control access to it." Kinds: remote, virtual (creates expensive objects on demand), protection, smart reference.

## Behavioral patterns [GoF]
- Chain of Responsibility: give more than one object a chance to handle a request; "pass the request along the chain until an object handles it." A dispatcher that calls every handler is not a chain.
- Command: "Encapsulate a request as an object, thereby letting you parameterize clients with different requests, queue or log requests, and support undoable operations." Parameters that travel together are Introduce Parameter Object [R2], not Command.
- Interpreter: for a simple grammar; otherwise "parser generators are a better alternative".
- Iterator: "access the elements of an aggregate object sequentially without exposing its underlying representation."
- Mediator: "encapsulates how a set of objects interact", so they stop referring to each other explicitly.
- Memento: "Without violating encapsulation, capture and externalize an object's internal state so that the object can be restored to this state later." Caretakers see only a narrow interface.
- Observer: "Define a one-to-many dependency between objects so that when one object changes state, all its dependents are notified." The subject must be self-consistent before it notifies [GoF]. Ordering, failure isolation and transaction timing need explicit handling (house).
- State: "Allow an object to alter its behavior when its internal state changes." Signal: large multipart conditionals on the object's state. GoF also notes the table-driven alternative.
- Strategy: "Define a family of algorithms, encapsulate each one, and make them interchangeable." Signal: many behaviours appearing as multiple conditional statements.
- Template Method: "Define the skeleton of an algorithm in an operation, deferring some steps to subclasses." Prefer composition when the hierarchy grows [GoF ch. 1].
- Visitor: use when "the classes defining the object structure rarely change, but you often want to define new operations over the structure."

## Mapping layers and type flow (with basis)
- Build domain types where input crosses the trust boundary and keep them until the persistence or serialization boundary. Basis: parse, don't validate [King]; inner layers do not use the data formats of outer layers [Martin:Clean].
- Business rules such as merging partial input over stored state, defaults and "zero means none" belong to the entity or value object that owns the data, not to a mapper. Basis: logic that drifts out of domain objects into application code leaves them "mere data containers" [EvansRef; Fowler:Anemic].
- An object whose only job is to copy fields between two existing in-process types is a local DTO; remove it and pass the real types. Basis: [Fowler:LocalDTO].
- A mapper earns its place when it isolates a foreign or legacy model [EvansRef, anticorruption layer]. Serving several callers with the same non-trivial translation is the local extension. Otherwise it is a class that mostly delegates: Middle Man [R2 ch. 3].
- Domain code never names transport fields or request keys; map those names at the edge. Basis: [Martin:Clean].
- One type with two meanings: a value object whose empty value means "default" when read from storage and "keep unchanged" when built from input. The empty value cannot express "reset to default", and every reader must know which meaning it holds. Split them: the complete value has no empty fields because defaults are applied at construction. The partial update is applied by the owner of the data through one method named for the domain change, which receives only the provided values; transport code maps input to that call and never merges field by field. "Make the object do the work" [PragProg; Fowler:TellDontAsk]. No mechanism is prescribed: per-field setters copied into a controller or helper move the merge out of the owner and do not satisfy the rule. Basis: value objects with side-effect-free operations [EvansRef]; an explicit special case for absent values [R2 ch. 10, Introduce Special Case]; null as removal is a separate contract in merge patches [RFC7396].

## Legacy versus current patterns
A codebase can hold more than one way of doing the same job; the most common one is not necessarily the one to copy.
- Check direction, not only count: when each pattern's files were added, and which pattern the newest commits use. A pattern added in one batch and not since is legacy.
- Extend the current pattern. When the change lives inside legacy code, refactor the edited code toward the current pattern first (see the spell:standards skill's senior-engineering.md, "Refactoring rules").
- Outside the edited code, name the inconsistency in the design note or PR description. Fowler is looser and fixes small things on sight, "but another day often doesn't come" [Fowler:Opportunistic]; the house rule is stricter to keep changes reviewable [Google:SmallCL].
- Strangler approach: new behaviour goes through the new pattern while the legacy path is left in place until a planned migration. Fowler describes it for systems: "small additions, often new features, that are built on top of, yet separate to the legacy code base" [Fowler:Strangler]; using it inside one codebase is an analogy.
- Signals of legacy: raw strings or arrays crossing layers, domain rules in controllers or static helpers, no types for domain concepts, an older naming convention.
- If the signals conflict, say so and ask.

## Refactoring
Definitions [R2; Fowler:Workflows]:
- Refactoring is a small behaviour-preserving change: "You only refactor with green tests" [Fowler:Workflows]; self-testing code comes first [R2 ch. 4; Fowler:SelfTesting].
- Two hats: "You can only wear one hat at a time": either refactor or add behaviour [R2 ch. 2; Fowler:Workflows]. Switching hats every few minutes is normal.
- Preparatory refactoring: when the code resists the change, "begin by refactoring the existing code into the shape you now know is the right shape", then make the change [Fowler:Workflows; Fowler:Preparatory]. Beck: "make the change easy (warning: this may be hard), then make the easy change" [Beck:Tweet].
- Litter-pickup refactoring and the Boy Scout Rule: "Always leave the code better than when you found it" [Fowler:Workflows]; "Always check a module in cleaner than when you checked it out" [CleanCode].
- Characterization test: when the edited code has no test, first pin "your system's actual behavior" [Feathers].


The house rules for refactoring (scope, own commit, catalog names, regression guard, behaviour guard) are gates in the spell:standards skill's senior-engineering.md, "Refactoring rules".

## Smell to refactoring [R2 ch. 3]
The 24 smells of the 2nd edition with the moves the chapter prescribes. Refactoring names follow [RCat]; 1st-edition names are in parentheses where they differ. "Smells don't always indicate a problem" [Fowler:CodeSmell].
- Mysterious Name: Change Function Declaration (Rename Method), Rename Variable, Rename Field. "When you can't think of a good name for something, it's often a sign of a deeper design malaise."
- Duplicated Code: Extract Function (Extract Method), Slide Statements, Pull Up Method.
- Long Function: Extract Function, Replace Temp with Query, Introduce Parameter Object, Preserve Whole Object, Replace Function with Command, Decompose Conditional, Replace Conditional with Polymorphism, Split Loop.
- Long Parameter List: Replace Parameter with Query, Preserve Whole Object, Introduce Parameter Object, Remove Flag Argument, Combine Functions into Class.
- Global Data: Encapsulate Variable.
- Mutable Data: Encapsulate Variable, Split Variable, Slide Statements, Extract Function, Separate Query from Modifier, Remove Setting Method, Replace Derived Variable with Query, Combine Functions into Class, Combine Functions into Transform, Change Reference to Value.
- Divergent Change: Split Phase, Extract Function, Move Function, Extract Class.
- Shotgun Surgery: Move Function, Move Field, Combine Functions into Class, Combine Functions into Transform, Split Phase, Inline Function, Inline Class.
- Feature Envy: Extract Function on the envious part, then Move Function (Move Method).
- Data Clumps: Extract Class, Introduce Parameter Object, Preserve Whole Object. Replacing two or more fields with the new object already pays off.
- Primitive Obsession: Replace Primitive with Object (Replace Data Value with Object, Replace Type Code with Class); for type codes that select behaviour, Replace Type Code with Subclasses followed by Replace Conditional with Polymorphism; Extract Class or Introduce Parameter Object for primitives that travel together.
- Repeated Switches: Replace Conditional with Polymorphism. The smell is the same switch or if-cascade in several places, not a single switch.
- Loops: Replace Loop with Pipeline.
- Lazy Element: Inline Function, Inline Class, Collapse Hierarchy.
- Speculative Generality: Collapse Hierarchy, Inline Function, Inline Class, Change Function Declaration, Remove Dead Code.
- Temporary Field (a field set only in some circumstances): Extract Class, Move Function, Introduce Special Case (Introduce Null Object).
- Message Chains: Hide Delegate, or Extract Function and Move Function to push the use down the chain. Hiding every link turns each intermediate object into a middle man.
- Middle Man: Remove Middle Man, Inline Function, Replace Superclass with Delegate, Replace Subclass with Delegate.
- Insider Trading: Move Function, Move Field, Hide Delegate, Replace Subclass with Delegate, Replace Superclass with Delegate.
- Large Class: Extract Class, Extract Superclass, Replace Type Code with Subclasses.
- Alternative Classes with Different Interfaces: Change Function Declaration, Move Function, Extract Superclass.
- Data Class: Encapsulate Record, Remove Setting Method, Move Function, Extract Function. Exception: the result record of a distinct phase, such as the intermediate structure after Split Phase.
- Refused Bequest: Push Down Method and Push Down Field. When the subclass reuses behaviour but refuses the superclass interface: Replace Subclass with Delegate or Replace Superclass with Delegate (Replace Inheritance with Delegation). "Nine times out of ten this smell is too faint to be worth cleaning."
- Comments: Extract Function, Change Function Declaration, Introduce Assertion. "When you feel the need to write a comment, first try to refactor the code so that any comment becomes superfluous"; a comment that explains why stays.

## Smell to pattern
- The same conditional selecting behaviour by kind in several places: Replace Conditional with Polymorphism [R2 ch. 3]; Strategy when the conditional selects an algorithm, State when it depends on the object's state [GoF].
- A constructor with many optional parameters: a named constructor per valid combination, a parameter object, or a builder [Bloch, partial; R2 Introduce Parameter Object].
- Raw strings, numbers or flags standing in for a domain concept: Replace Primitive with Object [R2]; an enumeration type where the language has one, so invalid values cannot be represented [Minsky].
- A wide object of optional fields carrying several concepts: Temporary Field and Large Class [R2 ch. 3]; Extract Class into small types that each change for one reason [Martin:SRP].
- Vendor or legacy types inside the core: Adapter behind a port [GoF; Cockburn], or an anticorruption layer for a whole foreign model [EvansRef].
- A cross-cutting concern copied into many methods: Decorator around the shared interface [GoF].
- Side effects wired into the main operation: a domain event [EvansRef] handled by observers [GoF] (local application).
- The same few arguments travelling together: Introduce Parameter Object or Preserve Whole Object [R2].
- A subclass per combination of options: Decorator or Bridge [GoF].
- A helper that mutates its input or hides a rule: Move Function onto the owner of the data [R2]; operations on value objects return new values [EvansRef].
- Two lists of the same allowed values: one authoritative source [PragProg].
- Similar property blocks in two input types: share them only when they are the same knowledge and always change together [PragProg].

## Guards against over-engineering
- Patterns "should not be applied indiscriminately"; their flexibility costs indirection [GoF ch. 1].
- Speculative Generality: hooks and special cases "to handle things that aren't required", unused parameters, abstract classes "that aren't doing much" [R2 ch. 3]. An interface with one implementation and no boundary reason is the local extension.
- Lazy Element: a class or function that does too little to justify itself [R2 ch. 3].
- Anemic domain model: "bags of getters and setters" while services hold all the logic [Fowler:Anemic]. Fowler adds that a domain model is not always the right tool.
- Wholesale rewrites "go down in flames most of the time" [Fowler:Strangler]; do not rewrite the codebase's style for fashion.

## Checklist for the design note
1. Which existing code does the same job? Open it and list what it uses.
2. Which forces apply?
3. Which principle or pattern answers each force, with its key, or is the plain version enough?
4. Which layer owns each rule? Which type carries each concept?
5. Which smells does the edited code have, and which catalog moves run first, in their own commit?
6. What is the blast radius, and what did you reject, and why?

# Sources

Citation keys used in brackets by the core harness files. Each entry names the author, the work and where it was checked. This file is a reference: it is read when a citation needs checking, never loaded at startup.

Labels used in the core files:
- `[Key]`: the rule is stated in that source; the audit holds the quote.
- `[Key, partial]`: the source supports part of the rule; the rest is local policy.
- no key: local (house) policy with no published source; any basis is stated next to the rule.
- `(unverified)`: attributed to a source whose text was not checked.

## Books (book text or publisher table of contents checked)
- [R2]: Martin Fowler with Kent Beck, Refactoring: Improving the Design of Existing Code, 2nd ed., 2018. Chapter 3 full text at informit.com/articles/article.aspx?p=2952392; table of contents on the InformIT eBook page (ISBN 9780134757711).
- [RCat]: refactoring.com/catalog, Fowler's online catalog for the 2nd edition (66 entries, a superset of the book's 61; names and 1st-edition aliases checked).
- [GoF]: Gamma, Helm, Johnson, Vlissides, Design Patterns, 1994. Pattern text read from the GoF hypertext at cs.unc.edu/~stotts/GOF/hires/.
- [EvansRef]: Eric Evans, Domain-Driven Design Reference, 2015 (domainlanguage.com). The 2003 book itself was checked at table-of-contents level only.
- [PoEAA]: Martin Fowler, Patterns of Enterprise Application Architecture, 2002; pattern summaries at martinfowler.com/eaaCatalog.
- [PragProg]: Hunt and Thomas, The Pragmatic Programmer, 20th anniversary ed.; DRY excerpt at media.pragprog.com/titles/tpp20/dry.pdf and tips at pragprog.com/tips.
- [Feathers]: Michael Feathers, Working Effectively with Legacy Code, 2004, ch. 13; characterization testing at michaelfeathers.silvrback.com/characterization-testing.
- [CleanCode]: Robert C. Martin, Clean Code, 2008, ch. 1 "The Boy Scout Rule" (table of contents); rule text in 97 Things Every Programmer Should Know, item 8. Ch. 4 "Comments" (1st ed.; it is ch. 5 in the 2nd ed., 2025): "Comments are always failures" is on p. 54, read as quoted in [AvC], where Martin answers it; the chapter's opening was read in O'Reilly's preview.
- [KP78]: Brian W. Kernighan and P. J. Plauger, The Elements of Programming Style, 2nd ed., 1978, p. 144. Quoted as Clean Code ch. 4 prints it, with the page from its footnote; wording also checked in the rule list at miketaylor.org.uk/tmp/eops-rules.html, not in the book.
- [CodeComplete]: Steve McConnell, Code Complete, 2nd ed., 2004, ch. 32 "Self-Documenting Code", Key Points (O'Reilly preview, oreilly.com/library/view/code-complete-2nd/0735619670/ch32s08.html).
- [ReadableCode]: Dustin Boswell and Trevor Foucher, The Art of Readable Code, 2011, ch. 1, "The Fundamental Theorem of Readability" and the section after it, and ch. 8, "Breaking Down Giant Expressions"; excerpt at cs.hmc.edu/cs70/homework/homework-03/pdfs/styleboswell.pdf.
- [TidyFirst, partial]: Kent Beck, Tidy First?, 2023, ch. 1 "Guard Clauses" (O'Reilly preview). It also warns "Don't overdo guard clauses."
- [Bloch, partial]: Joshua Bloch, Effective Java, Items 1 (static factory methods) and 2 (builder for many parameters). Read through a Dr. Dobb's article built on the book, not the book.

## Authors' own articles
- [Fowler:Yagni] martinfowler.com/bliki/Yagni.html
- [Beck:Simple] martinfowler.com/bliki/BeckDesignRules.html (Kent Beck's four rules, told by Fowler)
- [Fowler:FunctionLength] martinfowler.com/bliki/FunctionLength.html
- [GoProverbs] Rob Pike, go-proverbs.github.io
- [Fowler:TellDontAsk] martinfowler.com/bliki/TellDontAsk.html
- [Fowler:CQS] martinfowler.com/bliki/CommandQuerySeparation.html
- [Fowler:CQRS] martinfowler.com/bliki/CQRS.html
- [Fowler:EventSourcing] martinfowler.com/eaaDev/EventSourcing.html
- [Fowler:ValueObject] martinfowler.com/bliki/ValueObject.html
- [Fowler:LocalDTO] martinfowler.com/bliki/LocalDTO.html
- [Fowler:Anemic] martinfowler.com/bliki/AnemicDomainModel.html
- [Fowler:Layering] martinfowler.com/bliki/PresentationDomainDataLayering.html
- [Fowler:CodeSmell] martinfowler.com/bliki/CodeSmell.html
- [Fowler:Opportunistic] martinfowler.com/bliki/OpportunisticRefactoring.html
- [Fowler:Workflows] martinfowler.com/articles/workflowsOfRefactoring (2014 deck; text at /fallback.html). Source for two hats, preparatory and litter-pickup refactoring.
- [Fowler:Preparatory] martinfowler.com/articles/preparatory-refactoring-example.html (2015), quoting Kent Beck.
- [Beck:Tweet] Kent Beck, 2012-09-25, "make the change easy (warning: this may be hard), then make the easy change" (status 250733358307500032).
- [Fowler:Strangler] martinfowler.com/bliki/StranglerFigApplication.html
- [Fowler:ParallelChange] martinfowler.com/bliki/ParallelChange.html (Danilo Sato)
- [Fowler:EvoDB] martinfowler.com/articles/evodb.html
- [Fowler:Mocks] martinfowler.com/articles/mocksArentStubs.html
- [Fowler:SelfTesting] martinfowler.com/bliki/SelfTestingCode.html
- [Fowler:CircuitBreaker] martinfowler.com/bliki/CircuitBreaker.html
- [Martin:SRP] blog.cleancoder.com/uncle-bob/2014/05/08/SingleReponsibilityPrinciple.html
- [Martin:SOLID] blog.cleancoder.com/uncle-bob/2020/10/18/Solid-Relevance.html
- [Martin:Clean] blog.cleancoder.com/uncle-bob/2012/08/13/the-clean-architecture.html
- [Cockburn] alistair.cockburn.us/hexagonal-architecture
- [Palermo] jeffreypalermo.com/2008/07/the-onion-architecture-part-1/
- [Shore] Jim Shore, Fail Fast, IEEE Software 2004 (martinfowler.com/ieeeSoftware/failFast.pdf)
- [King] Alexis King, Parse, don't validate, 2019 (lexi-lambda.github.io)
- [Minsky] Yaron Minsky, Effective ML (blog.janestreet.com/effective-ml-revisited/): "make illegal states unrepresentable"
- [Rails] David Heinemeier Hansson, The Rails Doctrine, "Convention over Configuration" (rubyonrails.org/doctrine)
- [LoD] Lieberherr and Holland, Law of Demeter (ccs.neu.edu/home/lieber/LoD.html)
- [AvC] Ousterhout and Martin, A Philosophy of Software Design vs Clean Code (github.com/johnousterhout/aposd-vs-clean-code)

## Studies on reading code
Small effects and small samples are common here; each entry states its limit.
- [Xia]: Xia et al., Measuring Program Comprehension, TSE 2018 (soarsmu.github.io/papers/2018/Xia2018ProgramComprehension.pdf). 78 professionals at two companies.
- [Cowan, partial]: Cowan, The magical number 4 in short-term memory, 2001. General psychology, not code; it gives no limit on variables.
- [Names]: Hofmeister, Siegmund, Holt, Shorter Identifier Names Take Longer to Comprehend, 2017 (se.cs.uni-saarland.de/publications/docs/HoSeHo17.pdf). 72 professionals, 19% faster with words, a small to medium effect.
- [TempVar]: Cates et al., named intermediate variables, ICPC 2021 (cse.huji.ac.il/~feit/papers/TempVar21ICPC.pdf). They help complex expressions only, and only with good names.
- [Atoms, partial]: Langhout and Aniche, Atoms of Confusion in Java, 2021 (arxiv.org/abs/2103.05424). 132 students, very small snippets. It did not test nested ternaries or assignment inside expressions.
- [Extraction]: da Costa et al., eye tracking of extracted methods, arxiv.org/abs/2602.18579. 32 novices: two tasks faster, three slower, no overall effect.
- [Knuth74]: Donald Knuth, Structured Programming with go to Statements, Computing Surveys 6(4), 1974, section 1, "Efficiency".

## Secondary (cited only together with the primary they report)
- [Liskov, partial]: Liskov and Wing, A Behavioral Notion of Subtyping, TOPLAS 1994; rules read through Wikipedia, which cites it.
- [Meyer, partial]: Bertrand Meyer, Object-Oriented Software Construction, 1988, open-closed principle; read through Wikipedia.
- [Stevens, partial]: Stevens, Myers, Constantine, Structured Design, IBM Systems Journal 1974 (cohesion and coupling); read through Wikipedia.
- [Richardson]: Chris Richardson, microservices.io (saga, transactional outbox). Practitioner source.

## Engineering practice and standards
- [Google:Review] google.github.io/eng-practices/review (standard, looking-for, comments, pushback pages)
- [Google:Go] google.github.io/styleguide/go/guide (style principles)
- [Google:SmallCL] google.github.io/eng-practices/review/developer/small-cls.html
- [SWE] Software Engineering at Google, ch. 9 Code Review (abseil.io/resources/swe-book)
- [SRE] Google SRE book: monitoring-distributed-systems, addressing-cascading-failures (sre.google/sre-book)
- [AWS:Idempotency] aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/
- [AWS:Timeouts] AWS Builders' Library, timeouts, retries and backoff with jitter
- [AWS:SQS] SQS standard queues: at-least-once delivery, out-of-order messages
- [OWASP:Input] cheatsheetseries.owasp.org Input Validation
- [OWASP:Logging] Logging cheat sheet
- [OWASP:Errors] Error Handling cheat sheet
- [OWASP:MassAssign] Mass Assignment cheat sheet
- [OWASP:Upload] File Upload cheat sheet
- [OWASP:Passwords] Password Storage cheat sheet
- [OWASP:Deserialize] Deserialization cheat sheet
- [OWASP:SQL] Query Parameterization cheat sheet
- [OWASP:Command] OS Command Injection Defense cheat sheet
- [OWASP:A01] OWASP Top 10 2021, A01 Broken Access Control (quotes came through a summarizer; re-read before quoting)
- [RFC7396] JSON Merge Patch: null in a patch means remove

## Tool documentation
- [CC:Memory] code.claude.com/docs/en/memory (imports, claudeMdExcludes, AGENTS.md loading, instructions are context, not enforcement)
- [CC:BestPractices] code.claude.com/docs/en/best-practices ("If something has to happen every time, make it a hook, a deny rule, or a managed setting")
- [CC:Settings] code.claude.com/docs/en/settings and settings-reference (attribution, permissions, claudeMdExcludes)
- [CC:Skills] code.claude.com/docs/en/skills (disable-model-invocation)
- [Anthropic:Prompting] platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices
- [Codex:AgentsMd] Codex AGENTS.md docs; zero-byte off switch only in source codex-rs/core/src/agents_md.rs

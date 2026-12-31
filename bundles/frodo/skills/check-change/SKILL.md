---
name: check-change
description: Shared steps for frodo:build-feature and frodo:refactor, which load it by name - risk list, threats, picking the check tools, checking the finished change with a review and a separate judge, and what a release needs. Only for a skill that asks for it; not for a request to review or check code, which is frodo:code-review.
user-invocable: false
---

# Check a change

The skill that loaded this names the section it needs. Follow that section with the changes that skill gives, and nothing else here. "The document" is that skill's plan or refactor document.

## Risk list

Login, permissions, tenant or user separation, money, cryptography, personal data, file uploads, running commands or code from input, deleting or migrating data, new network access, new dependencies, build and release files, and whatever the project's agent file calls sensitive.

## Threats

Follow "Threats" in [security.md](references/security.md) and write the result in the document. When nothing on the risk list applies, one line saying why is enough.

## Tools

Fill the Tools table in the document before designing. For each job, take the first that exists here:

1. the project's own command, from its scripts, `Makefile` or CI
2. an enabled skill whose description covers the job
3. a connected MCP tool, searched for when tool search is available
4. a command line tool already installed
5. your own reading, marked "by reading only"

Name one tool per job and pass that choice to the agent that does the job. Jobs: tests, static checks, security scan of the code, secret scan, dependency check, library documentation, trying the running feature.

Prefer the narrowest tool: read-only over writing, local over remote. A missing scanner is a gap to report, not something to install: say what it is and ask. Never send code to a service the user has not approved.

## Check

In this order, because each step is cheaper than the next:

1. **Machines.** Run every check in the Tools table on the finished change. Fix what fails. Never weaken a test, rule or threshold to pass.
2. **Review.** Invoke `frodo:code-review` with the review level in the document. Unless that level is `low`, also start one `frodo:reviewer` agent, `model: "opus"`, with the saved diff, the document's threats and the absolute path of [security.md](references/security.md), and this axis: security. For screens, also check them against the design system named in the document, and use `galadriel:web-design-guidelines` if it is enabled.
3. Fix each confirmed Must-fix and run step 1 again.
4. **Judge.** Save the goal, criteria, threats and Tools table, without your reasoning, and the diff with its new files, in a new folder in the session's temporary directory. Start a new `frodo:judge` agent with those paths and nothing else: no reviews, no results, no opinion of yours. Its model differs from the one that wrote the code: `model: "sonnet"` when you run on Opus, otherwise `model: "opus"`. Never Fable. Compare `git status --porcelain` and a hash of `git diff HEAD` from before and after: if they differ, show what changed and do not trust the verdict.

When the judge says `FAIL`, fix the cause and start a fresh judge. After two failed rounds, go to the user with both reports instead of trying again.

A `NOT CHECKED` never turns into a pass. It goes to the user with the finished work.

## Release

Prepare it, don't do it: what goes live, how to see that it works, what tells you it is broken, how to go back, and whether data changes survive going back. The user releases, or approves the pipeline's own approval step. Never push, open a pull request, merge to a protected branch, deploy, publish or run a production migration without a yes to that exact action.

## In Codex

Invoke `frodo:codex-agents` before the first step that starts an agent. It says how the architects, `developer`, `reviewer` and `judge` run as Codex subagents, and what to do when there are none.

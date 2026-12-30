# Frodo's agents in Codex

A Codex plugin can't install agents. So the agents run as Codex subagents, and each one reads its agent file from this plugin. Where a skill's steps start an agent, start a subagent: the skill asks for it.

**Files**, from this folder: `../../../agents/developer.md`, `../../../agents/judge.md`, `../../../agents/reviewer.md`. Resolve the absolute path and confirm the file is readable before you start its agent.

## Start one

- No history: `fork_turns: "none"`, or `fork_context: false`, whichever the tool has. A judge or reviewer that saw your reasoning is not independent.
- The message starts with: "Read `<absolute path>` and follow it as your instructions. Don't start other agents." Then add only what the skill says to give that agent. Never write its verdict or findings for it.
- An architect has no file. Say: "You are a software architect. Read the code and return a design. Don't edit anything."
- `reviewer.md` says it can't run commands. In Codex, add: "Use commands only to read files."
- Effort: `high` for review level `high`, architects, the security review and the judge. `medium` for the rest. The default on a machine can be much higher and use up the weekly limit.
- Model: the names in the skills are Claude's. Leave the model out, so the session's own is used. Never use Astra: if the session runs on it and the tool takes a model, name the newest Sol.
- When the tool has no effort or model setting, go on and say in the report that the session's own applied.

Start the ones that don't depend on each other together, as many as Codex allows at once, wait for all of them, and close them when they are done.

## They can write

A subagent has the permissions of your session, so for a reviewer, architect or judge "don't edit" is an instruction, not a lock. Compare `git status --porcelain` and a hash of `git diff HEAD` from before and after. If they differ, show what changed and don't trust that result.

## No subagents

When there is no tool to start one, or it fails twice, do each job yourself, one after another, writing each result down before the next. Say in the report that nobody independent reviewed or judged the work, and suggest a new session that gets only the plan and the diff.

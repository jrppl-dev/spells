---
name: popular-skills
description: >
  Show the curated catalog of popular Claude Code and Codex skills, plugins and
  MCP servers, grouped by category with stars, installs, what each does and the
  use case. Use when the user asks "what skills/plugins are
  popular", "what should I install", or wants the skills list. For finding a skill for one
  task, use find-skills instead.
---

# Popular skills and plugins catalog

Snapshot from 2026-10-13. Stars come from the GitHub API, installs from skills.sh (all agents combined, self-reported). "n/a" means no figure was retrieved. Popularity is not quality: check fit before recommending. Entries may name skills or plugins the user's own policy has removed or replaced (for example a workflow plugin); the user's harness instructions win over this catalog.

To say whether something is installed, check the user's own setup (the Claude Code `/plugin` list, the skills folders under `~/.claude/` and `~/.codex/`, and their MCP config) rather than assuming.

## Refresh before quoting

Stars go stale. For a current answer, refresh with unauthenticated GitHub calls (60 per hour) and say when the snapshot is used instead:

```sh
curl -s https://api.github.com/repos/OWNER/REPO | jq -r '.stargazers_count'
```

Installs: fetch `https://skills.sh/OWNER/REPO` (per skill) or `https://skills.sh` (leaderboard).

## Workflow and methodology

| Name | Stars | Top skill installs | What it does | Use case |
|---|---|---|---|---|
| [obra/superpowers](https://github.com/obra/superpowers) | 298.5K | brainstorming 389.8K | Skill set for brainstorming, plans, TDD, debugging and review | Structured feature work |
| [mattpocock/skills](https://github.com/mattpocock/skills) | 288.9K | grill-me 1.3M | Engineering, productivity and misc skills (see the table below) | Spec, TDD, design interviews |
| [DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail) | 162.3K | n/a | "Lazy senior dev" mode: smallest complete change, YAGNI | Stop over-engineering |
| [JuliusBrussee/caveman](https://github.com/JuliusBrussee/caveman) | 111.4K | caveman 570.8K | Terse reply style, on demand | Cut output tokens |

## Official and vendor skills

| Name | Stars | Top skill installs | What it does | Use case |
|---|---|---|---|---|
| [anthropics/skills](https://github.com/anthropics/skills) | 180.8K | frontend-design 981.3K | Anthropic's skills: documents, design, MCP, testing | Office files, skill authoring |
| [openai/skills](https://github.com/openai/skills) | 28.0K | n/a | Official Codex catalogue: system, curated and experimental skills | Codex-native skills like gh-fix-ci |

## Docs and library lookup

| Name | Stars | Installs | What it does | Use case |
|---|---|---|---|---|
| [upstash/context7](https://github.com/upstash/context7) | 63.0K | n/a | MCP server serving current library docs | Framework and package API questions |

## Browser and testing

| Name | Stars | Installs | What it does | Use case |
|---|---|---|---|---|
| [ChromeDevTools/chrome-devtools-mcp](https://github.com/ChromeDevTools/chrome-devtools-mcp) | 53.4K | n/a | MCP server to debug and trace live pages | Performance traces |
| [microsoft/playwright-mcp](https://github.com/microsoft/playwright-mcp) | 38.1K | n/a | MCP server for browser automation | E2E checks driven by the agent |
| webapp-testing (in anthropics/skills) | see anthropics/skills | 176.2K | Playwright helper that starts a dev server and tests it | E2E tests of a web app |

## Code and repository

| Name | Stars | Installs | What it does | Use case |
|---|---|---|---|---|
| [github/github-mcp-server](https://github.com/github/github-mcp-server) | 33.6K | n/a | MCP server for repos, issues and pull requests | GitHub work |
| [oraios/serena](https://github.com/oraios/serena) | 30.2K | n/a | Semantic code navigation and edits through language servers | Large-codebase navigation |

## Directories and installers

| Name | Stars | Installs | What it does | Use case |
|---|---|---|---|---|
| [vercel-labs/skills](https://github.com/vercel-labs/skills) | 34.2K | find-skills 3.8M | `npx skills` installer and the find-skills skill | Install SKILL.md skills across agents |
| [VoltAgent/awesome-agent-skills](https://github.com/VoltAgent/awesome-agent-skills) | 35.6K | n/a | Directory of over 1,000 skills | Discovery |
| [RoggeOhta/awesome-codex-cli](https://github.com/RoggeOhta/awesome-codex-cli) | 0.5K | n/a | Directory of Codex CLI tools | Discovery |
| [skills.sh](https://skills.sh) | n/a | n/a | Install leaderboard | Check installs |

## mattpocock/skills, by folder

Installs from skills.sh. Judge fit against the user's stack and tracker before recommending.

| Skill | Installs | What it does |
|---|---|---|
| grill-me, grilling | 1.3M, 900.1K | Relentless interview to stress-test a plan |
| grill-with-docs | 1.2M | Same interview, writing ADRs and a glossary as it goes |
| improve-codebase-architecture | 1.1M | Finds deepening opportunities, shows an HTML report |
| tdd | 1.1M | Red-green-refactor workflow |
| domain-modeling | 810.1K | Builds the domain model, GLOSSARY.md and ADRs |
| diagnosing-bugs | n/a | Diagnosis loop for hard bugs and slowdowns |
| codebase-design | n/a | Shared vocabulary for deep modules and seams |
| research | n/a | Researches from primary sources, writes Markdown |
| handoff | 972.9K | Compacts a conversation into a handoff doc |
| triage, to-spec, to-tickets, wayfinder, implement, implement-spec | 933.3K for triage | Spec and ticket pipeline on an issue tracker |
| setup-matt-pocock-skills | 991.7K | Configures tracker, labels and doc layout for the engineering skills |
| prototype | 928.8K | Throwaway prototype to answer a design question |
| wizard | n/a | Generates a bash wizard for manual setup steps |
| git-guardrails-claude-code | n/a | Hooks that block destructive git commands |
| retro, writing-for-agents | n/a | Session retrospective that proposes environment fixes (checks, pointers, leaner steering files); writing-for-agents is its style guide |
| teach | 802.3K | Stateful teaching workspace: mission, resources, HTML lessons, learning records |
| wait-what, to-questionnaire, pr, code-review, ask-matt | n/a | Rewording, PR bodies, review, router |
| setup-pre-commit, migrate-to-shoehorn, setup-ts-deep-modules, scaffold-exercises, writing-* | n/a | Husky, TypeScript and course tooling, writing drafts |

## Misc

| Name | Stars | Installs | What it does | Use case |
|---|---|---|---|---|
| ECC slice (everything-claude-code) | n/a | n/a | About 26 single-file skills for patterns, docker, postgres and similar | Backend patterns |
| Impeccable | n/a | n/a | Frontend design and critique | UI polish |

## When answering

- Give the conclusion first: install or skip, with the one-line reason and how it fits what the user already has installed.
- Say which figures come from the snapshot and which you refreshed.
- Mention the context cost: every installed skill adds its description to every session, and hook-based plugins add more.

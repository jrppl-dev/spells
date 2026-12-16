# 🧙‍♂️✨ spell

<p align="center"><img src="docs/img/gandalf-grin.jpg" alt="Gandalf grinning" width="320"></p>

<p align="center"><em>⚡ No spell leaves the tower without a review, a test and a handoff.</em></p>

**Spells are skills for Claude Code and Codex.** Each one teaches the agent a task, such as reviewing code, handing a session over, or measuring how much context your setup costs. None is tied to a user or a project.

**How to use one:** type `/spell:<name>` in Claude Code or `$spell-<name>` in Codex. Some spells also start on their own when the agent sees they fit; each spell's `SKILL.md` says when.

**Where this lives:** this is the skills repository of the 📖 spellbook harness. spellbook includes it as a git submodule at `catalog/plugins/spells` and builds it for you on `spellbook sync` and launch.

## 📑 Contents

- [The spells](#-the-spells)
- [The panes](#-the-panes)
- [Layout](#%EF%B8%8F-layout)
- [Writing a spell](#%EF%B8%8F-writing-a-spell)
- [Where spells may read and write](#-where-spells-may-read-and-write)
- [Secret scanning](#%EF%B8%8F-secret-scanning)

## 📜 The spells

<p align="center"><img src="docs/img/who-da-man.jpg" alt="Dumbledore with arms raised: Who da man?! Someone shouts: Gandalf! Dumbledore: Who said that?" width="300"></p>

| Spell | Cast it when you want to… |
|---|---|
| `autopilot` | keep an active task moving and hand off at context or quota limits (you switch it on) |
| `code-design-patterns` | pick a design or refactoring pattern; loaded by `standards` for new types, endpoints, fields and smell fixes |
| `code-review` | review a diff, branch or PR for defects, spec gaps and standards breaches |
| `configs-snapshot` | back up Claude Code, Codex and spellbook configuration to `~/.spellbook-backups/` |
| `context` | get a re-entry brief when you switch back to a session |
| `handoff` | end a session and resume its work in a fresh one, on this or another provider |
| `harness-eval` | measure whether an instruction, skill or hook change makes agents write better code |
| `harness-tokens` | report boot tokens and per-turn context growth with and without your configuration |
| `installer` | switch spells on or off for both tools (locked on) |
| `notify-msteams-pr-ready` | tell a Teams chat that a GitLab merge request is ready for review again (macOS; webhook in Keychain, settings in `local/config/`) |
| `popular-skills` | browse a curated catalog of popular skills, plugins and MCP servers |
| `recap` | title and summarise the current session |
| `reload` | validate a plugin's skills after editing and learn how to load them |
| `standards` | apply the engineering standards to any source code work (locked on) |
| `switch-account` | move work to another Claude Code or Codex account profile |
| `systematic-debugging-extras` | add extra checks to a debugging session |

Most spells run only when you invoke them; each `SKILL.md` description says when it triggers.

## 🪟 The panes

Claude Code also loads four optional pane plugins from `plugins/`. Install each as `<name>@spell`; they are Claude-only.

| Pane | Shows |
|---|---|
| [spell-tasks](plugins/spell-tasks/README.md) | ✅ markdown task lists you tick off beside the chat |
| [spell-agents-panel](plugins/spell-agents-panel/README.md) | 🤝 installed agents, their provenance and shadowing |
| [spell-skills-panel](plugins/spell-skills-panel/README.md) | 📚 installed skills and their repository metadata |
| [spell-instructions-panel](plugins/spell-instructions-panel/README.md) | 🔬 context diagnostics: hook delivery, attachments, token estimates |

## 🗺️ Layout

Edit only the source under `plugins/`. Claude Code and Codex read generated copies that `bin/skills-sync` builds.

```text
catalog/plugins/spells/              skills repo (spell)
├── plugins/                         source, edited by hand
│   ├── spell/                       the spell plugin
│   │   ├── plugin.json
│   │   ├── hooks/                   hooks the plugin ships
│   │   └── skills/<name>/           one skill per folder: SKILL.md, references/, scripts/
│   ├── spell-tasks/                 the Tasks pane (TypeScript)
│   ├── spell-agents-panel/          the Agents pane
│   ├── spell-skills-panel/          the Skills pane
│   └── spell-instructions-panel/    the context diagnostics pane
├── .claude-plugin/marketplace.json  Claude marketplace, pointing at build/claude/spell
├── .agents/plugins/marketplace.json Codex marketplace, pointing at build/codex/spell
├── bin/skills-sync                  validates the source and builds every copy below
├── build/                           generated, git-ignored
│   ├── claude/spell/                copy Claude Code loads
│   └── codex/spell/                 copy Codex loads, skills renamed spell-<name>
├── dist/                            generated <skill>.zip files for claude.ai / ChatGPT upload (git-ignored)
├── tests/                           validator, installer and spell-tasks tests
├── docs/img/                        README art
├── state/spells.json                which spells are disabled (git-ignored)
└── local/<name>/                    machine-only spells, git-ignored, symlinked into plugins/spell/skills/
```

## ✍️ Writing a spell

**Steps**

1. Create or edit `plugins/spell/skills/<name>/SKILL.md`. The `name:` must equal the folder name, without a `spell-` prefix. The description is at most 1024 characters.
2. Run `bin/skills-sync`. It validates every spell, rebuilds the Claude Code and Codex copies, reinstalls the Codex copy and rebuilds the cloud zips. `/spell:reload` (or `$spell-reload`) walks you through the same check.
3. Load the change: in Claude Code run `/reload-plugins`; in Codex start a new session.
4. Run the tests: `tests/skills-sync.test.sh`, `tests/installer.test.sh` and `tests/spell-tasks-default.test.sh`.

**Good to know**

- **Names in each tool:** Claude Code calls a spell `/spell:<name>` (bare `/<name>` also works). Codex finds plugin skills by bare name, so its copy renames every skill to `spell-<name>`, called as `$spell-<name>`. Codex-only files (`agents/openai.yaml`) use that form.
- **Tools read copies, not the source:** Claude Code reads `build/claude/spell`; Codex reads its installed copy of `build/codex/spell`. `bin/skills-sync --claude` rebuilds only the Claude copy. spellbook runs `bin/skills-sync --claude-if-stale` on `sync` and launch (declared in `catalog/plugins/spells.toml`), so a stale Claude copy rebuilds itself. Codex needs `bin/skills-sync --install`.
- **Switching spells on or off:** `/spell:installer` (or `$spell-installer`) records disabled spells in `state/spells.json`; both copies leave them out. `installer`, `standards` and `code-design-patterns` are always on.
- **Machine-only spells:** keep them in `local/<name>/` (git-ignored) and link them in with `ln -s ../../../local/<name> plugins/spell/skills/<name>`, listing the link in `.git/info/exclude`. Claude Code refuses plugin files outside this repo, so the files must stay in this tree.
- **claude.ai and ChatGPT:** upload the `dist/<skill>.zip` that `skills-sync` names, then record it with `bin/skills-sync --uploaded <skill>`.
- **Specs and plans** stay local in `.spec/` (git-ignored).

## 🏰 Where spells may read and write

- Spells read and write only under `$AI_HOME` (the spellbook folder, `~/.spellbook` by convention), plus folders named `~/.spellbook-<name>` or `~/.spell-<name>`: today `~/.spellbook-backups` (`configs-snapshot`) and `$SPELLBOOK_AUXILIARY` for fixture repos (`harness-eval`, default `~/.spellbook-auxiliary`). Never other home folders.
- Developer folders appear only in unversioned `local/` folders.

## 🛡️ Secret scanning

<p align="center"><img src="docs/img/gandalf-staff.jpg" alt="Gandalf raising sword and staff on the bridge" width="360"></p>

- Commits and pushes here pass the spellbook git hooks (denylist, secrets, home paths, folders outside the ones above) once this checkout uses them. A clone without them has no local guard. Owner step (requires the spellbook at `~/.spellbook`):

  ```sh
  git -C ~/.spellbook/catalog/plugins/spells config core.hooksPath ~/.spellbook/engine/git-hooks
  ```

- The GitHub Actions secret scan is a detection floor, not push protection, including for fresh clones without the hook. It scans commit history with gitleaks defaults that repository config and ignore files cannot silence. Push and pull request scans are backed by weekly and manual full-history scans of all refs, covering skipped CI and pushes that create no workflow event.
- A finding means the secret is already on GitHub: **rotate it immediately**, then remove it from the affected history.

<p align="center"><em>🌟 Cast boldly, review always.</em></p>

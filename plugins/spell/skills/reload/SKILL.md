---
name: reload
description: Validate a plugin's skills after you edit them and tell you how to load the changes in Claude Code and Codex. Run only when explicitly invoked.
disable-model-invocation: true
---

# Reload edited skills

After editing a skill in a plugin source directory (the folder holding `.claude-plugin/` or `.codex-plugin/` and `skills/`):

1. Ask the user for the plugin directory if it is not obvious from the working directory.
2. Validate it: `claude plugin validate <plugin-dir>`. Also check that each `skills/<name>/SKILL.md` has frontmatter whose `name` matches its folder and a non-empty `description`. Report any error and stop; do not claim the reload worked.
3. Tell the user how each tool picks up the change:
   - Claude Code reads a local plugin source directly: a new session sees the edit; in an open session run `/reload-plugins`. When the marketplace points at a generated copy (spell's points at `build/claude/spell`), run the repo's build script first (step 4). For a marketplace install, `/plugin marketplace update <name>` pulls the published version first.
   - Codex copies plugins into its own cache: reinstall or update the plugin through Codex's plugin flow, then start a new session.
4. If the repo has its own sync or build script for skills (a Makefile target, `bin/` script), say so and run it only when the user asks.

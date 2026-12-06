---
name: installer
description: "Switch spells on or off for Claude Code and Codex: list them, pick the ones to change, rebuild. Run only when explicitly invoked."
disable-model-invocation: true
allowed-tools: Bash(printf 'Claude Code'), Bash(python3 "${CLAUDE_SKILL_DIR}/scripts/spells.py" *)
---

# Spell installer

Switches spells on or off. A spell that is off is left out of the copies Claude Code and Codex load, so neither lists it nor reads its description. `installer`, `standards` and `code-design-patterns` are locked on.

Run `python3 <this skill's directory>/scripts/spells.py`, below called `spells.py`.

1. **Arguments.** When the invocation names spells, such as `enable recap` or `disable harness-eval popular-skills`, skip to step 4 with exactly those names.
2. **Current state.** Run `spells.py list --json`. Each spell has `name`, `enabled`, `locked`, `model_invoked`.
3. **Picker**, by the Host section below:
   - **It reads `Claude Code`**: ask with AskUserQuestion, `multiSelect: true`. Question texts must differ (AskUserQuestion refuses repeats): "Which of these spells should switch (1 of N)? Picked spells flip: on becomes off, off becomes on.", with the count in each. Leave out the locked spells. Put at most 4 spells per question and use up to 4 questions, in list order, headers `Spells 1`, `Spells 2`, and so on. Label each option `<name> (on)` or `<name> (off)`. Description: `model-invoked: its description is in every session` or `user-invoked: loads only when you type it`. With more than 16 switchable spells, show the rest as a list and ask for names instead.
   - **It still holds the shell line as literal text** (Codex or another host): print the switchable spells as a numbered list (`1. recap (on), model-invoked`), name the locked ones in one line, and ask which numbers to switch. Stop and wait for the reply.
   - Nothing picked: say `No change.` and stop.
4. **Apply.** Run `spells.py set --enable <names that were off> --disable <names that were on>`, leaving out an empty flag. It writes the state, then runs `bin/skills-sync`, which validates and rebuilds both copies. Report the `on:` and `off:` lines. On a non-zero exit, report its error lines and stop. A refused choice (`nothing changed`) left everything as it was. A failed rebuild (`the choice is saved`) kept the choice, so rerunning `bin/skills-sync` finishes it.
5. **Reload.** Claude Code: run `/reload-plugins`, or start a new session. Codex: start a new session.

## Host

!`printf 'Claude Code'`

## Notes

State lives in the spells repo's `state/spells.json` (git-ignored), as `{"disabled": [...]}`. Edit it by hand only with care: the next session's self-heal or `bin/skills-sync` rebuilds from it.

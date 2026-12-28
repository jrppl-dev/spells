---
name: harness-tokens
description: Report the boot tokens and per-turn context growth of one prompt with and without the user's agent configuration, for Claude Code or Codex. Run only when explicitly invoked.
disable-model-invocation: true
---

# Harness token report

Measures what the harness costs on every model call. **Harness** is the user's normal configuration; **native** is the same tool with user settings, hooks, plugins, MCP servers and skills switched off. Both run the same model in the same directory, so the difference is the harness.

```sh
python3 -I <this skill's directory>/scripts/harness_tokens.py --client claude|codex [--model M] [--turns 4] [--grow 600] [--cwd <project>] [--handoff-at 150000]
```

Turn 1 is a one-word reply (the boot). Later turns each ask for the numbers 1 to `--grow` (one call, no tools), so a turn's input tokens are exactly the context the model read and the growth is a clean slope. Defaults: Haiku for Claude, the `config.toml` model for Codex, four turns, a new empty directory. The report is saved in `~/.spellbook/state/harness-token-reports/` (`$AI_HOME` moves the home folder; `--out` overrides it).

## Steps
1. **Plan.** Pick the client (the tool this session runs in, unless the user names the other), the model and the directory. `--cwd <project>` puts that project's instruction files in both variants, which shows the real start of a session there. Run `--dry-run` and tell the user the call count (two variants times the turns, plus one free `/context` for Claude). Wait for the user's yes before any call.
2. **Run** the command. Exit 3 names the failure (usage limit, missing binary, no usage block); report it and what ran before it. A failed run leaves no report to compare.
3. **Read** the report in this order: the boot overhead (harness minus native, the constant added to every call), whether the per-turn growth differs between variants (a difference means the harness changes what turns add), then the `/context` rows and the line stating how much of the boot `/context` leaves unitemised.
4. **Compare** against the newest earlier report with the same client, model and directory when tuning the harness. One harness change between two reports, or the difference is unattributable.
5. **Report** three things: the boot table, the growth table, and one sentence each on what the numbers mean for the quota (overhead times calls per session; context at the handoff limit compared with the boot). Offer cuts from the `/context` rows; apply none without the user's request.

Done when the user has both tables, the reading, and any unreconciled gap stated as a gap.

## Limits
- Haiku's system prompt differs from Sonnet's and Opus's by a few hundred tokens; pass `--model` to match the model under investigation.
- Real turns grow faster than this probe because tool output lands in the context. The projected turns to the handoff limit is an upper bound; the limit is the `--handoff-at` value (example default 150,000 tokens; the user sets their own); set it to where you hand off or compact.
- The Claude probe deletes its own session transcripts afterwards; the Codex probe deletes its rollout file. Neither touches other sessions.
- Codex boot overhead repeats to within 10 tokens across runs. Native Codex growth turns have been erratic (one run showed turn 2 no larger than turn 1, unexplained), so read Codex growth from the harness column and rerun before drawing a conclusion from the native one.
- Codex reads per-call usage from the thread's rollout file because `turn.completed` reports a running total for the whole thread.

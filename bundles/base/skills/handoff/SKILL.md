---
name: handoff
description: Save a short note so another session, in Claude Code or Codex, can continue this work, or resume from one. Use for "handoff", "save a handoff" or "resume <slug>".
---

# Handoff

Notes live in `.handoffs/<slug>.md` at the project root, so both apps can read them. If the folder is missing, create it with a `.gitignore` containing only `*`, which keeps the notes out of Git.

## Save

1. Use the slug the user gave. Without one, make a short one from the goal and state it.
2. If that note exists and this session wrote or resumed it, replace its content. If it belongs to other work, use `<slug>-2`.
3. Write 150 to 300 words that a fresh session can follow alone, with these sections: Goal, Current state, Changes made, Failed attempts, Next steps, Suggested skills. Write "None" in an empty section.
4. Point to specs, plans, commits and diffs by path, URL or SHA. Replace secrets and personal data with `<redacted>`.
5. End by telling the user to open a new session in this folder and say `resume <slug>`.

## Resume

1. Read `.handoffs/<slug>.md`. Without a slug, list the notes; if there is more than one, ask which.
2. Check the files, branch and results it mentions, because the note is a snapshot.
3. Summarize where the work stands in a few lines, then continue from Next steps.

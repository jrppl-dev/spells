---
name: recap
description: >
  Produce a concise title and current-session recap when the user asks what this
  Claude Code or Codex conversation is about, or asks to recap or label it. Not a
  persistent handoff.
---

# Session Recap

Summarize the active conversation so the user can recognize it among open
sessions and see what remains. Use only this conversation and actions already
observed in it. Do not inspect other sessions, search memory, or run tools just
to prepare the recap. Do not present a planned action as completed; mark
unverified current state as `not checked`.

Output exactly two lines:

```text
Title: <3–8 specific words describing the goal or outcome>
↳ Recap: Goal: <what the session is trying to do>. State: <what is done and the key unresolved point, if any>. Next: <the immediate next action, or `none — complete`>.
```

Keep the recap line under 45 words. Include the most identifying project or
subject when useful. Prefer concrete progress and blockers over generic phrases
such as “work in progress.” If the session has not made progress yet, state that
plainly rather than inventing it.

The title is a suggestion; this skill does not change client session metadata.
In Claude Code, `/recap` is the built-in one-line summary and `/rename <title>`
applies a session name. Mention those commands only when the user asks how to
apply a title or use Claude's built-in recap.

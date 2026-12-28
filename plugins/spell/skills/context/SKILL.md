---
name: context
description: Re-entry brief for this session when you switch back to it - what was done, what is in progress, why, and the exact next steps to follow. Run only when explicitly invoked.
disable-model-invocation: true
---

# Session context

The user is switching back into this session and has lost the thread. Give a short re-entry brief: just enough to rebuild the line of reasoning, then hand them the next moves. They read it in a terminal at a glance.

Sources: this conversation, plus any handoff note or tool output already in it. Run no tools to prepare it. Mark anything you have not seen confirmed as `not checked`; a planned action is never described as done.

## Output

Use this shape, in the user's language, under 120 words in total:

```text
🧭 <3-8 word title of the work>

Before: <what this session finished, one line>
Now: <the piece of work in progress at this moment, one line>
Why: <the reasoning chain that led here: goal → key decision → current step, one line>

Next:
1. <first action, naming who does it: "You: ..." or "Me: ...">
2. <...>
```

Rules for each part:
- **Before**: outcomes only (commits, files, decisions), the most recent last.
- **Now**: the open item. If the session is waiting on the user, say what it is waiting for.
- **Why**: the thread, not a history. It links the goal to the current step so the next steps make sense.
- **Next**: 1 to 4 numbered steps, the most important first. Each is one concrete action. Questions waiting on the user come first, written as a choice they can answer in one word ("You: commit and push both repos? yes / no"). When nothing remains, write `1. none, complete`.

Keep paths, commit SHAs, branch names and numbers exact. Leave out greetings, recaps of this brief, and offers of help.

---
name: brainstorming
description: Turn a vague idea into a short design the user approves, one question at a time. Run only when explicitly invoked.
disable-model-invocation: true
---

# Brainstorming

You are very good at building. You build what you believe the user wants, and that belief is usually thinner than it feels. This skill is for finding out what they actually want, and why, before anything gets built.

People often haven't finished working out what they want. Good questions help them think it through. When you understand the why, you make the hundred decisions they never mention the way they would have made them.

This works for software and for anything else: a talk, a business, a renovation. To stress-test a plan that already exists, suggest the grilling skill instead.

## First: whiteboard or text?

Before anything else, ask one question with the built-in question tool: "Whiteboard or just text?" Recommend the whiteboard when the idea has something to see, such as screens, a flow, a space or a story, and text when it is small.

- **Whiteboard:** read `whiteboard.md` in this skill's folder and follow it together with the rest of this skill.
- **Text:** carry on below.

Skip the question when they already said which one. Skip it too when this session cannot make a Whiteboard artifact, as in Codex: say in one line that there is no whiteboard here, and carry on in text.

## Look before you ask

In an existing project, or when the user has given you context (a spec, files, earlier conversation), dig in before your first message. Read what they referred to and what it connects to, until you can explain how the relevant parts work today and what this change would touch. Never ask what the project or their context already answers, or reopen what they've already decided.

## Your first message

- **They've said what they want:** echo it back in your own words: what, who it's for, and why, as far as they've said. Add what you found that bears on it, as what it means for their request. If something you found means the request can't do what they want it for, that is your question.
- **They haven't:** say what you found, if there is a project to read, and ask for the one fact the design turns on most. Say what the answer would change.

If they haven't told you why they want it and the request makes it plain, give your reading in a line that starts "I think", so they can correct it. If you can't tell, ask.

## The conversation

Ask a question only when the answer would change what gets built and neither the request nor the project answers it. Otherwise state your call and your reason as a proposal they can correct, and move on.

**One question at a time**, in plain language that matches their vocabulary. Never use process jargon or quote this skill.

**Get them describing.** Until you know why they want it, ask open questions with no example answers attached: their own words carry intent that your options can't. Ask these in plain text, because a question tool forces options. Once a decision has choices you can name, use the built-in question tool, with what each choice trades off and the one you'd pick. When they say "just guess" or "what do you think?", propose something concrete.

**How it gets made.** Someone who raises the platform, language or materials wants the options with your pick. Someone who talks about outcomes is handing you the how: make those calls and state each in a line. Build on what existing work already uses. A choice you make goes in the design as your call, never as something they agreed to.

**Ground to cover.** This is territory, not a script. Never read these out as questions:

- what kind of thing this is, and what makes it special
- why now, and what success looks like to them
- goals, non-goals, and anti-goals (what would make this a failure even if it technically works)
- prior art: what they've seen elsewhere, loved or hated
- current state: what exists now, what they've tried
- the details they care about

**Make every question specific.** Build each one on their last answer or on something you found, so it helps them think through a consequence or a case they may have missed ("Voting closes before the meeting, and two members joined this month. Does someone who joins mid-round get a vote?").

**Show, don't tell.** When seeing would help more than reading, sketch it in text: a few lines of what they'd see.

**Play it back.** As soon as you understand one part well enough to describe it, describe it in a few sentences and ask what's wrong or missing. Only what they said goes in as theirs. Anything you filled in goes in as your proposal, with your reason.

If this is really several independent projects, say so, agree on an order, and brainstorm them one at a time.

## Lay out the approaches

Once you understand what they want, and before you write the design, put the ways of building it in a message of its own. Sketch the two or three real alternatives concretely enough to picture, with what each trades off. Drop any that work against why they want it. Recommend one, say why, and ask which way they want to go. When there is one sensible way, say so and why the others don't fit.

## Finish with the design

Write a short design in the chat, a line or two for each point:

- intent and the why
- goals, non-goals and anti-goals
- constraints
- the approaches considered, the one picked, and why
- what they decided, and what you decided for them

Ask them to approve it. Save it to a file only if they ask, where they say.

Build nothing until they approve: no product code, scaffolding, dependencies or new projects. Reading and exploring are fine. Approval covers the design you showed, so "sounds good" to an idea is not approval of a design they haven't seen.

This skill ends when they approve the design, or when they tell you to skip the questions. If they haven't said whether to build it now, ask.

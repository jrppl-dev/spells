# The status line

[← Back to the README](../README.md)

It shows how much room and quota you have left, so nothing runs out by surprise. Claude Code only.

## Themes

```text
/statusline-theme            shows the themes and the active one
/statusline-theme fallout    changes it
```

**`default`**

<p><img src="img/statusline-default.svg" alt="The default theme: short rows with an emoji for each figure" width="100%"></p>

**`matrix`**

<p><img src="img/statusline-matrix.svg" alt="The matrix theme: green text, thin gauges and digital rain" width="100%"></p>

**`fallout`**

<p><img src="img/statusline-fallout.svg" alt="The fallout theme: amber text, block gauges" width="100%"></p>

Updates keep your theme, except the [move from the old names](install.md#move-from-the-old-names). Run `/statusline-theme default` to go back to the default.

Other open sessions change within a few seconds.

## What each row means

| `default` | `matrix` | `fallout` | Shows |
|---|---|---|---|
| 📂 | PATH | VAULT | The folder where the session is open, and its Git branch |
| 👤 | OPERATOR | DWELLER | The account you are signed in with |
| 🤖 | CONSTRUCT | TERMINAL | The model |
| 🧠 | SIGNAL | RADS | Context: how much the agent re-reads on every turn |
| ⏳ 5h | UPLINK, 5H | STATUS, AP | What is **left** of your 5-hour quota, and when it resets |
| 📅 week | WEEK | HP | What is **left** of your weekly quota, and the day it resets |
| 📚 🤝 🔌 | PROGRAMS | PERKS | The skills, agents and MCP servers used in this session |
| 📋 copy | EXIT | EVAC | Appears when it is time to hand off, with the command to copy |

> [!NOTE]
> It shows your email and folder names. Hide them before you share a screenshot.

## When the context gets big

<p align="center"><img src="img/meme-fine.jpg" alt="The dog in the burning room, in a wizard hat. Context: 300,000 tokens. This is fine." width="400"></p>

<p><img src="img/statusline-handoff.svg" alt="The fallout theme past the limit: a full red context gauge and the handoff command" width="100%"></p>

The context turns yellow at 200,000 tokens and red at 300,000. Copy the command, save the handoff and carry on in a new session.

To use other limits, set these before you start Claude Code:

```sh
export HANDOFF_WARN=120000   # yellow
export HANDOFF_AT=180000     # red
```

Quota gauges turn yellow with 30% left and red with 10% left.

## Where it appears

- **Terminal:** under the prompt.
- **Desktop app:** above the prompt, in Code tab sessions that run on your computer. It has no background of its own. `matrix` and `fallout` use bright colors, so they read best in dark mode.

It needs Claude Code 2.1.358 or later. In the terminal, a `statusLine` in your own settings replaces it.

## Add a theme

1. Copy a theme in [`themes.js`](../bundles/gandalf/statusline/themes.js) and add its name to `themes`. Use colors 16 to 255.
2. Run `claude plugin test bundles/gandalf`.
3. Follow [Release a change](../CONTRIBUTING.md#release-a-change).

The pictures here come from the real code. Redraw them with `node docs/img/statusline.mjs`.

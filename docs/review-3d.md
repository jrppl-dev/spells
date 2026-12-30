# Review changes in 3D

[← Back to the README](../README.md)

<p align="center">
<img src="img/review-3d-stark.jpg" alt="Tony Stark stares at a hologram: What tha fu is the code about?" width="640"><br>
<img src="img/review-3d-gandalf.jpg" alt="Gandalf answers: Git blame: you, 3 weeks ago" width="640">
</p>

You start at the folders and fly into the code. Green is changed, grey is not.

| You want to see | Type in Claude Code |
|---|---|
| Your changes | `/spells-dev:code-review-3d` |
| One PHP or Python file, with who calls it and what it calls | `/spells-dev:code-review-3d src/Entity/Post.php` |

In Codex, type `$` instead of `/`. It needs [`spells-dev` turned on](install.md#turn-on-spells-dev-in-one-project) in the project.

The pictures below show Symfony's public blog app, with a made-up change.

<p align="center"><img src="img/meme-brain.jpg" alt="The expanding brain meme: read the diff, see who calls it, walk through the tunnel, talk to Claude about it" width="480"></p>

## 1. Pick a change

<p><img src="img/review-3d-changes.jpg" alt="Folders with changes are green, with the number of changed files. Below, the list of changed files." width="100%"></p>

## 2. Read it

You see one method. Click a call to open what it calls.

A new class opens with all its code. Any other class shows the first line of each method: click its name to open it. A Python file does the same with its functions and classes.

<p><img src="img/review-3d-code.jpg" alt="Code view: one method, with its changed lines in green and its calls underlined" width="100%"></p>

Scroll to read, as in an editor. The arrow keys, **Page Up**, **Page Down**, **Home** and **End** work too. To zoom, hold **Cmd** or **Alt** and scroll.

Drag to turn the view, and click **Focus** to set it straight again. To move it freely, hold **Cmd** or **Alt** and drag, or drag with the right or middle mouse button.

The side buttons of the mouse go back and forward through every place you visited, as in PhpStorm. Your browser's own back and forward do the same.

Press **Shift** twice to search, as in PhpStorm. It finds classes, methods, files and text. It searches the code on this page, not the whole project.

## 3. See the whole picture

**Map** shows who calls what. Here scrolling zooms, and **Cmd** or **Alt** with scrolling moves the view.

<p><img src="img/review-3d-map.jpg" alt="Map view: methods joined by lines that show the calls" width="100%"></p>

**Tunnel** puts each called method inside the one that calls it. Scroll to go deeper.

<p><img src="img/review-3d-tunnel.jpg" alt="Tunnel view: a method framed inside the method that calls it" width="100%"></p>

## 4. Leave notes for Claude

Click a line and write what should change. You can also write your own version of the code. Your files stay as they are.

Then ask Claude to take care of your notes. The answers show up next to them.

<p><img src="img/review-3d-notes.jpg" alt="The notes panel: a note with a new version of line 127, and an older note marked done with Claude's answer" width="100%"></p>

## 5. Talk it over with Claude

Talk about the code while you look at it. Claude knows what is on your screen, and shows its ideas there. Ask anything: "why is it like this?", "show me another way", "draw the plan".

**While Claude explains**, the lines it talks about are highlighted and the rest is dimmed. Press Escape or **Clear highlight** to see everything again.

**A plan** is a diagram. Click a box to open its code.

<p><img src="img/review-3d-plan.jpg" alt="A plan with three steps beside a diagram: a changed command and a controller both ask a new method, and an old method goes away" width="100%"></p>

**A new version** of a method stands beside the current one. Your code does not change until you ask.

<p><img src="img/review-3d-compare.jpg" alt="The current method on the left with old lines in red, the idea on the right with new lines in green" width="100%"></p>

To speak instead of typing, open the session in the Claude desktop app and click **Talk to Claude**. Click the glowing hologram on the page to jump to the session that opened it. It cannot start the call by itself.

Other agents and scripts can show ideas too: see [the format](../bundles/dev/skills/code-review-3d/SKILL.md#4-talk-about-the-code).

## Good to know

- **PHP and Python.** Other changed files show their changed lines, without calls.
- For PHP code, **PHP must be on your computer**, not only in Docker.
- The first time in each project or worktree, it asks to download the tool that finds the calls: PHPStan for PHP (32 MB) or ty for Python (15 MB). That first review is slower.
- Your code does not change and does not run. It changes only when you ask, in a note or in the talk.
- Everything stays in your project, in `.code-maps/`, which Git ignores: the page, your notes and those tools. Delete the folder to remove it all. The page holds your source code, so do not share it.
- A call with a **dotted line** is one it is not sure about. In Python, type hints make more calls clear.
- Calls made from Twig templates or configuration files are not found.

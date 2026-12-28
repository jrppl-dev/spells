# Coming: review changes in 3D

[← Back to the README](../README.md)

<p align="center">
<img src="img/review-3d-stark.jpg" alt="Tony Stark stares at a hologram: What tha fu is the code about?" width="640"><br>
<img src="img/review-3d-gandalf.jpg" alt="Gandalf answers: Git blame: you, 3 weeks ago" width="640">
</p>

> [!NOTE]
> This is a demo on Symfony's public blog app, with a made-up change. It is **not** in Spells yet, so there is nothing to install.

You start at the folders and fly into the code. Green is changed, grey is not.

## 1. Pick a change

<p><img src="img/review-3d-changes.jpg" alt="Folders with changes are green, with the number of changed files. Below, the list of changed files." width="100%"></p>

## 2. Read it

You see one method. Click a call to open what it calls.

<p><img src="img/review-3d-code.jpg" alt="Code view: one method, with its changed lines in green and its calls underlined" width="100%"></p>

## 3. See the whole picture

**Map** shows who calls what.

<p><img src="img/review-3d-map.jpg" alt="Map view: methods joined by lines that show the calls" width="100%"></p>

<p><img src="img/review-3d-portal.jpg" alt="Gandalf walks into a tunnel of glowing frames, with JARVIS at his shoulder" width="100%"></p>

**Tunnel** puts each called method inside the one that calls it. Scroll to go deeper.

<p><img src="img/review-3d-tunnel.jpg" alt="Tunnel view: a method framed inside the method that calls it" width="100%"></p>

## 4. Leave notes for Claude

Click a line and write what should change. You can also write your own version of the code. Your files stay as they are.

Then ask Claude to take care of your notes. The answers show up next to them.

<p><img src="img/review-3d-notes.jpg" alt="The notes panel: a note with a new version of line 127, and an older note marked done with Claude's answer" width="100%"></p>

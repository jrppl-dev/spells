# 📜✅ spell-tasks

<p align="center"><img src="../../docs/img/wizard.svg" alt="The spellbook wizard: a cartoon wizard with a starry hat, a glowing staff and an open spellbook" width="240"></p>

<p align="center"><em>🧙 Every great spell starts as a humble checkbox.</em></p>

Even wizards keep a to-do scroll. This is the enchanted one: tick an item and it stays ticked. ✨

A Claude Code mod that adds a **Tasks** pane: local markdown checklists you can tick off with a click, beside the chat. Lists are plain files, so a small CLI, your editor and other coding agents (Codex, Cursor, …) can read and update the same lists.

## 🪄 Install

Part of the `spell` marketplace (this repository). At a Claude Code prompt in a terminal:

```
/plugin marketplace add <owner>/<this repo>
/plugin install spell-tasks@spell
```

Then run `/todo` to open the pane.

## 📋 Lists

One file per list, `<folder>/<list>.md`:

```markdown
# PROJ-123 Checkout rework

## Backend
- [x] Validate the cart before payment
- [ ] Retry failed webhooks
  - [ ] Add idempotency key

## Docs
- [ ] Document the new error codes
```

- `- [ ]` is open, `- [x]` is done, `#` headings group items, two-space indent nests.
- Three scopes, one folder each:
  - **local**: `.tasks/` in the folder the session runs in (the pane never uses the home folder for it).
  - **global**: the plugin's **Lists folder** option (`/config`), else `$SPELL_TASKS_DIR` (legacy name `$DEV_TASKS_DIR` still read), else `state/tasks` in the harness home (`$AI_HOME`, else `~/.spellbook`).
  - **personal**: a folder in your Obsidian vault, offered only when Obsidian is installed and exactly one vault is found (the open one, else the only one in Obsidian's registry; `$OBSIDIAN_VAULT` picks one explicitly). `$OBSIDIAN_TASKS_DIR` names the folder inside the vault (relative, no `..`; default `Tasks`). Lists created or moved there get Obsidian properties (`tags: [reference]`, `created:`). Without Obsidian the pane and CLI offer local and global only.
- Lists kept in another folder are not moved automatically: use `m` in the pane or `tasks move`, or point `$SPELL_TASKS_DIR` at that folder.
- The pane opens the list whose name matches the current git branch, or a prefix of it (branch `PROJ-123-checkout` opens `PROJ-123`); otherwise the most recently changed list. `1`-`9` switch lists.
- A list holding a line `<!-- pinned -->` opens the pane at session start (project lists first, then global, by name).
- Click an item to toggle it. The pane rereads the file every 2 seconds, so edits from anywhere show up.

## ⌨️ In the pane

| Key or control | Does |
| --- | --- |
| click an item | mark it done or open |
| `i`, then type and Enter | add a task at the end of the list |
| `✎` beside an item | edit its text (Enter saves, `cancel` drops the edit) |
| `✕` beside an item | delete it with its nested subtasks |
| `c` | clear every done task |
| `h` | hide or show done tasks |
| `u` | undo the last delete, clear or list delete (only while the file is unchanged since) |
| `n` | new list: first asks "Personal list?" (`y` stores it in Obsidian, `n` goes on), then "Where?" (`l` local, `g` global); the personal question is skipped without Obsidian. A local list is refused when the session runs in the home folder |
| `m` | move the list to another scope (`l`, `g` or `p`); copies, checks the copy, then removes the original, and never overwrites a list of the same name |
| `a` | archive the list to `.archive/` |
| `d`, then `y` | delete the list file (`n` keeps it) |
| `1`-`9` | switch list |

Letters reach the text field while it has the focus; Esc hands them back to the pane.

## 🤖 CLI and other agents

`bin/tasks` is a dependency-free Python 3.9+ script working on the same folder. Put it on your `PATH`, for example:

```
ln -s "<path to this repo>/plugins/spell-tasks/bin/tasks" ~/.local/bin/tasks
```

```
tasks                      # list for the current git branch (or newest)
tasks ls                   # all lists with progress and scope
tasks scopes               # where local, global and personal lists live, and which are available
tasks show <list>          # one list, items numbered
tasks new <list> --personal|--global|--local   # create an empty list
tasks add <list> "text"    # append an open item to an existing list
tasks add <list> "text" --personal   # same, creating the list in that scope when missing
tasks done <list> 2 5      # mark items 2 and 5 done
tasks undo <list> 2        # reopen item 2
tasks move <list> personal # copy to another scope, check, remove the original
```

With Obsidian available, `tasks add` does not create a list without a scope: whoever creates a list (you or an agent) asks first whether it is personal; if not, global or local, and passes the answer as the flag. Without Obsidian, `tasks add` creates a missing list in the project's `.tasks/` (global in the home folder), as before.

To let another agent use the lists, add a line like this to its instructions (for Codex, `~/.codex/AGENTS.md`):

```
Task lists are markdown files (`- [ ]` open, `- [x]` done) in a project's `.tasks/`, the global state/tasks folder, or the Obsidian vault. When asked for a task list, what is left, or to mark items done, use the `tasks` CLI or edit the file; name a ticket's list by its key. Before creating a new list, ask the user whether it is personal (Obsidian), else global or local, then `tasks new <list> --personal|--global|--local`.
```

## 🔍 What it touches

The pane reads and writes only `.md` files in the three lists folders, reads Obsidian's registry file and checks for the Obsidian app to find the vault, and runs `git rev-parse --abbrev-ref HEAD` to pick the list for the current branch. No network access.

## 🛠️ Development

```
claude plugin validate .
claude plugin test .
```

## 📄 License

MIT

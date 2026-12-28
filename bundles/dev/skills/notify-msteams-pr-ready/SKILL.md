---
name: notify-msteams-pr-ready
description: "Post a card to a Microsoft Teams chat saying a GitLab merge request is ready for code review again, with its title, link and what was addressed since the last review. Sends an external message: always shows the draft and waits for the user's approval first."
argument-hint: "[MR number, URL or branch]"
disable-model-invocation: true
---

# Notify Teams: merge request ready for review

Posts one Adaptive Card to a Teams chat through a Teams Workflows webhook
("Send webhook alerts from anyone to Teams"). Needs macOS, `glab` signed in to
GitLab, and Python 3.11 or later.

Run `scripts/send_card.py` itself (it is executable), never through
`python3 <path>`. Save temporary files in the session scratchpad, not in the
repository, and give `>` redirections literal absolute paths.

## Setup (once per developer, done by the user)

- Config: copy `config.example.toml` to
  `~/.config/spells/notify-msteams-pr-ready.toml` (or keep it elsewhere
  and add `--config <path>` to every command below) and fill in
  `chat_name`, `keychain_service` and, optionally, `gitlab_repo`.
- Webhook: in the Teams chat, add the Workflows template "Send webhook alerts
  to a chat", copy the URL it gives, and store it from the clipboard in a
  terminal outside the agent session:
  `security add-generic-password -U -s <keychain_service> -a "$USER" -w "$(pbpaste)"`.
  Not the interactive `-w` prompt: it cuts the URL at 128 characters.

The webhook URL lives only in Keychain; the script reads it itself. Never read,
print, pass or store it anywhere else, and never put it in the config.

## 1. Load the settings

Run `<skill dir>/scripts/send_card.py --show-config`. It prints `chat_name`,
`gitlab_repo` and `keychain_service`. If it reports a missing or invalid config,
give the user its message verbatim and stop.

Below, `-R <gitlab_repo>` is added to `glab mr view` only when `gitlab_repo` is
set; without it, glab uses the repository of the current directory.

## 2. Find the merge request

- With an argument, use it (`123`, `!123`, an MR URL or a branch). Without one,
  use the current branch.
- `glab mr view <iid or branch> [-R <gitlab_repo>] --output json` into the
  scratchpad, then read it with `python3 -I`: `iid`, `project_id`, `title`,
  `web_url`, `author.username`, `state`, `draft`.
- Stop and tell the user if there is no open MR, it is merged or closed, or it is
  a draft (ask whether to mark it ready first; do not change it yourself).

## 3. Work out what was addressed

API paths use the MR's numeric `project_id`, so they work from any directory.

- Reviewers are everyone except the MR author, the current user
  (`glab api user` → `username`) and bots (such as GitLabDuo). Skip `system`
  notes.
- Take the MR's newest commit
  (`glab api "projects/<project_id>/merge_requests/<iid>/commits?per_page=100"`).
- The cutoff is the latest reviewer note created *before* that commit
  (`glab api "projects/<project_id>/merge_requests/<iid>/notes?sort=desc&per_page=100"`).
  A reviewer reply that came after the fix does not move it.
- List the commits newer than the cutoff and turn them into at most 5 short,
  plain notes (one per fix, no hashes, no ticket prefixes). Skip commits that
  only merge the target branch.
- No reviewer note before the newest commit (first review), or no commit after
  the cutoff: send the card without notes.

## 4. Show the draft and wait

```
<skill dir>/scripts/send_card.py --mr-ref "!<iid>" --title "<title>" \
  --url "<web_url>" [--note "<note>"]...
```

Without `--send` the script only prints the card; nothing is posted.

Show the user the card's text and the commits each note came from, so they can
add or drop items. Then ask, in a paragraph of its own: "Want me to post this to
the <chat_name> chat in Teams?" Post only after a yes in this conversation; an
edit request means a new draft and a new question.

## 5. Send

Run the same command with `--send` added, only after that yes. `HTTP 202` means Teams accepted it;
delivery is asynchronous, so ask the user to confirm it appeared in the chat.

If the script reports that the Keychain item is missing, is not a
Teams Workflows URL or is cut off, give the user its message verbatim (it contains the `security` command to run
with the `!` prefix) and stop. On an HTTP error, report the status; do not retry
more than once.

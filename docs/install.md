# Install, update and fix

[← Back to the README](../README.md)

First install: follow [the README](../README.md#install). This page covers everything after that.

- [Turn on `spells-dev` in one project](#turn-on-spells-dev-in-one-project)
- [Update](#update)
- [Turn off or remove](#turn-off-or-remove)
- [Something is wrong](#something-is-wrong)

## Turn on `spells-dev` in one project

The coding skills are only useful where there is code, so turn them on project by project. `spells-design` works the same way: change the name in the commands.

**Claude Code.** Run this inside the project:

```sh
claude plugin install spells-dev@spells --scope local
```

`local` keeps the choice on your computer. Use `--scope project` to share it with everyone who uses the repository.

**Codex.** Its installer turns a plugin on everywhere, so it takes three steps:

1. Install it: `codex plugin add spells-dev@spells`
2. Turn it off by default. In `~/.codex/config.toml`:

   ```toml
   [plugins."spells-dev@spells"]
   enabled = false
   ```

3. Turn it on in the project. In `.codex/config.toml` inside the project:

   ```toml
   [plugins."spells-dev@spells"]
   enabled = true
   ```

Codex reads the project file only when you trust that folder. Installing the plugin again turns it back on everywhere, so repeat step 2 after that.

## Update

**Claude Code**

```sh
claude plugin marketplace update spells
claude plugin update spells-base@spells
claude plugin update spells-dev@spells --scope local   # inside each project that has it, same for spells-design
```

**Codex**

```sh
codex plugin marketplace upgrade
```

Then open Codex, type `/hooks` and approve the `spells-base` hooks again if it asks. Codex skips a changed hook until you approve it.

Restart open sessions in both apps. They keep the old version until then.

## Turn off or remove

| | Claude Code | Codex |
|---|---|---|
| Turn off | `claude plugin disable spells-dev@spells` | `enabled = false` in `config.toml`, as above |
| Remove | `claude plugin uninstall spells-dev@spells --scope local` | `codex plugin remove spells-dev@spells` |

## Something is wrong

<p align="center"><img src="img/meme-panik.jpg" alt="Panik: Codex ignores all the rules. Kalm: you only had to approve the hooks. Panik: you updated, approve them again." width="400"></p>

| What you see | Likely cause | Do this |
|---|---|---|
| Codex ignores the rules and can open `.env` | The hooks are not approved | Type `/hooks` and approve the three `spells-base` hooks |
| Codex never picks a skill by itself | Codex hides the skill descriptions | `codex features disable omit_skill_descriptions`, then a new session |
| "The coding standards (`spells-dev`) are not enabled in this project" | `spells-dev` is off here | [Turn it on](#turn-on-spells-dev-in-one-project), or carry on without it |
| `spells-dev` is on in the project file, but Codex ignores it | Codex does not trust the folder | Open Codex in that folder and trust it |
| Claude Code refuses to update, or says the histories are unrelated | You added Spells before December 28, 2026. The repository was started again then | `claude plugin marketplace remove spells`, then [install again](../README.md#install) |
| An update changed nothing | The session is old, or the version number did not change | Restart the session. If you changed the bundle, [raise its version](../CONTRIBUTING.md#release-a-change) |
| No status line | Claude Code is too old, or your settings have their own `statusLine` | Update to 2.1.358 or later, or remove your `statusLine` |
| "Spells protects .env files and credential folders" | The guard stopped a command that names a secret file | Run that command yourself, outside the agent |

To see what is installed, run `claude plugin list` or `codex plugin list`.

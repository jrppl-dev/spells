# Install, update and fix

[← Back to the README](../README.md)

First install: follow [the README](../README.md#install). This page covers everything after that.

- [Turn on `frodo` in one project](#turn-on-frodo-in-one-project)
- [Add the browser](#add-the-browser)
- [Update](#update)
- [Move from the old names](#move-from-the-old-names)
- [Turn off or remove](#turn-off-or-remove)
- [Something is wrong](#something-is-wrong)

## Turn on `frodo` in one project

The coding skills are only useful where there is code, so turn them on project by project. `galadriel` works the same way: change the name in the commands.

**Claude Code.** Run this inside the project:

```sh
claude plugin install frodo@spells --scope local
```

`local` keeps the choice on your computer. Use `--scope project` to share it with everyone who uses the repository.

**Codex.** Its installer turns a plugin on everywhere, so it takes three steps:

1. Install it: `codex plugin add frodo@spells`
2. Turn it off by default. In `~/.codex/config.toml`:

   ```toml
   [plugins."frodo@spells"]
   enabled = false
   ```

3. Turn it on in the project. In `.codex/config.toml` inside the project:

   ```toml
   [plugins."frodo@spells"]
   enabled = true
   ```

Codex reads the project file only when you trust that folder. Installing the plugin again turns it back on everywhere, so repeat step 2 after that.

## Add the browser

Optional. The `browser` skill reads pages that need JavaScript. It tries [Kitesurf](https://blog.cloudflare.com/kitesurf/), Cloudflare's browser for agents, and then a clean Chrome:

| | Browser | Tool to install | Where the page opens | You need |
|---|---|---|---|---|
| 1 | Kitesurf | [`cf`](https://github.com/cloudflare/cf), from Cloudflare | On Cloudflare's servers | Node.js and a Cloudflare account |
| 2 | Chrome | [`chrome-devtools-mcp`](https://github.com/ChromeDevTools/chrome-devtools-mcp), from Google | On your computer, with an empty profile | Node.js and Google Chrome |

Ask the agent to install them, once per computer. It asks for your yes before each one. You can also run the commands yourself:

```sh
npm install -g --ignore-scripts cf@1.4.0
cf auth create spells-browser --scopes browser-rendering.write
npm install -g --ignore-scripts chrome-devtools-mcp@1.17.0
```

The second command opens Cloudflare in your browser. The access you approve covers Cloudflare's browsers and nothing else in your account.

- Cloudflare sees the address of each page it opens. The skill uses Chrome for private addresses.
- The skill never uses your own Chrome tabs or sign-ins.
- It turns off the usage statistics of both tools.
- Kitesurf is in beta, and free within its limits. The skill only reads pages with it.

Some sites block automated reading, and the skill stops there. Without it, everything else in `gandalf` works the same.

To remove both:

```sh
cf auth delete spells-browser
npm uninstall -g cf chrome-devtools-mcp
```

## Update

**Claude Code**

```sh
claude plugin marketplace update spells
claude plugin update gandalf@spells
claude plugin update frodo@spells --scope local   # inside each project that has it, same for galadriel
```

**Codex**

```sh
codex plugin marketplace upgrade
```

Then open Codex, type `/hooks` and approve the `gandalf` hooks again if it asks. Codex skips a changed hook until you approve it.

Restart open sessions in both apps. They keep the old version until then.

## Move from the old names

Until December 30, 2026, the bundles had other names. The old ones no longer exist.

| Old | New |
|---|---|
| `spells-base` | `gandalf` |
| `spells-dev` | `frodo` |
| `spells-design` | `galadriel` |

Commands change with them: `/spells-base:recap` is now `/gandalf:recap`. Close your open sessions first.

**Several account profiles?** Do this in each one.

**Claude Code** keeps what is on, and what is off on the whole computer. Install the new names right after the update, or the first session starts **without** the shared rules and the secrets guard:

```sh
claude plugin marketplace update spells
claude plugin install gandalf@spells
claude plugin install frodo@spells                 # if spells-dev was on everywhere
claude plugin install frodo@spells --scope local   # or inside each project that had it
```

`galadriel` works like `frodo`. A bundle you turned off in only one project comes back on there. Turn it off again inside that project:

```sh
claude plugin disable frodo@spells --scope local
```

Pick your status line theme again with `/statusline-theme`. If your own files name the old commands, change those too.

**Codex** moves nothing by itself:

1. Note where `spells-dev` and `spells-design` are on.
2. Swap each bundle you have:

   ```sh
   codex plugin marketplace upgrade
   codex plugin remove spells-base@spells
   codex plugin add gandalf@spells
   ```

3. `add` turns a bundle on everywhere. Set `frodo` and `galadriel` [on or off again](#turn-on-frodo-in-one-project), and change the old names in each project's `.codex/config.toml`.
4. Open Codex, type `/hooks` and approve the three `gandalf` hooks.

## Turn off or remove

| | Claude Code | Codex |
|---|---|---|
| Turn off | `claude plugin disable frodo@spells` | `enabled = false` in `config.toml`, as above |
| Remove | `claude plugin uninstall frodo@spells --scope local` | `codex plugin remove frodo@spells` |

## Something is wrong

<p align="center"><img src="img/meme-panik.jpg" alt="Panik: Codex ignores all the rules. Kalm: you only had to approve the hooks. Panik: you updated, approve them again." width="400"></p>

| What you see | Likely cause | Do this |
|---|---|---|
| Codex ignores the rules and can open `.env` | The hooks are not approved | Type `/hooks` and approve the three `gandalf` hooks |
| Codex never picks a skill by itself | Codex hides the skill descriptions | `codex features disable omit_skill_descriptions`, then a new session |
| "The coding standards (`frodo`) are not enabled in this project" | `frodo` is off here | [Turn it on](#turn-on-frodo-in-one-project), or carry on without it |
| `frodo` is on in the project file, but Codex ignores it | Codex does not trust the folder | Open Codex in that folder and trust it |
| Claude Code refuses to update, or says the histories are unrelated | You added Spells before December 28, 2026. The repository was started again then | `claude plugin marketplace remove spells`, then [install again](../README.md#install) |
| `/spells-base:…` is unknown, or `spells-base` is not found | The bundles have new names | [Move from the old names](#move-from-the-old-names) |
| An update changed nothing | The session is old, or the version number did not change | Restart the session. If you changed the bundle, [raise its version](../CONTRIBUTING.md#release-a-change) |
| No status line | Claude Code is too old, or your settings have their own `statusLine` | Update to 2.1.358 or later, or remove your `statusLine` |
| "Spells protects .env files and credential folders" | The guard stopped a command that names a secret file | Run that command yourself, outside the agent |

To see what is installed, run `claude plugin list` or `codex plugin list`.

# Change Spells

<p align="center"><img src="docs/img/who-da-man.jpg" alt="Dumbledore with arms raised: Who da man?! Someone shouts: Gandalf! Dumbledore: Who said that?" width="280"></p>

## Where things are

```text
bundles/                  each bundle has its own README.md
├── gandalf/              rules and everyday skills
│   ├── instructions.md   the shared rules
│   ├── style.md          the default writing style, which people can replace
│   ├── skills/           one folder per skill
│   ├── hooks/            loads the rules, runs the secrets guard
│   ├── statusline/       the status line and its themes
│   └── profile-switch/   opens another account in the same tab
├── frodo/                coding skills and agents
├── galadriel/            web design skills
└── THIRD-PARTY.md        where borrowed skills come from
docs/                     the guides and their pictures
skills/in-progress/       unfinished skills, never installed
tests/
```

## Add or change a skill

1. Edit `bundles/<bundle>/skills/<name>/SKILL.md`. The `name:` must match the folder.
2. Write the `description:` with care. It is how the agent decides when to use the skill.
3. Should it start only when called? Set both:
   - `disable-model-invocation: true` in `SKILL.md`, for Claude Code
   - `allow_implicit_invocation: false` in `agents/openai.yaml`, for Codex
4. Does it need another skill? Call it by name, such as `frodo:standards`. Never link into its folder. A test checks this.
   - Do two skills need the same steps? Move them into a small skill with `user-invocable: false`, and say in its description which skills use it. Does only one need them? Keep them in that skill's `references/`.
   - A skill with `disable-model-invocation: true` can't be called by another skill. Tell the user its command instead.
5. Add or update its row in [docs/skills.md](docs/skills.md). A test checks this.
6. Copied it from someone else? Keep its license in the folder and add it to [THIRD-PARTY.md](bundles/THIRD-PARTY.md).

Not ready yet? Put it in [`skills/in-progress/`](skills/in-progress/README.md).

**Try it before you release it:**

```sh
claude --plugin-dir bundles/gandalf
```

## Test

```sh
python3 -I tests/bundles.test.py         # guard, catalogs and docs
python3 -I tests/code-review-3d.test.py  # the call maps need PHP, PHPStan and ty
python3 -I tests/code-explainer.test.py  # the page builder
python3 skills/in-progress/harness-tokens/scripts/test_harness_tokens.py  # the token counter
claude plugin validate bundles/gandalf   # and bundles/frodo, bundles/galadriel
claude plugin test bundles/gandalf       # status line
```

## Release a change

<p align="center"><img src="docs/img/meme-buttons.jpg" alt="The two buttons meme. A sweating wizard has to choose: raise the version, or wonder why nobody got it." width="300"></p>

1. Raise the version in **both** `plugin.json` files of the bundle: `.claude-plugin/` and `.codex-plugin/`. Claude Code skips an update with the same version.
2. Open a pull request and wait for [the checks](#checks-on-every-pull-request). Nobody can push to `main` directly. If you are not the maintainer, the maintainer also has to approve it.
3. After the merge, [update each computer](docs/install.md#update).

A change to the rules or the guard makes Codex ask for the hooks' approval again.

Docs outside `bundles/` need no new version.

## Checks on every pull request

| Check | Blocks when |
| --- | --- |
| `tests` | A test fails, a plugin does not load, or a changed bundle kept its version |
| `lint` | There is a likely mistake in Python, shell scripts or the GitHub workflows |
| `secret-scan` | A key or password is in a commit |
| `skillspector` | A skill has a High or Critical finding, is not rated SAFE, or was not fully scanned |
| `codeql` | Never. It only warns, in the **Security** tab |

Medium and Low SkillSpector findings are only shown, in the check's summary and in the **Security** tab.

**Is a SkillSpector finding a false alarm?** Add a rule with a reason to `.github/skillspector/`, in a file named after the skill's folder, such as `bundles-frodo-skills-tdd.yaml`. Match the rule, the file and the text, never a whole skill. It is reviewed in the same pull request.

## If the secret scan finds something

The secret is already on GitHub. **Replace it first**, then remove it from the history. The scan runs after a push, so it cannot stop a leak.

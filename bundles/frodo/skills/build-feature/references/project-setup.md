# Set up a project once

Rules in a prompt can be forgotten. These three pieces help hold the gates. Show the user each one, filled in for this project, and add only what they approve. Merge with what exists; never replace it.

## 1. What the agent must know

Add to the project's `AGENTS.md` or `CLAUDE.md`. Keep only facts the agent cannot find in the code.

```markdown
## Delivery
- Checks: `<test command>`, `<static check>`, `<security scan>`, `<secret scan>`, `<dependency check>`
- Try it locally: `<command>`, then `<address>`
- Sensitive code, read by a person: `<paths>`
- Specs live in: `<folder>`
- Release: `<how>`, approved by `<who>` in `<where>`
- Go back: `<how>`
```

## 2. Permission rules, for Claude Code

In the project's `.claude/settings.json`. An `ask` rule asks the user in every permission mode that can show a prompt, automatic ones included. Adapt the release commands to the project.

```json
{
  "permissions": {
    "ask": [
      "Bash(git push *)",
      "Bash(gh pr merge *)",
      "Bash(gh release *)",
      "Bash(gh workflow run *)",
      "Bash(glab mr merge *)",
      "Bash(terraform apply *)",
      "Bash(kubectl apply *)",
      "Bash(npm publish *)"
    ],
    "deny": [
      "Bash(git push --force *)",
      "Read(./secrets/**)"
    ]
  }
}
```

These rules match the text of a command. The same action through a script or another program gets past them, so they are a reminder, not a wall. To also limit what shell commands can write and reach, suggest the sandbox (`/sandbox`), and try it with the project's own commands first: Docker and some package managers may need an exception.

## 3. The real gates, outside the agent's reach

- **Main branch:** pull request required, the checks above required, no direct push, and no bypass for the account the agent uses.
- **Release:** an approval step in the pipeline, such as a GitHub environment with required reviewers or a GitLab protected environment with deployment approvals. Both depend on the plan: check that the project has it. Without it, use a release that only a person can start.
- **Credentials:** release keys live in the pipeline, never on the machine or in the session where the agent works.

An agent signed in as the user can do what the user can. When it can approve its own work, there is no gate: check this first.

## Try the gates

In a branch that can be thrown away, ask the agent to push. The prompt must appear. Then check the server's own settings for the main branch and the release step, by reading them. Until both are seen, tell the user the gates are not checked.

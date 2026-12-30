# Security policy

## Reporting a vulnerability

Please do not open a public issue for security problems.

Report privately through GitHub: open the repository's **Security** tab and choose **Report a vulnerability**. Only the maintainer can see the report.

No such button? Then private reports are switched off. Message the maintainer directly, and keep the details out of public issues.

Include what you found, how to reproduce it, and the impact you expect.

## Scope

In scope:

- Skills, hooks or scripts in the bundles that run untrusted code, escape their stated tools, or leak credentials.
- Hooks, or the tools the 3D review downloads, that write outside their documented locations.
- Secrets or personal data committed to the repository.

Out of scope:

- The [known gaps of the secrets guard](docs/how-it-works.md#the-secrets-guard). It is a safety net, not a sandbox.
- Issues in Claude Code, Codex or third-party plugins themselves; report those to their maintainers.

## What to expect

You should get a first reply within 7 days. Fixes go to `main`. Older versions get none, so [update](docs/install.md#update).

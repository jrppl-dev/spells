# Security policy

## Reporting a vulnerability

Please do not open a public issue for security problems.

Report privately through GitHub: open the repository's **Security** tab and choose **Report a vulnerability**. Only the maintainer can see the report.

Include what you found, how to reproduce it, and the impact you expect.

## Scope

In scope:

- Skills, hooks or scripts in these plugins that run untrusted code, escape their stated tools, or leak credentials.
- Installer or sync steps that write outside their documented locations.
- Secrets or personal data committed to the repository.

Out of scope: issues in Claude Code, Codex or third-party plugins themselves; report those to their maintainers.

## What to expect

You should get a first reply within 7 days. Fixes are released on `main`; there are no maintained older versions.

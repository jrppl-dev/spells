---
name: systematic-debugging-extras
description: >
  Extends diagnosing-bugs with additional checks. Load alongside diagnosing-bugs
  whenever that skill is invoked. Covers pre-destructive-action verification,
  Docker bind-mount orphaning after build-tool clean/rebuild, and diagnosing
  "works via curl but not in browser" caused by cached error responses.
---

# systematic-debugging-extras

Extends `diagnosing-bugs`. Load this alongside it — it does
not stand alone. The additions below slot into that skill's existing phases.

## Extension to Phase 5 (Fix + regression test): verify dependents before any destructive filesystem action

Before running `rm`, `mv`, or replacing a directory (e.g. with a symlink) as
part of a fix, confirm what currently depends on that exact path — not just
what produced its contents. A path that looks like a redundant copy or build
artifact can still be a live serving root.

Concrete checks before the destructive action:
- Is this path bind-mounted into a running container? (`docker ps` for
  containers touching the project, then check their mount tables)
- Does any process have it open? (`lsof +D <path>`)
- Does it have unusual permissions or ACLs (`ls -le`, `stat -f "%Sp %Of"`)?
  An ACL like `deny delete` is a signal that something intentionally
  protects this path — investigate why before working around it, don't just
  route around the block.

A single narrow test (e.g. one file's checksum matching in one place) is not
sufficient evidence that a directory is safe to delete — it only proves that
*one* consumer currently agrees with *one* source, not that no other consumer
depends on the path being a real, populated directory at that moment.

## Extension to Phase 3 (Hypothesise): Docker bind-mounts can be silently orphaned by clean-rebuild tooling

If a bind-mounted host directory is the *output* of a build tool that clears
its output directory before writing (`rimraf`-then-write, Vite's `emptyOutDir`,
and other build tools that clear their output directory), any long-running container
with that directory bind-mounted will lose the live mount the next time a
full clean build runs — even though nothing about the mount configuration
changed.

Why: bind mounts attach to a specific directory instance (inode/dentry), not
a path string. Deleting and recreating the directory gives it a new inode;
the container's mount, established against the old one, becomes orphaned.

Symptom: host files are fresh and correct, but the container serves
stale or empty content at that path.

Diagnosis:
- Compare the host directory's creation time against the container's start
  time: `docker inspect <container> --format '{{.State.StartedAt}}'` vs.
  `stat -f "%SB" <host-dir>` (or `stat -c %w` on Linux).
- Confirm directly: `docker exec <container> ls -la <mounted-path>` — if it's
  empty or stale despite fresh host files, this is the cause.

Fix: `docker restart <container>` (or the specific compose service) after
any build that replaces its output directory wholesale. Builds that only
add/modify files within an existing directory don't trigger this.

## Extension to Phase 3: "works via curl but fails in browser" — check for a cached error response first

If a fix is verified server-side (fresh `curl` returns success, with no
client-side cache in the way) but the user's browser still shows the
original failure for the same URL, treat client-side caching of the earlier
error response as the primary hypothesis before re-opening server-side
investigation.

This is especially likely when the response type is one that infrastructure
is configured to cache aggressively — static assets served with
`Cache-Control: public, max-age=<large>, immutable` or similar. Reverse
proxies commonly set these headers unconditionally (before checking whether
the file exists), so a transient error during an outage window can get
cached by the browser as if it were permanent content, and will keep being
replayed even after the server is fixed.

How to confirm: reproduce with cache disabled (browser DevTools "Disable
cache", a hard refresh, or an incognito/private window). If that resolves
it, the server was never the problem after the fix — stop investigating the
server.

Broader anti-pattern worth flagging when reviewing reverse-proxy configs
(for example Caddy or nginx): a `header` directive that sets long-lived/immutable caching
should be scoped to only fire on successful responses, or placed after the
existence check, so failures aren't cached as if they were the real content.

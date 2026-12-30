"""Reads from Git what a worktree adds to its main branch. Changes nothing."""
import os
import re
from dataclasses import dataclass, field
from pathlib import Path

from programs import run_program

HARMLESS = r"env\.(example|sample|template)|git(ignore|attributes|keep)|gitlab-ci\.yml|editorconfig|dockerignore|php-cs-fixer[^/]*"
# files that start with a dot often hold passwords, so only the known harmless ones are read
PRIVATE = re.compile(rf"(^|/)(\.(?!({HARMLESS})$)[^/]*|auth\.json|id_[a-z0-9]+"
                     r"|[^/]*\.(pem|key|p12|pfx|jks)|\.?(secrets?|credentials)(/.*|\.[a-z]+)?)$", re.IGNORECASE)
LARGEST_FILE = 1_000_000
STATUS = {"A": "New", "D": "Deleted", "M": "Modified", "R": "Renamed", "T": "Modified"}


class ReviewError(Exception):
    """A problem the reader can fix, with a message written for them."""


class BaseNotFound(ReviewError):
    pass


@dataclass
class FileChange:
    path: str
    status: str
    old_path: str = ""
    added: set = field(default_factory=set)       # line numbers in the new file
    removed: dict = field(default_factory=dict)   # line number they stood before -> removed lines


def git(root, *arguments, check=True):
    run = run_program(["git", "--no-pager", "--no-optional-locks", "-C", str(root), *arguments])
    if check and run.returncode:
        raise ReviewError(f"git {arguments[0]} failed: {run.stderr.decode(errors='replace').strip()}")
    return run.stdout.decode(errors="replace")


def is_private(path):
    return bool(PRIVATE.search(path))


def leads_to_private(root, path):
    file = Path(os.path.realpath(root / path))
    return is_private(path) or is_private(str(file.relative_to(root)) if file.is_relative_to(root) else file.name)


def read_text(root, path):
    """The file's text, or None when it is private, binary, very large, or leads out of the project."""
    file = root / path
    if leads_to_private(root, path) or not file.is_file() or not file.resolve().is_relative_to(root) or file.stat().st_size > LARGEST_FILE:
        return None
    raw = file.read_bytes()
    return None if b"\0" in raw else raw.decode(errors="replace")


def find_base(root, wanted=""):
    """The commit where the work left the main branch."""
    if wanted:
        names = [wanted]
    else:
        remote_head = git(root, "symbolic-ref", "-q", "--short", "refs/remotes/origin/HEAD", check=False).strip()
        names = [name for name in (remote_head, "origin/main", "origin/master", "main", "master") if name]
    for name in names:
        if git(root, "rev-parse", "-q", "--verify", "--end-of-options", name + "^{commit}", check=False).strip():
            base = git(root, "merge-base", "HEAD", name, check=False).strip()
            if base:
                return base, name
    raise BaseNotFound(f"Cannot find where this work started ({', '.join(names)}). Name the branch or commit with --base.")


def list_changes(root, base):
    changes = []
    fields = iter(git(root, "diff", "--no-ext-diff", "--no-textconv", "-M", "--name-status", "-z", base).split("\0"))
    for code in fields:
        if not code:
            continue
        old = next(fields) if code[0] in "RC" else ""
        change = FileChange(next(fields), STATUS.get(code[0], "Modified"), old)
        if not is_private(change.path):
            read_hunks(root, base, change)
        changes.append(change)
    for path in git(root, "ls-files", "--others", "--exclude-standard", "-z", "--full-name").split("\0"):
        if path and not path.endswith("/"):
            text = read_text(root, path)
            changes.append(FileChange(path, "New", added=set(range(1, len((text or "").splitlines()) + 1))))
    return sorted(changes, key=lambda change: change.path)


def read_hunks(root, base, change):
    paths = [":(top,literal)" + path for path in (change.old_path, change.path) if path]
    patch = git(root, "diff", "--no-ext-diff", "--no-textconv", "--no-color", "-M", "-U0", base, "--", *paths)
    position = None
    for line in patch.split("\n"):
        hunk = re.match(r"@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@", line)
        if hunk:
            first, count = int(hunk[1]), int(hunk[2] or 1)
            position = first if count else first + 1
            change.added.update(range(first, first + count))
        elif position is not None and line.startswith("-"):
            change.removed.setdefault(position, []).append(line[1:].rstrip("\r"))


def find_mentions(root, pattern, files):
    """Files, new ones included, with text that matches the pattern."""
    found = git(root, "grep", "-l", "-z", "-I", "-E", "--untracked", "-e", pattern, "--", files, check=False)
    return [path for path in found.split("\0") if path and not is_private(path)]


def list_files(root, patterns):
    """The project's files, new ones included, whose path matches one of the patterns."""
    found = git(root, "ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", *patterns)
    return [path for path in found.split("\0") if path]


def find_root(folder):
    return os.path.realpath(git(folder, "rev-parse", "--show-toplevel").strip())

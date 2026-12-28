#!/usr/bin/env python3
"""List spellbook accounts and tell whether a target selection needs a login.

list                              JSON per tool: this session's {account, harness} (or null) and every marked account
                                  with its harnesses and the ones already launched
status <tool> <account> <harness>  one word: new (no such account), login (the launch starts with a login), ready

.spellbook-launched (written by launcher.py after a clean exit) has no shared constant in the engine; it is mirrored here.

<home> is $AI_HOME or ~/.spellbook. The account layout and marker belong to <home>/engine/spellbook_lib/runtime.py.
Never creates folders and never reads credentials: only folder names and the .spellbook-launched marker are checked.
"""
import json
import os
from pathlib import Path
import sys

HOME = Path(os.environ.get('AI_HOME') or Path.home() / '.spellbook')
TOOLS = {'claude': 'CLAUDE_CONFIG_DIR', 'codex': 'CODEX_HOME'}
LAUNCHED = '.spellbook-launched'
sys.path.insert(0, str(HOME / 'engine'))
try:
    from spellbook_lib.profile import NAME
    from spellbook_lib.runtime import is_account, runtime_path
except ImportError as error:
    sys.exit(f'cannot load spellbook from {HOME / "engine"}: {error}')


def accounts(tool):
    folder = HOME / 'runtime' / tool
    found = {}
    for account in sorted(folder.iterdir() if folder.is_dir() else []):
        if is_account(account):
            harnesses = sorted(path.name for path in account.iterdir() if path.is_dir() and not path.is_symlink())
            found[account.name] = {'harnesses': harnesses,
                                   'launched': [name for name in harnesses if (account / name / LAUNCHED).exists()]}
    return found


def current(tool):
    configured = os.environ.get(TOOLS[tool])
    if not configured:
        return None
    path = Path(configured)
    account, harness = path.parent.name, path.name
    try:
        if runtime_path(HOME, tool, account, harness) != path or not is_account(path.parent):
            return None
    except (ValueError, OSError):
        return None
    return {'account': account, 'harness': harness}


def status(tool, account, harness):
    known = accounts(tool).get(account)
    if known is None:
        return 'new'
    # Codex shares one login file per account (checked for presence only, never opened). Claude keeps its login per
    # harness runtime outside any file this script may inspect, so a clean earlier launch stands in for it.
    logged_in = (HOME / 'runtime' / tool / account / 'auth.json').is_file() if tool == 'codex' else harness in known['launched']
    return 'ready' if logged_in else 'login'


if __name__ == '__main__':
    args = sys.argv[1:]
    if args == ['list']:
        print(json.dumps({tool: {'current': current(tool), 'accounts': accounts(tool)} for tool in TOOLS}, indent=2))
    elif len(args) == 4 and args[0] == 'status' and args[1] in TOOLS and all(NAME.fullmatch(name) for name in args[2:]):
        print(status(*args[1:]))
    else:
        sys.exit(__doc__)

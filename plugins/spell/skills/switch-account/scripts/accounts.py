#!/usr/bin/env python3
"""List and register Claude Code / Codex account homes (~/.claude-<slug>, ~/.codex-<slug>).

list                      JSON: per tool, the default home, registered accounts and unregistered candidate folders
homes <tool>             one existing home folder per line: the default, then registered accounts
register <tool> <slug>    add an existing account folder to the sync registry (state/profiles.json)

Never creates an account folder or touches credentials. The registry is read by scripts/sync-profiles.py.
"""
import json
import os
from pathlib import Path
import re
import sys

SLUG = re.compile(r'[a-z0-9][a-z0-9_-]*')
TOOLS = {'claude': 'CLAUDE_CONFIG_DIR', 'codex': 'CODEX_HOME'}
AI_HOME = Path(os.environ.get('AI_HOME') or Path(__file__).resolve().parents[7])
HOME = Path(os.environ.get('AI_PROFILES') or AI_HOME.parent / 'profiles')   # account homes: <checkout parent>/profiles
REGISTRY = AI_HOME / 'state/profiles.json'


def load_registry():
    return json.loads(REGISTRY.read_text()) if REGISTRY.exists() else {}


def folder(tool, slug):
    return HOME / f'.{tool}' if slug == 'default' else HOME / f'.{tool}-{slug}'


def candidates(tool):
    return sorted(p.name[len(tool) + 2:] for p in HOME.glob(f'.{tool}-*') if p.is_dir() and SLUG.fullmatch(p.name[len(tool) + 2:]))


def current(tool):
    active = Path(os.environ.get(TOOLS[tool], HOME / f'.{tool}')).expanduser()
    return 'default' if active == HOME / f'.{tool}' else active.name[len(tool) + 2:] or str(active)


def list_accounts():
    registry = load_registry()
    out = {}
    for tool in TOOLS:
        registered = registry.get(tool, [])
        out[tool] = {
            'current': current(tool),
            'default': {'folder': str(folder(tool, 'default')), 'exists': folder(tool, 'default').is_dir()},
            'registered': [{'slug': s, 'folder': str(folder(tool, s)), 'exists': folder(tool, s).is_dir()} for s in registered],
            'unregistered': [s for s in candidates(tool) if s not in registered],
        }
    print(json.dumps(out, indent=2))


def homes(tool):
    if tool not in TOOLS:
        sys.exit(f'invalid tool: {tool}')
    for slug in ['default'] + load_registry().get(tool, []):
        if folder(tool, slug).is_dir():
            print(folder(tool, slug))


def register(tool, slug):
    if tool not in TOOLS or slug == 'default' or not SLUG.fullmatch(slug):
        sys.exit(f'invalid tool or slug: {tool} {slug}')
    if not folder(tool, slug).is_dir():
        sys.exit(f'{folder(tool, slug)} does not exist; not creating it')
    registry = load_registry()
    slugs = registry.setdefault(tool, [])
    if slug not in slugs:
        slugs.append(slug)
        REGISTRY.parent.mkdir(parents=True, exist_ok=True)
        REGISTRY.write_text(json.dumps(registry, indent=2, sort_keys=True) + '\n')
    print(f'{tool} {slug}: registered')


if __name__ == '__main__':
    args = sys.argv[1:]
    if args == ['list']:
        list_accounts()
    elif len(args) == 2 and args[0] == 'homes':
        homes(args[1])
    elif len(args) == 3 and args[0] == 'register':
        register(args[1], args[2])
    else:
        sys.exit(__doc__)

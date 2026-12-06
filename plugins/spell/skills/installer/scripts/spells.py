#!/usr/bin/env python3
"""List the spells and switch them on or off for Claude Code and Codex.

  spells.py list [--json]
  spells.py set [--enable NAME ...] [--disable NAME ...]

`list` reads `bin/skills-sync --list-json`. `set` writes state/spells.json in the spells repo,
then runs `bin/skills-sync` so both tools' copies hold only the enabled spells. Two `set` runs
at once: the last writer wins; the write itself is atomic, so the file is never half written.
"""
import argparse
import json
import os
import pathlib
import subprocess
import sys
import tempfile

SYNC = pathlib.Path("bin") / "skills-sync"


def spells_root() -> pathlib.Path:
    """The spells checkout: above this script (source and generated builds), else the conventional homes."""
    here = pathlib.Path(__file__).resolve()
    for parent in here.parents:
        if (parent / SYNC).is_file():
            return parent
    candidates = [os.environ.get("SKILLS_ROOT")]
    if os.environ.get("AI_HOME"):
        candidates.append(os.path.join(os.environ["AI_HOME"], "skills", "spells"))
    candidates.append(os.path.join(os.path.expanduser("~"), ".spellbook", "skills", "spells"))
    for candidate in filter(None, candidates):
        if (pathlib.Path(candidate) / SYNC).is_file():
            return pathlib.Path(candidate)
    sys.exit("spells repo not found: set SKILLS_ROOT to the folder holding bin/skills-sync")


def read_spells(root: pathlib.Path) -> list:
    ran = subprocess.run([str(root / SYNC), "--list-json"], capture_output=True, text=True)
    if ran.returncode != 0:
        sys.exit(ran.stderr.strip() or "skills-sync --list-json failed")
    return json.loads(ran.stdout)


def print_table(spells: list) -> None:
    width = max(len(s["name"]) for s in spells)
    for s in spells:
        state = "on " if s["enabled"] else "off"
        notes = ["locked" if s["locked"] else "", "model-invoked" if s["model_invoked"] else "user-invoked"]
        print(f"{s['name']:<{width}}  {state}  {', '.join(n for n in notes if n)}")


def write_state(path: pathlib.Path, disabled: list) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=".spells.", suffix=".json")
    with os.fdopen(fd, "w") as f:
        json.dump({"disabled": disabled}, f, indent=1)
        f.write("\n")
    os.replace(tmp, path)


def switch(root: pathlib.Path, enable: list, disable: list) -> int:
    spells = {s["name"]: s for s in read_spells(root)}
    errors = [f"unknown spell: {n}" for n in enable + disable if n not in spells]
    errors += [f"{n} is locked on" for n in disable if n in spells and spells[n]["locked"]]
    errors += [f"{n} is both enabled and disabled" for n in set(enable) & set(disable)]
    if errors:
        print("\n".join(errors) + "\nnothing changed", file=sys.stderr)
        return 1
    current = {n for n, s in spells.items() if not s["enabled"]}
    wanted = sorted((current - set(enable)) | set(disable))
    if set(wanted) == current:
        print("no change")
        return 0
    write_state(root / "state" / "spells.json", wanted)
    print("on:  " + (", ".join(sorted(enable)) or "-"))
    print("off: " + (", ".join(sorted(disable)) or "-"))
    code = subprocess.run([str(root / SYNC)]).returncode
    if code != 0:
        print(f"the choice is saved in {root / 'state' / 'spells.json'}, but skills-sync failed: "
              "fix the error above and run bin/skills-sync again", file=sys.stderr)
    return code


def main() -> int:
    parser = argparse.ArgumentParser(description="Switch spells on or off for Claude Code and Codex.")
    commands = parser.add_subparsers(dest="command", required=True)
    listing = commands.add_parser("list", help="show every spell and whether it is on")
    listing.add_argument("--json", action="store_true")
    setting = commands.add_parser("set", help="switch spells on or off, then rebuild")
    setting.add_argument("--enable", nargs="+", default=[], metavar="NAME")
    setting.add_argument("--disable", nargs="+", default=[], metavar="NAME")
    args = parser.parse_args()

    root = spells_root()
    if args.command == "list":
        spells = read_spells(root)
        if args.json:
            print(json.dumps(spells, indent=1))
        else:
            print_table(spells)
        return 0
    return switch(root, args.enable, args.disable)


if __name__ == "__main__":
    sys.exit(main())

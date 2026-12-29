"""Shows PHP code changes, or one file, as a 3D call tree in the browser. No project code is changed or run."""
import argparse
import hashlib
import json
import re
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))

from call_map import CallMap
from changes import (
    FileChange,
    ReviewError,
    find_base,
    find_root,
    git,
    is_private,
    list_changes,
)
from ideas import go_to, hide_idea, mark_agent, read_board, read_looking, show_idea, write_whole
from notes import answer_note, list_open_notes
from page_data import build_page_data
from php_code import Php
from programs import run_program
from server import open_page, serve

PHPSTAN_VERSION = "2.4.1"
PHPSTAN_SHA256 = "cffaef13a39181cf196706da6540a9a987430306716044860cb04677d5406690"
PHPSTAN_URL = f"https://github.com/phpstan/phpstan/releases/download/{PHPSTAN_VERSION}/phpstan.phar"
OWN_FOLDER = ".code-maps"


def locate_phpstan(root):
    return root / OWN_FOLDER / "phpstan" / f"phpstan-{PHPSTAN_VERSION}.phar"


def is_genuine_phpstan(file):
    return file.is_file() and hashlib.sha256(file.read_bytes()).hexdigest() == PHPSTAN_SHA256


def install_phpstan(options):
    root = Path(find_root(options.project))
    create_own_folder(root)
    phpstan = locate_phpstan(root)
    phpstan.parent.mkdir(exist_ok=True)
    partial = phpstan.with_suffix(".partial")
    run = run_program(["curl", "-fsSL", "--proto", "=https", "-o", str(partial), PHPSTAN_URL], text=True)
    if run.returncode:
        raise ReviewError(f"Could not download PHPStan: {run.stderr.strip()}")
    if not is_genuine_phpstan(partial):
        partial.unlink()
        raise ReviewError("The downloaded PHPStan is not the expected file, so it was deleted.")
    partial.replace(phpstan)
    print(f"PHPStan {PHPSTAN_VERSION} is in {phpstan}")


def build(options):
    root = Path(find_root(options.project))
    opened = [find_file(root, name) for name in options.file]
    try:
        base, name = find_base(root, options.base)
        changes = list_changes(root, base)
        compared = f"{git(root, 'branch', '--show-current').strip() or 'this worktree'} against {name} ({base[:9]})"
    except ReviewError:
        if not opened or options.base:
            raise
        changes, compared = [], ""
    hidden = [change.path for change in changes if is_private(change.path)]
    changes = [change for change in changes if not is_private(change.path)]
    if opened:
        changes = [change for change in changes if change.path in opened]
    if not changes and not opened:
        raise ReviewError(f"No changes in {compared}. Name a file with --file to look at that.")

    own_folder = create_own_folder(root)
    paths = opened or [change.path for change in changes]
    call_map = CallMap(root, choose_languages(root, paths, options))
    code = [path for path in paths if call_map.language_of(path).can_read]
    if code:
        call_map.explore(code, lambda found: list_changed_symbols(found, changes) or found.list_symbols(code))

    data = build_page_data(root.name, call_map, changes, opened, compared)
    out = Path(options.out).expanduser() if options.out else own_folder / name_page(root, opened)
    out.mkdir(parents=True, exist_ok=True, mode=0o700)
    data |= {"root": str(root), "out": str(out.resolve())}
    write_whole(out / "data.json", json.dumps(data, ensure_ascii=False))
    print(f"Folder: {out}\nFiles: {len(data['files'])}\nMethods and classes on the page: {len(data['nodes'])}\nCode files read: {len(call_map.read)}")
    if compared and not opened:
        print(f"Compared: {compared}")
    for warning in (warning for language in call_map.languages.values() for warning in language.list_warnings()):
        print(f"Warning: {warning}")
    if call_map.count_unread():
        print(f"Warning: {call_map.count_unread()} files were not read, to keep it quick. Some calls may be missing.")
    if hidden:
        print(f"Private files left out: {', '.join(hidden)}")


def choose_languages(root, paths, options):
    """Only the languages of the files to show, so nothing else has to be installed."""
    languages = []
    if any(path.endswith(".php") for path in paths):
        phpstan = locate_phpstan(root)
        if not is_genuine_phpstan(phpstan):
            raise ReviewError("PHPStan is not installed. Ask the user, then run: review.py install-phpstan")
        languages.append(Php(root, options.php, phpstan, phpstan.parent / "work"))
    return languages


def list_changed_symbols(call_map, changes: list[FileChange]):
    owners = (call_map.find_owner(change.path, line) for change in changes for line in sorted(change.added | set(change.removed)))
    return list(dict.fromkeys(owner for owner in owners if owner))


def find_file(root, name):
    file = (Path(name) if Path(name).is_absolute() else root / name).resolve()
    if not file.is_relative_to(root) or not file.is_file():
        raise ReviewError(f"No such file in the project: {name}")
    path = str(file.relative_to(root))
    if is_private(path):
        raise ReviewError(f"Private file, not shown: {path}")
    return path


def name_page(root, opened):
    subject = "-".join(Path(path).stem for path in opened[:3]) if opened else "changes-" + (git(root, "branch", "--show-current").strip() or "detached")
    return "3d-" + re.sub(r"[^\w.-]+", "-", subject)


def create_own_folder(root):
    if git(root, "ls-files", "--", f":(top,icase){OWN_FOLDER}"):
        raise ReviewError(f"{OWN_FOLDER} is in Git, so its notes and programs may come from someone else. Remove it from Git first.")
    folder = root / OWN_FOLDER
    folder.mkdir(exist_ok=True, mode=0o700)
    (folder / ".gitignore").write_text("*\n")
    return folder


def open_for_agent(options):
    folder = find_page(options)
    mark_agent(folder)
    open_page(folder, not options.no_browser)


def show_notes(options):
    folder = find_page(options)
    mark_agent(folder)
    print(json.dumps(list_open_notes(folder), indent=1, ensure_ascii=False))


def save_answer(options):
    folder = find_page(options)
    mark_agent(folder)
    answer_note(folder, options.id, options.text)
    print("Saved. It shows on the page.")


def look(options):
    folder = find_page(options)
    mark_agent(folder)
    ideas = [{"id": idea["id"], "title": idea["title"], "done": idea.get("done", False)} for idea in read_board(folder)["ideas"]]
    print(json.dumps({**read_looking(folder), "ideas": ideas, "open_notes": len(list_open_notes(folder))}, indent=1, ensure_ascii=False))


def show(options):
    folder = find_page(options)
    try:
        given = json.load(sys.stdin)
    except ValueError as error:
        raise ReviewError(f"The idea is not valid JSON: {error}") from None
    idea_id = show_idea(folder, Path(find_root(options.project)), given)
    mark_agent(folder)
    print(f"Idea {idea_id} is on the page.")


def go(options):
    folder = find_page(options)
    go_to(folder, Path(find_root(options.project)), options.place)
    mark_agent(folder)
    print("The page moves there if it holds that code.")


def hide(options):
    hide_idea(find_page(options), options.id)
    print("Removed from the page.")


def find_page(options):
    folder = Path(options.folder).expanduser()
    if not (folder / "data.json").is_file():
        raise ReviewError(f"No page in {folder}. Run build first.")
    return folder


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(required=True)
    command = commands.add_parser("build", help="read the code and prepare the page")
    command.add_argument("--project", default=".")
    command.add_argument("--file", action="append", default=[], help="show this file instead of the changes; repeat for more")
    command.add_argument("--base", default="", help="branch or commit to compare with")
    command.add_argument("--php", default="php")
    command.add_argument("--out", default="")
    command.set_defaults(run=build)
    command = commands.add_parser("install-phpstan", help="download PHPStan into the project's .code-maps folder")
    command.add_argument("--project", default=".")
    command.set_defaults(run=install_phpstan)
    for name, run, explain in (("open", open_for_agent, "show the page"), ("serve", lambda o: serve(Path(o.folder)), "keep the page running; open starts this by itself"),
                               ("notes", show_notes, "print the open notes"), ("look", look, "print what the reader has on the screen"),
                               ("show", show, "show an idea, given as JSON on standard input"), ("go", go, "move the page to FILE:LINE"),
                               ("hide", hide, "remove an idea")):
        command = commands.add_parser(name, help=explain)
        command.add_argument("folder")
        if name == "open":
            command.add_argument("--no-browser", action="store_true")
        if name in ("show", "go"):
            command.add_argument("--project", default=".")
        if name == "go":
            command.add_argument("place", metavar="FILE:LINE")
        if name == "hide":
            command.add_argument("id", type=int)
        command.set_defaults(run=run)
    command = commands.add_parser("answer", help="mark a note as done, with a short answer")
    command.add_argument("folder")
    command.add_argument("id")
    command.add_argument("text")
    command.set_defaults(run=save_answer)
    options = parser.parse_args()
    try:
        options.run(options)
    except ReviewError as error:
        sys.exit(str(error))


if __name__ == "__main__":
    main()

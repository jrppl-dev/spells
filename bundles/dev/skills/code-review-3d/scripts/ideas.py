"""What the agent shows on the page while it talks with the reader: new code beside the current code, plans and diagrams."""
import contextlib
import fcntl
import json
import os
import re
import threading
import time
from difflib import SequenceMatcher
from itertools import zip_longest

from changes import ReviewError, is_private, read_text

STATES = ("same", "new", "changed", "removed")
LOOKING = {"screen": str, "view": str, "method": str, "file": str, "first": int, "last": int, "idea": int, "arrived": float, "arrival": str}
TAB = 4
LONGEST = 200_000
OPEN_SECONDS = 10
ANSWER_SECONDS = 3
DESKTOP_SESSION = re.compile(r"local_[A-Za-z0-9-]{1,64}")


def write_whole(file, text):
    """A reader of the file sees the old text or the new one, never half of it."""
    partial = file.with_suffix(f".{threading.get_ident()}.partial")
    partial.write_text(text)
    os.replace(partial, file)


def read_board(folder):
    file = folder / "ideas.json"
    return json.loads(file.read_text()) if file.is_file() else {"ideas": [], "last": 0, "place": None}


@contextlib.contextmanager
def change_board(folder):
    """Several agents may write at the same time, so each waits for the other."""
    with open(folder / "ideas.lock", "w") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        board = read_board(folder)
        yield board
        write_whole(folder / "ideas.json", json.dumps(board, ensure_ascii=False))


def show_idea(folder, root, given):
    """Adds an idea, or changes the one with the same id. Returns its id."""
    if not isinstance(given, dict):
        raise ReviewError("An idea is a JSON object.")
    if len(json.dumps(given)) > LONGEST:
        raise ReviewError("The idea is too big to read. Show less code.")
    cleaned = clean_idea(root, given)
    with change_board(folder) as board:
        idea = find_idea(board, given["id"]) if "id" in given else {"id": board["last"] + 1}
        idea |= {**cleaned, "stamp": time.time()}
        if not idea.get("title"):
            raise ReviewError('An idea needs a "title".')
        if "id" not in given:
            board["ideas"].append(idea)
            board["last"] = idea["id"]
        return idea["id"]


def hide_idea(folder, idea_id):
    with change_board(folder) as board:
        board["ideas"].remove(find_idea(board, idea_id))


def go_to(folder, root, place):
    """Points the page at one line or a range. Returns the stamp that the page answers with."""
    file, first, last = split_range(root, place)
    with change_board(folder) as board:
        board["place"] = {"file": file, "line": first, "last": last, "stamp": time.time()}
        return board["place"]["stamp"]


def wait_for_arrival(folder, stamp):
    """What the page did: "shown", "waiting" while the reader writes a note, "missing", or nothing when it did not answer."""
    until = time.monotonic() + ANSWER_SECONDS
    while time.monotonic() < until:
        looking = read_looking(folder)
        if looking.get("arrived") == stamp:
            return looking["arrival"]
        time.sleep(0.1)
    return None


def clear_place(folder):
    with change_board(folder) as board:
        board["place"] = None


def find_idea(board, idea_id):
    for idea in board["ideas"]:
        if idea["id"] == idea_id:
            return idea
    raise ReviewError(f"No idea with the id {idea_id}")


def clean_idea(root, given):
    unknown = set(given) - {"id", "title", "text", "steps", "changes", "diagram", "done"}
    if unknown:
        raise ReviewError(f"Unknown part of an idea: {', '.join(sorted(unknown))}")
    idea = {name: read_string(given, name) for name in ("title", "text") if name in given}
    if "done" in given:
        idea["done"] = given["done"] is True
    if "steps" in given:
        idea["steps"] = [str(step) for step in read_list(given, "steps")]
    if "changes" in given:
        idea["changes"] = [compare_code(root, change) for change in read_list(given, "changes")]
    if "diagram" in given:
        idea["diagram"] = clean_diagram(root, given["diagram"])
    return idea


def compare_code(root, change):
    """Pairs the current lines with the new ones, so the page can show them side by side."""
    path, code = check_path(root, read_string(change, "file")), read_string(change, "code")
    current = read_text(root, path) if (root / path).is_file() else ""
    if current is None:
        raise ReviewError(f"Not a text file: {path}")
    lines, first, last = current.splitlines(), 1, 0
    if lines:
        first, last = change.get("from"), change.get("to")
        if type(first) is not int or type(last) is not int or not 1 <= first <= last <= len(lines):
            raise ReviewError(f'"from" and "to" must be lines of {path}, which has {len(lines)}.')
    old, new = ([line.expandtabs(TAB).rstrip() for line in part] for part in (lines[first - 1:last], code.splitlines()))
    rows = []
    for kind, a, b, c, d in SequenceMatcher(None, old, new, autojunk=False).get_opcodes():
        for number, (now, then) in enumerate(zip_longest(old[a:b], new[c:d])):
            rows.append({"no": first + a + number if now is not None else 0, "now": now, "new": then, "same": kind == "equal"})
    return {"file": path, "from": first, "name": read_string(change, "name", path.rsplit("/", 1)[-1]), "rows": rows}


def clean_diagram(root, given):
    boxes = []
    for box in read_list(given, "boxes"):
        state = read_string(box, "state", "same")
        if state not in STATES:
            raise ReviewError(f'A box is one of {", ".join(STATES)}, not "{state}".')
        file, line = split_place(root, box["at"]) if box.get("at") else ("", 0)
        boxes.append({"id": read_string(box, "id"), "name": read_string(box, "name", read_string(box, "id")), "text": read_string(box, "text", ""),
                      "state": state, "file": file, "line": line})
    names = {box["id"] for box in boxes}
    arrows = [{"from": read_string(arrow, "from"), "to": read_string(arrow, "to"), "text": read_string(arrow, "text", "")} for arrow in (read_list(given, "arrows") if "arrows" in given else [])]
    lost = {end for arrow in arrows for end in (arrow["from"], arrow["to"])} - names
    if lost or len(names) != len(boxes):
        raise ReviewError(f"No box with the id {', '.join(sorted(lost))}" if lost else "Two boxes have the same id.")
    return {"boxes": boxes, "arrows": arrows}


def read_string(given, name, default=None):
    value = given.get(name, default) if isinstance(given, dict) else None
    if not isinstance(value, str):
        raise ReviewError(f'"{name}" must be a text.')
    return value


def read_list(given, name):
    value = given.get(name) if isinstance(given, dict) else None
    if not isinstance(value, list):
        raise ReviewError(f'"{name}" must be a list.')
    return value


def split_place(root, place):
    found = re.fullmatch(r"(.+?)(?::(\d+))?", str(place))
    return check_path(root, found[1]), int(found[2] or 1)


def split_range(root, place):
    found = re.fullmatch(r"(.+):(\d+)-(\d+)", str(place))
    if not found:
        file, line = split_place(root, place)
        return file, line, line
    first, last = int(found[2]), int(found[3])
    if not 1 <= first <= last:
        raise ReviewError(f"Not a range of lines: {first}-{last}")
    return check_path(root, found[1]), first, last


def check_path(root, name):
    file = (root / name).resolve()
    if not file.is_relative_to(root):
        raise ReviewError(f"Outside the project: {name}")
    path = str(file.relative_to(root))
    if is_private(path):
        raise ReviewError(f"Private file, not shown: {path}")
    return path


# ---------- where the reader is, and whether the agent is there ----------


def save_looking(folder, looking):
    clean = {name: looking[name] for name, kind in LOOKING.items() if type(looking.get(name)) is kind} if isinstance(looking, dict) else None
    if clean is None or len(json.dumps(clean)) > 4000:
        raise ValueError("not a place")
    write_whole(folder / "looking.json", json.dumps(clean, ensure_ascii=False))


def keep_open(folder):
    """The page asks for news every second, so this file's time tells whether it is still open."""
    if (folder / "looking.json").is_file():
        os.utime(folder / "looking.json")


def read_looking(folder):
    file = folder / "looking.json"
    if not file.is_file():
        return {"page_open": False}
    return {"page_open": time.time() - file.stat().st_mtime < OPEN_SECONDS, **json.loads(file.read_text())}


def mark_agent(folder):
    session = os.environ.get("CLAUDE_CODE_HOST_SESSION_ID", "")
    write_whole(folder / "agent.session", session if DESKTOP_SESSION.fullmatch(session) else "")


def read_desktop_session(folder):
    file = folder / "agent.session"
    return file.read_text() if file.is_file() else ""


def count_quiet_seconds(folder):
    file = folder / "agent.session"
    return round(time.time() - file.stat().st_mtime) if file.is_file() else None

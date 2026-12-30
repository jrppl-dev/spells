"""The reader's notes: one JSON file beside the page, never inside the project."""
import contextlib
import fcntl
import json
import os
import re

from changes import ReviewError

FIELDS = {"file": str, "line": int, "method": str, "original": str, "note": str, "code": str}
LONGEST = 20_000


@contextlib.contextmanager
def change_notes(folder):
    """The page and Claude may write at the same time, so each waits for the other."""
    with open(folder / "notes.lock", "w") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        notes = read_notes(folder)
        yield notes
        partial = folder / "notes.partial"
        partial.write_text(json.dumps(notes, indent=1, ensure_ascii=False))
        os.replace(partial, folder / "notes.json")


def read_notes(folder):
    file = folder / "notes.json"
    return json.loads(file.read_text()) if file.is_file() else {}


def save_note(folder, note_id, note):
    if not re.fullmatch(r"[a-z0-9]{8,32}", note_id) or not isinstance(note, dict):
        raise ValueError("not a note")
    clean = {name: note[name] for name, kind in FIELDS.items() if type(note.get(name)) is kind}
    if len(clean) != len(FIELDS) or len(json.dumps(clean)) > LONGEST:
        raise ValueError("not a note")
    with change_notes(folder) as notes:
        notes[note_id] = {**clean, "status": "open", "answer": ""}


def delete_note(folder, note_id):
    with change_notes(folder) as notes:
        notes.pop(note_id, None)


def answer_note(folder, note_id, text):
    with change_notes(folder) as notes:
        if note_id not in notes:
            raise ReviewError(f"No note with the id {note_id}")
        notes[note_id].update(status="done", answer=text)


def list_open_notes(folder):
    return [{"id": note_id, **note} for note_id, note in read_notes(folder).items() if note["status"] == "open"]

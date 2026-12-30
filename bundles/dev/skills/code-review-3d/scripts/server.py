"""Serves the page to this computer only, and saves the reader's notes. Stops by itself when the page is closed."""
import hashlib
import json
import os
import secrets
import sys
import time
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from changes import ReviewError
from ideas import count_quiet_seconds, keep_open, read_board, read_desktop_session, save_looking
from notes import delete_note, read_notes, save_note
from programs import DEVNULL, start_program

ASSETS = Path(__file__).resolve().parent.parent / "assets"
PAGE_FILES = {"": ("page.html", "text/html"), "page.css": ("page.css", "text/css"), "page.js": ("page.js", "text/javascript"),
              "ideas.js": ("ideas.js", "text/javascript"), "visits.js": ("visits.js", "text/javascript"),
              "highlight.js": ("highlight.js", "text/javascript"), "search.js": ("search.js", "text/javascript")}
IDLE_SECONDS = 1800
# a page started before an update of the skill must not be used after it
VERSION = hashlib.sha256(b"".join(file.read_bytes() for file in sorted(Path(__file__).parent.glob("*.py")))).hexdigest()[:16]
POLICY = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        name = self.check_request()
        if name is None:
            return
        if name in PAGE_FILES:
            file, kind = PAGE_FILES[name]
            self.reply(200, (ASSETS / file).read_bytes(), kind)
        elif name == "data":
            self.reply(200, (self.server.folder / "data.json").read_bytes())
        elif name == "notes":
            built = (self.server.folder / "data.json").stat().st_mtime
            keep_open(self.server.folder)
            news = {"built": built, "notes": read_notes(self.server.folder), **read_board(self.server.folder), "quiet": count_quiet_seconds(self.server.folder),
                    "session": read_desktop_session(self.server.folder)}
            self.reply(200, json.dumps(news).encode())
        else:
            self.reply(404, b"{}")

    def do_PUT(self):
        name = self.check_request()
        if name is None:
            return
        length = int(self.headers.get("Content-Length") or 0)
        if not name.startswith("notes/") and name != "looking" or not 0 < length <= 100_000:
            return self.reply(400, b"{}")
        try:
            sent = json.loads(self.rfile.read(length))
            if name == "looking":
                save_looking(self.server.folder, sent)
            else:
                save_note(self.server.folder, name[6:], sent)
        except ValueError:
            return self.reply(400, b"{}")
        self.reply(200, b"{}")

    def do_DELETE(self):
        name = self.check_request()
        if name is None:
            return
        delete_note(self.server.folder, name.removeprefix("notes/"))
        self.reply(200, b"{}")

    def check_request(self):
        """Only the address with the secret works, so other pages and other users of this computer get nothing."""
        self.server.last_request = time.monotonic()
        prefix = f"/{self.server.secret}/"
        path = self.path.partition("?")[0]
        host_is_ours = self.headers.get("Host") == f"127.0.0.1:{self.server.server_port}"
        if not host_is_ours or not secrets.compare_digest(path[:len(prefix)].encode(), prefix.encode()):
            self.reply(404, b"{}")
            return None
        return path[len(prefix):]

    def reply(self, status, body, kind="application/json"):
        self.send_response(status)
        for name, value in {"Content-Type": f"{kind}; charset=utf-8", "Content-Length": str(len(body)), "Cache-Control": "no-store",
                            "Content-Security-Policy": POLICY, "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff"}.items():
            self.send_header(name, value)
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *_):
        pass


def serve(folder):
    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    server.daemon_threads = True
    server.folder, server.secret, server.last_request = folder, secrets.token_urlsafe(24), time.monotonic()
    server.timeout = 30
    address = folder / "server.json"
    with open(os.open(address, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w") as file:
        own = {"url": f"http://127.0.0.1:{server.server_port}/{server.secret}/", "version": VERSION}
        json.dump(own, file)
    try:
        while time.monotonic() - server.last_request < IDLE_SECONDS:
            server.handle_request()
    finally:
        if address.is_file() and json.loads(address.read_text()) == own:
            address.unlink()


def open_page(folder, show):
    folder = folder.expanduser().resolve()
    if not (folder / "data.json").is_file():
        raise ReviewError(f"Nothing to show in {folder}. Run build first.")
    url = find_running(folder) or start(folder)
    print(url)
    if show:
        webbrowser.open(url)


def find_running(folder):
    try:
        known = json.loads((folder / "server.json").read_text())
        url = known["url"]
        if known.get("version") != VERSION:
            return None
        with open_local(url + "notes") as answer:
            return url if answer.status == 200 else None
    except (OSError, ValueError, KeyError):
        return None


def open_local(url):
    from urllib.request import ProxyHandler, build_opener
    return build_opener(ProxyHandler({})).open(url, timeout=2)


def start(folder):
    (folder / "server.json").unlink(missing_ok=True)
    start_program([sys.executable, "-I", str(Path(__file__).with_name("review.py")), "serve", str(folder)],
                  stdin=DEVNULL, stdout=DEVNULL, start_new_session=True)
    for _ in range(50):
        time.sleep(0.1)
        url = find_running(folder)
        if url:
            return url
    raise ReviewError("The page could not start. A sandbox may block local pages.")

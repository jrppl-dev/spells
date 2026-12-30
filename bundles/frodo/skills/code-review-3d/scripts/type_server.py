"""Asks ty, a type checker for Python, where names are defined. It reads the code and never runs it."""
import atexit
import json
import os
from functools import cache
from pathlib import Path
from urllib.parse import unquote, urlparse

from changes import ReviewError
from programs import PIPE, start_program

BATCH = 40


class TypeServer:
    def __init__(self, program, root, environment, folders):
        work = program.parent / "work"
        work.mkdir(exist_ok=True)
        settings = {"PATH": os.environ.get("PATH", ""), "HOME": str(work), "XDG_CACHE_HOME": str(work), "XDG_CONFIG_HOME": str(work)}
        self.root, self.sent = root, 0
        self.process = start_program([str(program), "server"], cwd=root, env=settings, stdin=PIPE, stdout=PIPE)
        atexit.register(self.process.kill)
        python = {"root": folders, **({"python": str(environment)} if environment else {})}
        started = self.ask([("initialize", {
            "processId": None, "rootUri": root.as_uri(), "workspaceFolders": [{"uri": root.as_uri(), "name": root.name}],
            "initializationOptions": {"diagnosticMode": "off", "configuration": {"environment": python}},
            "capabilities": {"general": {"positionEncodings": ["utf-8"]}, "textDocument": {"definition": {"linkSupport": True}}},
        })])[0]
        if (started or {}).get("capabilities", {}).get("positionEncoding") != "utf-8":
            raise ReviewError("ty did not start as expected.")
        self.send({"method": "initialized", "params": {}})

    def find_definitions(self, places):
        """For each (path, line, column), counted from 0 and in bytes: the (file, line, column) of what stands there."""
        answers = self.ask([("textDocument/definition", {"textDocument": {"uri": (self.root / path).as_uri()}, "position": {"line": line, "character": column}})
                            for path, line, column in places])
        return [[read_place(found) for found in answer or []] for answer in answers]

    def ask(self, questions):
        answers = []
        for first in range(0, len(questions), BATCH):
            batch = questions[first:first + BATCH]
            numbers = range(self.sent, self.sent + len(batch))
            self.sent += len(batch)
            for number, (method, details) in zip(numbers, batch):
                self.send({"id": number, "method": method, "params": details})
            found = {}
            while len(found) < len(batch):
                message = self.receive()
                if "method" not in message:
                    found[message["id"]] = message.get("result")
                elif "id" in message:
                    self.send({"id": message["id"], "result": None})
            answers += [found[number] for number in numbers]
        return answers

    def send(self, message):
        content = json.dumps({"jsonrpc": "2.0", **message}).encode()
        try:
            self.process.stdin.write(b"Content-Length: %d\r\n\r\n%s" % (len(content), content))
            self.process.stdin.flush()
        except OSError:
            raise ReviewError("ty stopped while it read the code.") from None

    def receive(self):
        length = 0
        while line := self.process.stdout.readline().strip():
            name, _, value = line.partition(b":")
            if name.lower() == b"content-length":
                length = int(value)
        if not length:
            raise ReviewError("ty stopped while it read the code.")
        return json.loads(self.process.stdout.read(length))


def read_place(found):
    start = found["targetSelectionRange"]["start"]
    return read_address(found["targetUri"]), start["line"], start["character"]


@cache
def read_address(uri):
    return Path(unquote(urlparse(uri).path))

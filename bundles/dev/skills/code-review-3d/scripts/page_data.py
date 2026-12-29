"""Turns the call map and the Git changes into what the page shows."""
import re
import time

from changes import git, read_text

CONTEXT = 3
TAB = 4


def build_page_data(project, call_map, changes, opened, compared):
    by_path = {change.path: change for change in changes}
    for path in [*by_path, *opened]:
        if not call_map.by_file[path]:
            call_map.add_file(path)
    shown = call_map.list_reached({i for path in [*by_path, *opened] for i in call_map.by_file[path]})
    ids = {symbol_id: number for number, symbol_id in enumerate(sorted(shown))}
    sources = Sources(call_map.root, by_path)
    possible = call_map.count_possible_callers()
    nodes = [build_node(call_map, sources, ids, symbol_id) for symbol_id in ids]
    for node, symbol_id in zip(nodes, ids):
        node["possible"] = possible[choose_caller_word(call_map.symbols[symbol_id])] if not node["library"] else 0
    files = [describe_file(call_map, ids, nodes, path, by_path.get(path)) for path in dict.fromkeys([*by_path, *opened])]
    return {"project": project, "compared": compared, "built": time.time(), "opened": opened, "files": files,
            "folders": list_folders(call_map.root, [file["path"] for file in files]), "nodes": nodes}


class Sources:
    """Each file once: its lines, where they start, and what Git says about them."""

    def __init__(self, root, changes):
        self.root, self.changes, self.files = root, changes, {}

    def read(self, path):
        if path not in self.files:
            text = read_text(self.root, path)
            raw = (self.root / path).read_bytes().split(b"\n") if text is not None else []
            starts, position = [], 0
            for line in raw:
                starts.append(position)
                position += len(line) + 1
            self.files[path] = (raw[:-1] if raw and not raw[-1] else raw, starts)
        return self.files[path]


def decode(raw):
    return raw.decode(errors="replace").rstrip("\r")


def expand(text):
    return text.expandtabs(TAB)


def build_node(call_map, sources, ids, symbol_id):
    symbol = call_map.symbols[symbol_id]
    raw, starts = sources.read(symbol["file"]) if symbol["kind"] != "stub" else ([], [])
    change = sources.changes.get(symbol["file"])
    lines = [build_line(raw, starts, change, number) for number in choose_lines(call_map, symbol, raw, change)] if raw else []
    lines = insert_removed(lines, change, symbol)
    methods = [call_map.symbols[i] for i in call_map.list_methods(symbol_id)] if symbol["kind"] == "class" and lines else []
    whole = is_new_class(symbol, raw, change)
    if not whole:
        lines = name_methods(lines, methods, raw, starts, change)
    calls = place_calls(lines, raw, starts, call_map.links[symbol_id], ids)
    calls += place_methods(call_map, lines, raw, starts, methods, whole, ids)
    return {
        "name": name_symbol(symbol), "file": symbol["file"], "kind": symbol["kind"], "library": call_map.is_library(symbol["file"]) or not symbol["file"],
        "changed": any((line.get("changed") or line.get("removed")) and not line.get("short") for line in lines),
        "params": symbol["params"], "returns": symbol["returns"],
        "startedBy": [text for text in list_start_attributes(symbol) if re.match(r"(Route|As[A-Z]\w+)", text)],
        "lines": [{key: value for key, value in line.items() if value or key == "text"} for line in lines], "calls": calls,
        "implementations": [ids[to] for link in call_map.links[symbol_id] if link.get("implements") for to in link["to"] if to in ids],
        "class": ids.get(call_map.classes.get(symbol["class"].lower())) if symbol["kind"] == "method" else None,
        "top": next((i for i, line in enumerate(lines) if line.get("no") == symbol["first"]), 0) if symbol["kind"] == "class" else 0,
        "methods": [ids[i] for i in call_map.list_methods(symbol_id) if i in ids] if symbol["kind"] == "class" else [],
    }


def choose_caller_word(symbol):
    """What a file says when it calls this."""
    if symbol["kind"] == "class" or symbol["name"] == "__construct":
        return "new " + symbol["class"].rsplit("\\", 1)[-1]
    return symbol["name"].rsplit("\\", 1)[-1]


def list_start_attributes(symbol):
    """An attribute on a class, such as a message handler's, starts its __invoke."""
    return symbol["attributes"] + (symbol["class_attributes"] if symbol["kind"] == "method" and symbol["name"] == "__invoke" else [])


def name_symbol(symbol):
    short_class = symbol["class"].rsplit("\\", 1)[-1]
    name = symbol["name"].rsplit("\\", 1)[-1]
    return f"{short_class}::{name}" if symbol["kind"] in ("method", "stub") and short_class and name != short_class else name


def choose_lines(call_map, symbol, raw, change):
    """A new class shows all its code, another one what stands outside its methods; a file without classes shows only the parts near a change, if it has any."""
    count, changed = len(raw), change.added | set(change.removed) if change else set()
    if symbol["kind"] in ("method", "function"):
        first = symbol["comment"] if any(symbol["comment"] <= n < symbol["first"] for n in changed) else symbol["first"]
        return range(first, min(symbol["last"], count) + 1)
    if symbol["kind"] == "class":
        inside = set() if is_new_class(symbol, raw, change) else {n for i in call_map.list_methods(symbol["id"]) for n in range(call_map.symbols[i]["comment"], call_map.symbols[i]["last"] + 1)}
        others = [call_map.symbols[i] for i in call_map.by_file[symbol["file"]] if call_map.symbols[i]["kind"] in ("class", "function")]
        outside = {n for n in changed if not any(other.get("comment", other["first"]) <= n <= other["last"] for other in others)}
        if call_map.by_file[symbol["file"]][0] != symbol["id"]:
            outside = set()
        chosen = [n for n in range(1, count + 1) if n in outside or symbol["first"] <= n <= symbol["last"] and n not in inside]
        # without the methods, the blank lines between them say nothing
        return [n for n in chosen if n in changed or raw[n - 1].strip() or n - 1 not in inside and n + 1 not in inside]
    if not changed or change.status == "New":
        return range(1, count + 1)
    return [n for n in range(1, count + 1) if any(n + step in changed for step in range(-CONTEXT, CONTEXT + 1))]


def is_new_class(symbol, raw, change):
    if symbol["kind"] != "class" or not change or not raw:
        return False
    return all(n in change.added for n in range(symbol["first"], min(symbol["last"], len(raw)) + 1))


def find_name(raw, starts, method):
    """The line that names a method, and where the name stands in the file."""
    for number in range(method["first"], min(method["last"], len(raw)) + 1):
        found = re.search(rb"\bfunction\s+&?\s*(" + re.escape(method["name"].encode()) + rb")\s*(\(|$)", raw[number - 1], re.IGNORECASE)
        if found:
            return number, starts[number - 1] + found.start(1), starts[number - 1] + found.end(1)
    return None


def name_methods(lines, methods, raw, starts, change):
    """Puts the first line of each hidden method where a gap would be."""
    names = [(place[0], method) for method in methods if (place := find_name(raw, starts, method))]
    touched = change.added | set(change.removed) if change else set()
    result, previous = [], 0
    for i, line in enumerate(lines):
        if line.get("gap"):
            until = next((after["no"] for after in lines[i:] if after.get("no")), len(raw) + 1)
            hidden = sorted(((n, method) for n, method in names if previous < n < until), key=lambda pair: pair[0])
            for number, method in hidden:
                edited = any(method["first"] <= n <= method["last"] for n in touched)
                result.append({**build_line(raw, starts, change, number), "short": True, "edited": edited, "more": number < method["last"]})
            if hidden:
                continue
        previous = line.get("no") or previous
        result.append(line)
    return result


def place_methods(call_map, lines, raw, starts, methods, whole, ids):
    """What opens from inside a class: each method by its name and, in a new class, the calls its code makes."""
    links = []
    for method in methods:
        place = find_name(raw, starts, method)
        if place and method["id"] in ids:
            links.append({"to": [method["id"]], "start": place[1], "end": place[2], "args": []})
        if whole:
            links += [link for link in call_map.links[method["id"]] if not link.get("implements")]
    return [{**call, "inside": True} for call in place_calls(lines, raw, starts, links, ids)]


def build_line(raw, starts, change, number):
    return {"no": number, "text": expand(decode(raw[number - 1])), "changed": bool(change and number in change.added)}


def insert_removed(lines, change, symbol):
    """Removed lines go where they stood, and a gap in the numbers becomes a line of its own."""
    if symbol["kind"] == "file" and change and not lines:
        return [{"text": expand(text), "removed": True} for texts in change.removed.values() for text in texts]
    removed, result, previous = dict(change.removed) if change else {}, [], None
    for line in lines:
        gap = previous is not None and line["no"] != previous + 1
        if gap and previous + 1 in removed:
            result += [{"text": expand(text), "removed": True} for text in removed.pop(previous + 1)]
        if gap and lines[0]["no"] <= previous and not (result and result[-1].get("gap")):
            result.append({"text": "…", "gap": True})
        result += [{"text": expand(text), "removed": True} for text in removed.pop(line["no"], [])]
        result.append(line)
        previous = line["no"]
    if previous is not None and symbol["kind"] == "file":
        result += [{"text": expand(text), "removed": True} for text in removed.pop(previous + 1, [])]
    return result


def count_units(text):
    """The length as the browser counts it: some characters, such as emoji, are two units."""
    return len(text.encode("utf-16-le")) // 2


def place_calls(lines, raw, starts, links, ids):
    """Turns positions in the file into a line and columns on the page."""
    index = {line["no"]: i for i, line in enumerate(lines) if line.get("no")}
    calls = []
    for link in links:
        to = [ids[i] for i in link["to"] if i in ids]
        if link.get("implements"):
            calls.append({"to": to, "line": len(lines) - 1, "implements": True})
            continue
        number = find_line(starts, link["start"])
        if number not in index:
            continue
        content, offset = raw[number - 1], starts[number - 1]
        first = count_units(expand(decode(content[:link["start"] - offset])))
        last = count_units(expand(decode(content[:link["end"] - offset])))
        joined = b"\n".join(raw)
        call = {"to": to, "line": index[number], "from": first, "until": last,
                "args": [re.sub(r"\s+", " ", joined[a:b].decode(errors="replace"))[:80] for a, b in link["args"]]}
        if link.get("mapped"):
            call["mapped"] = True
        if not link["to"]:
            call["unclear"] = True
        calls.append(call)
    return calls


def find_line(starts, position):
    low, high = 0, len(starts)
    while low < high:
        middle = (low + high) // 2
        if starts[middle] <= position:
            low = middle + 1
        else:
            high = middle
    return low


def describe_file(call_map, ids, nodes, path, change):
    here = [ids[i] for i in call_map.by_file[path] if i in ids]
    changed = [number for number in here if nodes[number]["changed"]]
    weight = {number: sum(1 for line in nodes[number]["lines"] if (line.get("changed") or line.get("removed")) and not line.get("short")) for number in changed}
    # a new class opens on the class; an edited one opens on the method that changed most
    start = here[0] if not changed or change.status == "New" else max(changed, key=weight.get)
    return {"path": path, "status": change.status if change else "Open", "added": len(change.added) if change else 0,
            "removed": sum(map(len, change.removed.values())) if change else 0, "start": start, "changed": changed}


def list_folders(root, paths):
    """The folders that lead to the files, and the ones beside them."""
    parents = {""}
    for path in paths:
        parts = path.split("/")[:-1]
        parents |= {"/".join(parts[:depth]) for depth in range(len(parts) + 1)}
    ignored = {path.rstrip("/") for path in git(root, "ls-files", "-z", "--others", "--ignored", "--exclude-standard", "--directory").split("\0")}
    folders = parents - {""}
    for parent in parents:
        folder = root / parent
        if folder.is_dir():
            folders |= {f"{parent}/{child.name}".lstrip("/") for child in folder.iterdir()
                        if child.is_dir() and not child.name.startswith(".") and child.name not in ("vendor", "node_modules", "var")}
    return sorted(folders - ignored)

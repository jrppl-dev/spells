"""build.py MAP.json SOURCE_ROOT OUT.html: checks the map against the code and writes one offline page."""
import hashlib
import json
import re
import sys
from pathlib import Path

PRIVATE = re.compile(r"(^|/)(\.env(?!\.example$)[^/]*|\.netrc|\.npmrc|id_[a-z0-9]+|[^/]*\.(pem|key|p12|pfx|jks)|\.?(secrets?|credentials)(/.*|\.[a-z]+)?)$", re.IGNORECASE)
NAMED = re.compile(r"""(?i)([\w-]*(?:passw(?:or)?d|passphrase|secret|token|api_?key|private_?key|_pass)(?![\w-]*_FILE\b)[\w-]*["']?\s*(?:=>|[:=])\s*)(["'])((?!\$[\w{(])[^"'\n]{4,})\2""")
PLAIN = re.compile(r"(?i)^(\s*(?:export\s+|-\s+)?[\w-]*(?:passw(?:or)?d|passphrase|secret|token|api_?key|private_?key|_pass)(?![\w-]*_FILE\b)[\w-]*\s*[:=]\s*)([^\s\"'$({\[<]\S{3,})")
SHAPED = re.compile(r"AKIA[0-9A-Z]{16}|gh[pousr]_\w{20,}|glpat-[\w-]{16,}|sk-[\w-]{20,}|xox[a-z]-[\w-]{10,}|eyJ[\w-]{10,}\.[\w.-]+|(?<=://)[^/\s:@\"']+:[^/\s@$\"'{]+(?=@)|\b(?=\w*\d)(?=\w*[A-Za-z])[A-Za-z0-9+/_]{32,}={0,2}|-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END|$)")
DATA_FILE = re.compile(r"\.(ya?ml|env|example|ini|conf|cnf|properties|toml|sh)$|(^|/)\.env")
MAX_LINES = 60
PAGE = Path(__file__).resolve().parent.parent / "assets/page.html"


def redact(text, path=""):
    text = SHAPED.sub("[hidden]", NAMED.sub(r"\1\2[hidden]\2", text))
    if DATA_FILE.search(path):
        text = "\n".join(PLAIN.sub(r"\1[hidden]", line) for line in text.split("\n"))
    return text


def main(map_file, root, out):
    data, root, errors, files = json.loads(Path(map_file).read_text()), Path(root).resolve(), [], {}
    ids = {n["id"] for n in data["nodes"]}
    layers = {l["id"] for l in data["layers"]}
    used = [n["id"] for n in data["nodes"]]
    errors += [f"duplicate node: {i}" for i in ids if used.count(i) > 1]
    errors += [f"node {n['id']}: unknown layer" for n in data["nodes"] if n["layer"] not in layers]
    links = [(e["from"], "edge") for e in data["edges"]] + [(e["to"], "edge") for e in data["edges"]]
    links += [(s["node"], f"flow {f['name']}") for f in data["flows"] for s in f["steps"]]
    links += [(x["node"], x["title"]) for k in ("risks", "changes") for x in data.get(k, []) if x.get("node")]
    errors += [f"{where}: unknown node {i}" for i, where in links if i not in ids]
    snippets = {}

    def visit(value):
        if isinstance(value, dict):
            if value.get("ref"):
                snippet(value["ref"])
            for child in value.values():
                visit(child)
        elif isinstance(value, list):
            for child in value:
                visit(child)
        elif isinstance(value, str) and redact(value) != value:
            errors.append("the map text itself looks like it holds a secret; reword it: " + redact(value)[:80])

    def snippet(ref):
        match = re.fullmatch(r"(.+?):(\d+)(?:-(\d+))?", ref)
        if not match:
            return errors.append(f"ref must be path:line or path:first-last: {ref}")
        name, first, last = match[1], int(match[2]), int(match[3] or match[2])
        file = (root / name).resolve()
        if not file.is_relative_to(root) or not file.is_file():
            return errors.append(f"no such file in the project: {ref}")
        if PRIVATE.search(name) or PRIVATE.search(str(file.relative_to(root))):
            return errors.append(f"private file, never quote it: {ref}")
        raw = file.read_bytes()
        # redacted as a whole, so a key that spans the quoted range is still recognised
        lines = redact(raw.decode(errors="replace"), name)
        kept = raw.decode(errors="replace").count("\n") == lines.count("\n")
        lines = lines.splitlines() if kept else [redact(l, name) for l in raw.decode(errors="replace").splitlines()]
        if "PRIVATE KEY-----" in raw.decode(errors="replace") and not kept:
            return errors.append(f"file holds a private key, never quote it: {ref}")
        if not 1 <= first <= last <= len(lines):
            return errors.append(f"{ref}: the file has {len(lines)} lines")
        if last - first >= MAX_LINES:
            return errors.append(f"{ref}: quote at most {MAX_LINES} lines")
        files[name] = hashlib.sha256(raw).hexdigest()[:16]
        snippets[ref] = [first, "\n".join(lines[first - 1:last])]

    old = data.pop("files", {})
    visit(data)
    if errors:
        sys.exit("\n".join(["Not built:", *errors]))
    changed = sorted(n for n in files if n in old and old[n] != files[n])
    Path(map_file).write_text(json.dumps({**data, "files": files}, indent=1, ensure_ascii=False))
    text = json.dumps({**data, "snippets": snippets}, ensure_ascii=False).replace("<", "\\u003c")
    Path(out).write_text(PAGE.read_text(encoding="utf-8").replace("__DATA__", text))
    print(f"{out}: {len(ids)} parts, {len(snippets)} code excerpts from {len(files)} files, every reference found")
    if changed:
        print("changed since the last build, reread their explanations: " + ", ".join(changed))


if __name__ == "__main__":
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    main(*sys.argv[1:])

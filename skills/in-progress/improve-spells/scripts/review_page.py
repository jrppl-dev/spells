"""The page where the person compares code A and code B without knowing who wrote them."""
import html

STYLE = """
:root{color-scheme:light dark;--line:light-dark(#d5d9de,#3a4048);--added:light-dark(#dff5e3,#16351f);--removed:light-dark(#fde4e4,#421c1e);--quiet:light-dark(#5b6470,#a5adb8)}
*{box-sizing:border-box}body{margin:0;padding:24px;font:16px/1.5 system-ui,sans-serif}
h1{font-size:28px;margin:0 0 8px}pre{margin:0}.task{white-space:pre-wrap;max-width:80ch}
.sides{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px;margin-top:24px}
h2{font-size:22px;margin:0;position:sticky;top:0;padding:8px 0;background:Canvas}
details{border:1px solid var(--line);border-radius:6px;margin:12px 0}summary{padding:8px 12px;cursor:pointer;overflow-wrap:anywhere}
.code{overflow-x:auto;border-top:1px solid var(--line);font:13px/1.5 ui-monospace,Menlo,monospace}
.code span{display:block;min-width:max-content;padding:0 12px;white-space:pre}
.added{background:var(--added)}.removed{background:var(--removed)}.place,.quiet{color:var(--quiet)}
@media(max-width:900px){.sides{grid-template-columns:minmax(0,1fr)}}
"""


def render(task, diffs, checks):
    sides = "".join(side(name, diff, checks[name]) for name, diff in diffs.items())
    return (f'<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
            f"<title>Code A or code B</title><style>{STYLE}</style></head><body><h1>Which code would you merge?</h1>"
            "<p>Answer A, B or tie, and say why. You will see who wrote each one afterwards.</p>"
            f'<details><summary>The task</summary><div class="task" style="padding:12px">{html.escape(task)}</div></details>'
            f'<div class="sides">{sides}</div></body></html>')


def side(name, diff, passed):
    files = split_by_file(diff)
    state = "passes the checks" if passed else "fails the checks"
    return (f'<section><h2>Code {name}</h2><p class="quiet">{count(len(files), "file")} changed, {state}</p>'
            + "".join(file_block(path, lines) for path, lines in files) + "</section>")


def split_by_file(diff):
    files = []
    for line in diff.splitlines():
        if line.startswith("diff --git "):
            files.append((line.rsplit(" b/", 1)[-1], []))
        elif files:
            files[-1][1].append(line)
    return files


def file_block(path, lines):
    first = next((number for number, line in enumerate(lines) if line.startswith("@@")), len(lines))
    code = lines[first:]
    added, removed = (sum(line.startswith(sign) for line in code) for sign in "+-")
    return (f'<details open><summary>{html.escape(path)} <span class="quiet">+{added} −{removed}</span></summary>'
            f'<div class="code">{"".join(map(code_line, code))}</div></details>')


def code_line(line):
    kind = {"+": "added", "-": "removed", "@": "place"}.get(line[:1], "")
    return f'<span class="{kind}">{html.escape(line) or " "}</span>'


def count(number, word):
    return f"{number} {word}" + ("" if number == 1 else "s")

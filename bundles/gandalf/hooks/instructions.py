"""Hand the shared rules and a style guide to a new session or agent (Claude Code and Codex)."""
import json
import pathlib
import sys

BUNDLE = pathlib.Path(__file__).parent.parent
OWN_STYLE = pathlib.Path("~/.config/spells/style.md").expanduser()

rules = (BUNDLE / "instructions.md").read_text(encoding="utf-8")
output = {}
try:
    style = OWN_STYLE.read_text(encoding="utf-8")
except FileNotFoundError:
    style = (BUNDLE / "style.md").read_text(encoding="utf-8")
except (OSError, UnicodeError) as error:
    style = (BUNDLE / "style.md").read_text(encoding="utf-8")
    output["systemMessage"] = f"Spells could not read {OWN_STYLE}, so it uses its own style: {error}"

output["hookSpecificOutput"] = {"hookEventName": sys.argv[1], "additionalContext": f"{rules}\n{style}"}
print(json.dumps(output))

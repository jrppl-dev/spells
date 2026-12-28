"""Hand the shared global instructions to a new session or agent (Claude Code and Codex)."""
import json
import pathlib
import sys

text = (pathlib.Path(__file__).parent.parent / "instructions.md").read_text(encoding="utf-8")
print(json.dumps({"hookSpecificOutput": {"hookEventName": sys.argv[1], "additionalContext": text}}))

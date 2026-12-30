"""Refuse tool calls that name a secret file (PreToolUse, Claude Code and Codex).

A basic safety net, not a sandbox: it reads the call's paths and command, not what the command does.
A search across a whole folder, or a name built at run time, still gets through.
"""
import json
import re
import sys

ENV_FILE = re.compile(r"(?<![\w.)\]])\.env((?:\.[\w*?-]+)*)(?![\w-])", re.IGNORECASE)
SAFE_ENV = {".example", ".sample", ".template"}
CREDENTIALS = re.compile(r"(?<![\w.])\.(?:(?:ssh|aws|gnupg)|config/gh)(?![\w.-])", re.IGNORECASE)
PATCH_FILE = re.compile(r"^\*\*\* (?:(?:Add|Update|Delete) File|Move to): (.+)$", re.MULTILINE)
# Only where a call says what it opens; text being written may mention .env freely.
FIELDS = ("file_path", "notebook_path", "path", "glob", "command", "cmd")


def targets(call):
    fields = call.get("tool_input")
    if not isinstance(fields, dict):
        return
    for name in FIELDS:
        value = fields.get(name)
        if isinstance(value, list):
            value = " ".join(map(str, value))
        if isinstance(value, str):
            if call.get("tool_name") == "apply_patch":
                yield from PATCH_FILE.findall(value)
            else:
                yield value


def names_secret(text):
    return bool(CREDENTIALS.search(text)) or any(
        suffix.lower() not in SAFE_ENV for suffix in ENV_FILE.findall(text))


if __name__ == "__main__":
    if any(names_secret(text) for text in targets(json.load(sys.stdin))):
        print(json.dumps({"hookSpecificOutput": {
            "hookEventName": "PreToolUse",
            "permissionDecision": "deny",
            "permissionDecisionReason": "Spells protects .env files and credential folders. "
                                        "Don't work around this; ask the user.",
        }}))

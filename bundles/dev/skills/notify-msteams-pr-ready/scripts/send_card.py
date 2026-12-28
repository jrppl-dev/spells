#!/usr/bin/env -S python3 -I
"""Post a "merge request ready for review" card to a Microsoft Teams chat.

Settings come from a local, unversioned TOML file (see config.example.toml):
  --config PATH, else ~/.config/spells/notify-msteams-pr-ready.toml

The Teams Workflows webhook URL is never in that file: it is read from macOS
Keychain under the configured service name, so it does not appear in the
process list, shell history, transcripts or any repository. Anyone holding
that URL can post to the chat. Only Microsoft Workflows addresses are accepted.

The default is a draft: the card is printed and nothing leaves this computer.
Posting needs --send.

Run the file itself (it is executable), not through `python3 <file>`.

  scripts/send_card.py --show-config
  scripts/send_card.py --title T --url U --mr-ref "!123" [--note "line"]... [--send]
"""

import argparse
import json
import subprocess
import sys
import tomllib
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

DEFAULT_CONFIG = Path.home() / ".config" / "spells" / "notify-msteams-pr-ready.toml"
# Teams Workflows webhooks live here since Microsoft retired the logic.azure.com ones.
WEBHOOK_DOMAIN = ".api.powerplatform.com"
EXAMPLE_CONFIG = Path(__file__).resolve().parent.parent / "config.example.toml"


def config_path(cli_value: str | None) -> Path:
    if cli_value:
        return Path(cli_value).expanduser()
    return DEFAULT_CONFIG


def load_config(path: Path) -> dict:
    if not path.is_file():
        sys.exit(
            f"No config at {path}. Ask the user to create it from {EXAMPLE_CONFIG} "
            f"(cp {EXAMPLE_CONFIG} {path}) and fill in their values."
        )
    try:
        with path.open("rb") as handle:
            raw = tomllib.load(handle)
    except tomllib.TOMLDecodeError as error:
        sys.exit(f"Config {path} is not valid TOML: {error}")

    missing = [key for key in ("chat_name", "keychain_service") if not str(raw.get(key, "")).strip()]
    if missing:
        sys.exit(f"Config {path} is missing: {', '.join(missing)}. See {EXAMPLE_CONFIG}.")
    if "webhook_url" in raw or any(str(v).startswith("https://") for v in raw.values()):
        sys.exit(f"Config {path} holds a URL. The webhook URL belongs in Keychain only; remove it from the file.")

    return {
        "config_path": str(path),
        "chat_name": str(raw["chat_name"]).strip(),
        "keychain_service": str(raw["keychain_service"]).strip(),
        "gitlab_repo": str(raw.get("gitlab_repo", "")).strip() or None,
    }


def add_command(service: str) -> str:
    # Not the interactive -w prompt: it truncates the URL at 128 characters.
    return f'security add-generic-password -U -s {service} -a "$USER" -w "$(pbpaste)"'


def read_webhook_url(service: str) -> str:
    result = subprocess.run(
        ["security", "find-generic-password", "-s", service, "-w"],
        capture_output=True, text=True, check=False,
    )
    if result.returncode != 0:
        sys.exit(f"No Keychain item '{service}'. Ask the user to run: {add_command(service)}")
    webhook = result.stdout.strip()
    if not webhook.startswith("https://"):
        sys.exit(f"Keychain item '{service}' does not hold an https URL. Ask the user to run: {add_command(service)}")
    if not (urllib.parse.urlsplit(webhook).hostname or "").endswith(WEBHOOK_DOMAIN):
        sys.exit(
            f"Keychain item '{service}' does not hold a Teams Workflows URL (https://...{WEBHOOK_DOMAIN}/...). Nothing "
            f"was sent. Ask the user to copy the current URL from Workflows and run: {add_command(service)}"
        )
    # The interactive `security ... -w` prompt cuts input at 128 characters, which drops the
    # signed query string; a Workflows URL without `sig` can only fail.
    if "sig" not in urllib.parse.parse_qs(urllib.parse.urlsplit(webhook).query):
        sys.exit(
            f"Keychain item '{service}' holds a cut-off webhook URL (no 'sig' parameter). Ask the user to "
            f"copy the full URL and run in their own terminal: {add_command(service)}"
        )
    return webhook


def build_card(mr_ref: str, title: str, url: str, notes: list[str]) -> dict:
    body = [
        {
            "type": "TextBlock",
            "text": f"{mr_ref} is ready for code review again",
            "weight": "Bolder",
            "size": "Medium",
            "wrap": True,
        },
        {"type": "TextBlock", "text": title, "wrap": True},
    ]
    if notes:
        body.append({"type": "TextBlock", "text": "Addressed since the last review:", "wrap": True,
                     "spacing": "Medium"})
        body.append({"type": "TextBlock", "text": "\n".join(f"- {n}" for n in notes), "wrap": True})

    # The Workflows "Send webhook alerts" template expects a message envelope
    # carrying an Adaptive Card attachment.
    return {
        "type": "message",
        "attachments": [
            {
                "contentType": "application/vnd.microsoft.card.adaptive",
                "contentUrl": None,
                "content": {
                    "$schema": "http://adaptivecards.io/schemas/adaptive-card.json",
                    "type": "AdaptiveCard",
                    "version": "1.4",
                    "body": body,
                    "actions": [{"type": "Action.OpenUrl", "title": "Open merge request", "url": url}],
                },
            }
        ],
    }


def post(webhook: str, card: dict) -> None:
    request = urllib.request.Request(
        webhook,
        data=json.dumps(card).encode(),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            status = response.status
    except urllib.error.HTTPError as error:
        sys.exit(f"Teams webhook rejected the card: HTTP {error.code}")
    except urllib.error.URLError as error:
        sys.exit(f"Teams webhook unreachable: {error.reason}")

    # Workflows answers 202 Accepted: the flow was queued, delivery follows asynchronously.
    print(f"HTTP {status}")
    if status not in (200, 202):
        sys.exit(1)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--config")
    parser.add_argument("--show-config", action="store_true",
                        help="print the non-secret settings as JSON and exit")
    parser.add_argument("--title")
    parser.add_argument("--url")
    parser.add_argument("--mr-ref")
    parser.add_argument("--note", action="append", default=[])
    parser.add_argument("--send", action="store_true", help="post the card; without it, only the draft is printed")
    args = parser.parse_args()

    config = load_config(config_path(args.config))
    if args.show_config:
        print(json.dumps(config, indent=2))
        return

    missing = [flag for flag, value in (("--title", args.title), ("--url", args.url), ("--mr-ref", args.mr_ref))
               if not value]
    if missing:
        parser.error(f"required: {', '.join(missing)}")
    if not args.url.startswith("https://"):
        parser.error("--url must be an https merge request link")

    card = build_card(args.mr_ref, args.title, args.url, args.note)
    if not args.send:
        print(json.dumps(card, indent=2))
        return

    post(read_webhook_url(config["keychain_service"]), card)


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""Report boot tokens and per-turn context growth of one prompt with and without the user's agent configuration (the harness).

Each turn is one model call with no tools, so a turn's input tokens are exactly the context the model read.
"""

from __future__ import annotations

import argparse
import contextlib
import datetime
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import uuid
from dataclasses import dataclass
from pathlib import Path

DEFAULT_HANDOFF_AT = 150_000
BOOT_PROMPT = "Reply with the single word: ok"
GROW_PROMPT = "Write the whole numbers from 1 to {n} separated by single spaces, and nothing else."
CALL_TIMEOUT_SECONDS = 300
CLAUDE_NATIVE_FLAGS = ["--setting-sources", "project,local", "--strict-mcp-config", "--disable-slash-commands"]


@dataclass(frozen=True)
class Usage:
    context: int  # every input token the model read on this call, cached or not
    fresh: int  # input tokens that were not served from cache
    output: int


class ProbeError(Exception):
    pass


def claude_usage(result: dict) -> Usage:
    usage = result.get("usage")
    if not isinstance(usage, dict) or "input_tokens" not in usage:
        raise ProbeError("Claude reply carried no usage block.")
    fresh = usage["input_tokens"] + usage.get("cache_creation_input_tokens", 0)
    return Usage(fresh + usage.get("cache_read_input_tokens", 0), fresh, usage.get("output_tokens", 0))


def codex_events(stdout: str) -> list[dict]:
    events = []
    for line in stdout.splitlines():
        try:
            event = json.loads(line)
        except json.JSONDecodeError:
            continue
        if isinstance(event, dict):
            events.append(event)
    return events


def codex_last_call(rollout: str) -> Usage:
    """`turn.completed` reports a running total for the whole thread; the rollout's last_token_usage is the final call alone."""
    last = None
    for line in rollout.splitlines():
        try:
            record = json.loads(line)
        except json.JSONDecodeError:
            continue
        payload = record.get("payload") if isinstance(record, dict) else None
        if isinstance(payload, dict) and payload.get("type") == "token_count" and isinstance(payload.get("info"), dict):
            last = payload["info"].get("last_token_usage") or last
    if not last:
        raise ProbeError("Codex rollout holds no token_count usage.")
    context = last["input_tokens"]
    return Usage(context, context - last.get("cached_input_tokens", 0), last.get("output_tokens", 0))


NOT_BOOT_ROWS = {"Category", "Messages", "Free space", "Autocompact buffer"}


def parse_context_table(markdown: str) -> list[tuple[str, str]]:
    rows = []
    for line in markdown.splitlines():
        cells = [cell.strip() for cell in line.strip().strip("|").split("|")]
        if len(cells) == 3 and re.fullmatch(r"[\d.,]+k?", cells[1]) and cells[0] not in NOT_BOOT_ROWS:
            rows.append((cells[0], cells[1]))
    return rows


def parse_context_total(markdown: str) -> str | None:
    match = re.search(r"\*\*Tokens:\*\*\s*([\d.,]+k?)", markdown)
    return match.group(1) if match else None


def slope(values: list[int]) -> float:
    steps = [later - earlier for earlier, later in zip(values, values[1:])]
    return sum(steps) / len(steps) if steps else 0.0


def percent(part: float, whole: float) -> str:
    return f"{part / whole * 100:+.0f}%" if whole else "n/a"


def render(meta: dict, harness: list[Usage], native: list[Usage], breakdown: list[tuple[str, str]], context_total: str | None, limit: int) -> str:
    h_boot, n_boot = harness[0], native[0]
    lines = [
        f"# Harness token report: {meta['client']}, {meta['model']}, {meta['date']}",
        "",
        f"Working directory `{meta['cwd']}`; {len(harness)} turns; each growth turn asks for the numbers 1 to {meta['grow']} "
        "(one model call, no tools). **native** = no user settings, hooks, plugins, MCP servers or skills.",
        "",
        "## Boot (turn 1)",
        "| | harness | native | harness overhead |",
        "|---|---:|---:|---:|",
        f"| context tokens read | {h_boot.context:,} | {n_boot.context:,} | {h_boot.context - n_boot.context:+,} ({percent(h_boot.context - n_boot.context, n_boot.context)}) |",
        f"| not from cache | {h_boot.fresh:,} | {n_boot.fresh:,} | {h_boot.fresh - n_boot.fresh:+,} |",
        "",
    ]
    if breakdown:
        lines += ["## Where the harness boot goes (`/context`, rounded, no inference)", "| Category | Tokens |", "|---|---:|"]
        lines += [f"| {name} | {tokens} |" for name, tokens in breakdown]
        lines += ["", "Rows marked deferred are listed by name only until used; they are not part of the boot read."]
        if context_total:
            lines.append(f"`/context` itemises {context_total} in total; the measured boot read is {h_boot.context:,}, so the rest is not itemised by `/context`.")
        lines.append("")
    lines += ["## Growth", "| turn | harness context | native context | harness minus native |", "|---:|---:|---:|---:|"]
    for index, (h, n) in enumerate(zip(harness, native), start=1):
        lines.append(f"| {index} | {h.context:,} | {n.context:,} | {h.context - n.context:+,} |")
    h_slope, n_slope = slope([u.context for u in harness]), slope([u.context for u in native])
    h_total, n_total = sum(u.context for u in harness), sum(u.context for u in native)
    lines += [
        "",
        f"- Growth per turn: harness {h_slope:+,.0f}, native {n_slope:+,.0f} tokens.",
        f"- Input read over {len(harness)} turns: harness {h_total:,}, native {n_total:,} ({percent(h_total - n_total, n_total)}).",
        f"- Handoff limit {limit:,} tokens (`--handoff-at`): one call there reads "
        f"{limit / h_boot.context:.1f}x the harness boot context.",
    ]
    if h_slope > 0:
        lines.append(f"- At this slope the harness session reaches the limit after about {max(0, (limit - h_boot.context) / h_slope):,.0f} turns; "
                     "real tool output grows faster, so treat that as an upper bound.")
    return "\n".join(lines) + "\n"


def run_process(command: list[str], env: dict, cwd: Path) -> str:
    try:
        completed = subprocess.run(command, env=env, cwd=cwd, capture_output=True, text=True, timeout=CALL_TIMEOUT_SECONDS, stdin=subprocess.DEVNULL)
    except subprocess.TimeoutExpired as error:
        raise ProbeError(f"{command[0]} timed out after {CALL_TIMEOUT_SECONDS}s.") from error
    except OSError as error:
        raise ProbeError(f"Cannot run {command[0]}: {error}") from error
    if completed.returncode != 0:
        tail = (completed.stderr or completed.stdout).strip().splitlines()[-3:]
        raise ProbeError(f"{command[0]} exited {completed.returncode}: {' | '.join(tail)}")
    return completed.stdout


def claude_binary() -> str:
    explicit = os.environ.get("CLAUDE_BIN")
    local = Path.home() / ".local" / "bin" / "claude"
    found = explicit or (str(local) if local.exists() else shutil.which("claude"))
    if not found:
        raise ProbeError("claude binary not found; set CLAUDE_BIN.")
    return found


def claude_config_dir() -> Path:
    return Path(os.environ.get("CLAUDE_CONFIG_DIR", Path.home() / ".claude"))


def claude_turns(native: bool, cwd: Path, model: str, prompts: list[str], track: list[str]) -> list[Usage]:
    session = str(uuid.uuid4())
    track.append(session)
    env = {**os.environ, "CLAUDE_CONFIG_DIR": str(claude_config_dir())}
    usages = []
    for index, prompt in enumerate(prompts):
        command = [claude_binary(), "-p", prompt, "--model", model, "--output-format", "json", "--max-turns", "1", "--max-budget-usd", "0.50",
                   "--session-id" if index == 0 else "--resume", session]
        if native:
            command += CLAUDE_NATIVE_FLAGS
        try:
            result = json.loads(run_process(command, env, cwd))
        except json.JSONDecodeError as error:
            raise ProbeError("Claude printed no JSON result.") from error
        usages.append(claude_usage(result))
        log_turn("claude", native, index + 1, usages[-1])
    return usages


def claude_breakdown(cwd: Path, model: str) -> tuple[list[tuple[str, str]], str | None]:
    env = {**os.environ, "CLAUDE_CONFIG_DIR": str(claude_config_dir())}
    command = [claude_binary(), "-p", "/context", "--model", model, "--output-format", "json", "--max-turns", "1", "--no-session-persistence"]
    try:
        markdown = json.loads(run_process(command, env, cwd)).get("result", "")
    except (ProbeError, json.JSONDecodeError):
        return [], None
    return parse_context_table(markdown), parse_context_total(markdown)


def claude_cleanup(session: str) -> None:
    for transcript in (claude_config_dir() / "projects").glob(f"*/{session}.jsonl"):
        transcript.unlink(missing_ok=True)
        for leftover in [*transcript.parent.iterdir(), transcript.parent]:
            with contextlib.suppress(OSError):
                leftover.rmdir()  # empty directories only: Claude Code adds an empty memory/ folder next to the transcript


def codex_home() -> Path:
    return Path(os.environ.get("CODEX_HOME", Path.home() / ".codex"))


def codex_default_model() -> str | None:
    try:
        match = re.search(r'^model\s*=\s*"([^"]+)"', (codex_home() / "config.toml").read_text(encoding="utf-8"), re.MULTILINE)
    except OSError:
        return None
    return match.group(1) if match else None


def codex_turns(native: bool, cwd: Path, model: str, prompts: list[str], track: list[str]) -> list[Usage]:
    binary = shutil.which("codex")
    if not binary:
        raise ProbeError("codex binary not found.")
    home = codex_home()
    scratch = None
    if native:
        scratch = Path(tempfile.mkdtemp(prefix="harness-tokens-codex-"))
        (scratch / "auth.json").symlink_to(home / "auth.json")
        home = scratch
    env = {**os.environ, "CODEX_HOME": str(home)}
    common = ["--json", "--skip-git-repo-check", "-m", model, "-c", 'model_reasoning_effort="low"']
    if native:
        common.append("--ignore-rules")
    usages, thread = [], ""
    try:
        for index, prompt in enumerate(prompts):
            command = [binary, "exec", *common, prompt] if index == 0 else [binary, "exec", "resume", thread, *common, prompt]
            events = codex_events(run_process(command, env, cwd))
            if index == 0:
                thread = next((event["thread_id"] for event in events if event.get("type") == "thread.started"), "")
                if not thread:
                    raise ProbeError("Codex run reported no thread id.")
                if not native:
                    track.append(thread)
            rollouts = list((home / "sessions").glob(f"**/rollout-*-{thread}.jsonl"))
            if not rollouts:
                raise ProbeError("Codex wrote no rollout file for the thread.")
            usages.append(codex_last_call(rollouts[0].read_text(encoding="utf-8")))
            log_turn("codex", native, index + 1, usages[-1])
    finally:
        if scratch:
            shutil.rmtree(scratch, ignore_errors=True)
    return usages


def codex_cleanup(thread: str) -> None:
    if thread:
        for rollout in (codex_home() / "sessions").glob(f"**/rollout-*-{thread}.jsonl"):
            rollout.unlink(missing_ok=True)


def log_turn(client: str, native: bool, turn: int, usage: Usage) -> None:
    print(f"  {client} {'native ' if native else 'harness'} turn {turn}: {usage.context:,} tokens read", file=sys.stderr)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--client", choices=["claude", "codex"], default="claude")
    parser.add_argument("--model", help="Same model for both variants. Default: haiku (Claude) or the model in config.toml (Codex).")
    parser.add_argument("--turns", type=int, default=4, help="Turns per variant, boot included (2 to 12).")
    parser.add_argument("--grow", type=int, default=600, help="Numbers each growth turn asks for (about 1.5 tokens each).")
    parser.add_argument("--cwd", type=Path, help="Project directory to measure in. Default: a new empty directory.")
    parser.add_argument("--no-breakdown", action="store_true", help="Skip the free /context category table (Claude only).")
    parser.add_argument("--handoff-at", type=int, default=DEFAULT_HANDOFF_AT, help="Context size, in tokens, at which you hand off or compact a session.")
    parser.add_argument("--out", type=Path, default=Path(os.environ.get("AI_HOME", Path.home() / ".spellbook")) / "state" / "harness-token-reports")
    parser.add_argument("--dry-run", action="store_true", help="Print the plan and make no model call.")
    args = parser.parse_args()
    if not 2 <= args.turns <= 12:
        parser.error("--turns must be between 2 and 12.")
    model = args.model or ("haiku" if args.client == "claude" else codex_default_model())
    if not model:
        parser.error("No model: pass --model.")
    prompts = [BOOT_PROMPT] + [GROW_PROMPT.format(n=args.grow)] * (args.turns - 1)
    if args.dry_run:
        print(f"{args.client} / {model}: {args.turns} turns x 2 variants = {args.turns * 2} model calls, plus 1 free /context for Claude.")
        return 0

    cwd = args.cwd or Path(tempfile.mkdtemp(prefix="harness-tokens-cwd-"))
    if not cwd.is_dir():
        parser.error(f"--cwd is not a directory: {cwd}")
    turns, cleanup = (claude_turns, claude_cleanup) if args.client == "claude" else (codex_turns, codex_cleanup)
    sessions: list[str] = []
    try:
        harness = turns(False, cwd, model, prompts, sessions)
        native = turns(True, cwd, model, prompts, sessions)
        breakdown, context_total = ([], None) if args.no_breakdown or args.client != "claude" else claude_breakdown(cwd, model)
    except ProbeError as error:
        print(f"harness_tokens: {error}", file=sys.stderr)
        return 3
    finally:
        for session in sessions:
            cleanup(session)
        if not args.cwd:
            shutil.rmtree(cwd, ignore_errors=True)

    now = datetime.datetime.now(datetime.timezone.utc)
    meta = {"client": args.client, "model": model, "date": now.strftime("%Y-%m-%d"), "cwd": str(args.cwd or "new empty directory"), "grow": args.grow}
    report = render(meta, harness, native, breakdown, context_total, args.handoff_at)
    args.out.mkdir(parents=True, exist_ok=True)
    path = args.out / f"{now.strftime('%Y%m%dT%H%M%SZ')}-{args.client}-{re.sub(r'[^A-Za-z0-9.-]', '_', model)}.md"
    path.write_text(report, encoding="utf-8")
    print(report)
    print(f"Saved: {path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

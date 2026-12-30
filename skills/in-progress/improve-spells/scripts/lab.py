#!/usr/bin/env python3
"""Compare the code Claude writes with two setups, without showing which setup wrote what.

A setup is `none` (Claude alone) or a Git reference of this repository (Claude + that version of Spells).
"""
import argparse
import concurrent.futures
import contextlib
import dataclasses
import datetime
import json
import os
import pathlib
import random
import re
import secrets
import shlex
import shutil
import statistics
import subprocess
import sys
import tempfile

import review_page

SKILL = pathlib.Path(__file__).resolve().parents[1]
REPOSITORY = SKILL.parents[2]
LAB = REPOSITORY / "local/improve-spells"
TASKS = SKILL / "tasks"
APP_URL = "https://github.com/jrppl-dev/anti-patterns-php"
APP_COMMIT = "9e8c2d6991f25ed098fdc6626e54ea77475884c1"
CODE_FOLDERS = ("src", "templates", "tests", "config", "migrations", "public", "composer.json")
BUNDLES = ("gandalf", "frodo")
ALONE = "none"
WRITER_TOOLS = "Read,Edit,Write,Grep,Glob,Skill,Agent,Bash(php *),Bash(composer *),Bash(ls *),Bash(vendor/bin/*),Bash(./vendor/bin/*),Bash(git status *),Bash(git diff *),Bash(git log *)"
READER_TOOLS = "Read,Grep,Glob"
WEB_TOOLS = "WebSearch,WebFetch"
PASSED_ON = ("PATH", "HOME", "USER", "LOGNAME", "SHELL", "LANG", "TMPDIR", "HTTPS_PROXY", "NO_PROXY", "SSL_CERT_FILE", "NODE_EXTRA_CA_CERTS",
             "CLAUDE_CONFIG_DIR", "CLAUDE_CODE_OAUTH_TOKEN")
SESSIONS_AT_ONCE = 3
SESSION_MINUTES = 60
ORDERS = (("A", "B"), ("B", "A"))
CLAUDE_COUNCIL = ("opus", "sonnet")
CODEX = "codex"
CODEX_MODEL = "gpt-6.2-sol"
COUNCIL = (*CLAUDE_COUNCIL, CODEX)
MAJORITY = len(COUNCIL) // 2 + 1
TIE = "tie"

REVIEW_PROMPT = """You are a senior software engineer. Two developers did the same task on the same project, alone.
`one/` and `two/` hold the finished projects. `one.diff` and `two.diff` hold what each changed.
Read both diffs in full and the code around them. Judge only the code. Ignore who might have written it, its length and its confidence.

Compare them on:
1. Correct: wrong results, missed cases, security, broken behaviour.
2. Easy to change: is each rule in one place, and would the next change touch little code?
3. Easy to read: names, size of functions, steps in a clear order.
4. Right size: no layer, class or option that the project does not need today, and no known problem left in the code the task touches.
5. Tests: would they fail if the behaviour broke?

For each point, say which is better and give the proof as file:line in both. Then choose the one you would merge.
Call it a tie only when the proof does not separate them.

End with exactly one line: `WINNER: one`, `WINNER: two` or `WINNER: tie`.

The task they received:

"""


class LabError(Exception):
    pass


@dataclasses.dataclass(frozen=True)
class Session:
    events: list
    loaded_files: list

    @property
    def result(self):
        return next((event for event in reversed(self.events) if event.get("type") == "result"), {})

    @property
    def start(self):
        return next((event for event in self.events if event.get("subtype") == "init"), {})

    @property
    def rules_from_hooks(self):
        return any("additionalContext" in str(event.get("output")) for event in self.events if event.get("subtype") == "hook_response")

    def skills_used(self):
        blocks = [block for event in self.events if event.get("type") == "assistant" for block in event["message"]["content"]]
        return sorted({block["input"].get("skill", "") for block in blocks if block.get("type") == "tool_use" and block["name"] == "Skill"})


def run(command, **options):
    finished = subprocess.run(command, capture_output=True, text=True, check=False, **options)
    if finished.returncode:
        raise LabError(f"{shlex.join(map(str, command))[:200]} failed: {(finished.stderr or finished.stdout).strip()[-800:]}")
    return finished.stdout


def read_json(path):
    return json.loads(path.read_text())


def write_json(path, data):
    path.write_text(json.dumps(data, indent=2) + "\n")


def neutral_environment():
    return {name: os.environ[name] for name in PASSED_ON if name in os.environ}


def claude_command(model, tools, plugins, log):
    settings = {
        "autoMemoryEnabled": False,
        "hooks": {"InstructionsLoaded": [{"hooks": [{"type": "command", "command": f"cat >> {shlex.quote(str(log))}"}]}]},
    }
    command = [
        "claude", "-p", "--model", model, "--setting-sources", "", "--strict-mcp-config", "--settings", json.dumps(settings),
        "--permission-mode", "acceptEdits", "--allowedTools", tools, "--disallowedTools", WEB_TOOLS,
        "--output-format", "stream-json", "--verbose", "--include-hook-events", "--no-session-persistence",
    ]
    for plugin in plugins:
        command += ["--plugin-dir", str(plugin)]
    return command


def ask_claude(folder, prompt, model, tools, plugins=()):
    log = folder.parent / f"{folder.name}-{secrets.token_hex(4)}.loaded"
    finished = subprocess.run(
        claude_command(model, tools, plugins, log), input=prompt, cwd=folder, env=neutral_environment(),
        capture_output=True, text=True, check=False, timeout=SESSION_MINUTES * 60,
    )
    events = [json.loads(line) for line in finished.stdout.splitlines() if line.startswith("{")]
    session = Session(events, log.read_text().splitlines() if log.exists() else [])
    if finished.returncode or session.result.get("is_error", True):
        raise LabError(f"Claude ({model}) stopped with an error: {session.result.get('result') or finished.stderr.strip()[-500:]}")
    refuse_outside_instructions(session, {plugin.name for plugin in plugins})
    return session


def refuse_outside_instructions(session, expected_plugins):
    plugins = {plugin["name"] for plugin in session.start.get("plugins", []) if not plugin["name"].startswith("cc-plugin-")}
    problems = []
    if session.loaded_files:
        problems.append(f"instruction files loaded: {session.loaded_files}")
    if plugins != expected_plugins:
        problems.append(f"plugins loaded: {sorted(plugins)}, expected {sorted(expected_plugins)}")
    if session.start.get("mcp_servers"):
        problems.append(f"MCP servers loaded: {session.start['mcp_servers']}")
    if expected_plugins and not session.rules_from_hooks:
        problems.append("the rules of Spells did not load")
    if problems:
        raise LabError("The comparison is not clean. " + "; ".join(problems))


def ask_codex(folder, prompt):
    answer = folder.parent / f"{folder.name}-{secrets.token_hex(4)}.md"
    run(["codex", "exec", "--ephemeral", "--ignore-user-config", "--ignore-rules", "--skip-git-repo-check", "-s", "read-only",
         "-m", CODEX_MODEL, "--effort", "high", "-C", str(folder), "-o", str(answer), "-"],
        input=prompt, timeout=SESSION_MINUTES * 60)
    return answer.read_text()


def ask_member(member, folder, prompt):
    if member == CODEX:
        return ask_codex(folder, prompt)
    return ask_claude(folder, prompt, member, READER_TOOLS).result["result"]


def clean_app():
    app = LAB / "app"
    if (app / "ready").exists():
        return app / "code"
    if app.exists():
        shutil.rmtree(app)
    app.mkdir(parents=True)
    code = app / "code"
    run(["git", "clone", "--quiet", APP_URL, str(code)])
    run(["git", "checkout", "--quiet", APP_COMMIT], cwd=code)
    run(["composer", "install", "--no-interaction", "--quiet"], cwd=code)
    run(["php", "vendor/bin/phpunit"], cwd=code)
    shutil.rmtree(code / ".git")
    shutil.rmtree(code / "var", ignore_errors=True)
    (app / "ready").touch()
    return code


def new_project(folder):
    shutil.copytree(clean_app(), folder, symlinks=True)
    git = ["git", "-C", str(folder), "-c", "user.name=Todo", "-c", "user.email=todo@example.com", "-c", "commit.gpgsign=false"]
    run([*git, "init", "--quiet", "--initial-branch=main"])
    run([*git, "add", "--all"])
    run([*git, "commit", "--quiet", "--no-verify", "--message", "Todo app"])
    return folder


def spells_plugins(setup, folder):
    if setup == ALONE:
        return []
    folder.mkdir()
    archive = folder / "spells.tar"
    run(["git", "-C", str(REPOSITORY), "archive", "--output", str(archive), setup, *(f"bundles/{name}" for name in BUNDLES)])
    shutil.unpack_archive(archive, folder)
    archive.unlink()
    return [folder / "bundles" / name for name in BUNDLES]


def commit_of(setup):
    if setup == ALONE:
        return ALONE
    return run(["git", "-C", str(REPOSITORY), "rev-parse", "--verify", "--quiet", "--end-of-options", f"{setup}^{{commit}}"]).strip()


def round_folder(name):
    folder = LAB / "rounds" / name
    if not (folder / "round.json").exists():
        raise LabError(f"No round called {name} in {folder.parent}")
    return folder


def try_folder(folder, name):
    return folder / "tries" / name


def create_round(task, setups, tries, model, reviewed):
    if not (TASKS / task / "task.md").exists():
        raise LabError(f"No task called {task}")
    commits = [commit_of(setup) for setup in setups]
    if commits[0] == commits[1]:
        raise LabError("Both setups are the same version of Spells")
    name = f"{datetime.datetime.now().astimezone():%Y%m%d-%H%M}-{task}-{secrets.token_hex(2)}"
    folder = LAB / "rounds" / name
    folder.mkdir(parents=True)
    key, pairs = {}, []
    for _ in range(tries):
        sides = [secrets.token_hex(4) for _ in setups]
        key.update(zip(sides, commits))
        random.shuffle(sides)
        pairs.append(dict(zip("AB", sides)))
    write_json(folder / "round.json", {"task": task, "model": model, "reviewed": reviewed, "pairs": pairs})
    write_json(folder / "key.json", {"setups": commits, "names": setups, "tries": key})
    return name


def write_code(folder, name):
    details, setup = read_json(folder / "round.json"), read_json(folder / "key.json")["tries"][name]
    with tempfile.TemporaryDirectory(prefix="todo-") as temporary:
        workplace = pathlib.Path(temporary)
        project = new_project(workplace / "todo")
        prompt = (TASKS / details["task"] / "task.md").read_text()
        session = ask_claude(project, prompt, details["model"], WRITER_TOOLS, spells_plugins(setup, workplace / "plugins"))
        run(["git", "add", "--all"], cwd=project)
        code = run(["git", "diff", "--cached", "HEAD", "--", *CODE_FOLDERS], cwd=project)
        changed = run(["git", "diff", "--cached", "--name-only", "HEAD"], cwd=project).splitlines()
        checks_passed, log = check(project, details["task"])
    result = try_folder(folder, name)
    result.mkdir(parents=True, exist_ok=True)
    (result / "code.diff").write_text(code)
    (result / "checks.log").write_text(log)
    (result / "session.jsonl").write_text("\n".join(map(json.dumps, session.events)))
    write_json(result / "result.json", {
        "passed": checks_passed and bool(code),
        "minutes": round(session.result["duration_ms"] / 60000, 1),
        "cost_usd": round(session.result["total_cost_usd"], 2),
        "models": sorted(session.result.get("modelUsage", {})),
        "skills": session.skills_used(),
        "left_out_of_review": [path for path in changed if path.split("/")[0] not in CODE_FOLDERS],
    })


def check(project, task):
    checks = project / "tests/Lab"
    checks.mkdir()
    for test in (TASKS / "LabTestCase.php", *(TASKS / task / "checks").glob("*.php")):
        shutil.copy(test, checks)
    finished = subprocess.run(["php", "vendor/bin/phpunit", "tests/Lab"], cwd=project, capture_output=True, text=True, check=False, timeout=600)
    return finished.returncode == 0, finished.stdout + finished.stderr


def at_once(jobs):
    failures = []
    with concurrent.futures.ThreadPoolExecutor(SESSIONS_AT_ONCE) as pool:
        running = [pool.submit(*job) for job in jobs]
        for number, finished in enumerate(concurrent.futures.as_completed(running), 1):
            try:
                finished.result()
            except (LabError, OSError, subprocess.SubprocessError) as error:
                failures.append(str(error))
            print(f"{number} of {len(running)} sessions ended", flush=True)
    if failures:
        raise LabError(f"{len(failures)} failed. Run the same command again to do only those.\n- " + "\n- ".join(failures))


def missing_tries(folder):
    names = [name for pair in read_json(folder / "round.json")["pairs"] for name in pair.values()]
    return [name for name in names if not (try_folder(folder, name) / "result.json").exists()]


def write_all(folder):
    clean_app()
    at_once([(write_code, folder, name) for name in missing_tries(folder)])


def require_code(folder):
    if missing_tries(folder):
        raise LabError("Some code is missing. Use `run` first")


def passed(folder, pair):
    return {side: read_json(try_folder(folder, name) / "result.json")["passed"] for side, name in pair.items()}


def pair_for_the_person(folder):
    chosen = folder / "reviewed-pair.json"
    if not chosen.exists():
        pairs = read_json(folder / "round.json")["pairs"]
        fair = [number for number, pair in enumerate(pairs) if all(passed(folder, pair).values())]
        write_json(chosen, random.choice(fair or range(len(pairs))))
    return read_json(chosen)


def make_page(folder):
    require_code(folder)
    details, number = read_json(folder / "round.json"), pair_for_the_person(folder)
    pair = details["pairs"][number]
    diffs = {side: (try_folder(folder, name) / "code.diff").read_text() for side, name in pair.items()}
    page = folder / "review.html"
    page.write_text(review_page.render((TASKS / details["task"] / "task.md").read_text(), diffs, passed(folder, pair)))
    return page


def record_choice(folder, winner, why):
    choice = folder / "choice.json"
    if choice.exists():
        raise LabError("The choice is already recorded. It cannot change after it is made")
    write_json(choice, {"pair": pair_for_the_person(folder), "winner": winner, "why": why})


def finished_projects(folder, pair, order, workplace):
    for label, side in zip(("one", "two"), order):
        project, diff = new_project(workplace / label), try_folder(folder, pair[side]) / "code.diff"
        run(["git", "apply", str(diff)], cwd=project)
        shutil.rmtree(project / "vendor")
        shutil.rmtree(project / ".git")
        shutil.copy(diff, workplace / f"{label}.diff")
    return workplace


def opinion_file(folder, number, member, order):
    return folder / "council" / f"{number}-{member}-{''.join(order)}.md"


def review_blind(folder, number, member, order):
    details = read_json(folder / "round.json")
    with tempfile.TemporaryDirectory(prefix="review-") as temporary:
        workplace = pathlib.Path(temporary) / "work"
        workplace.mkdir()
        finished_projects(folder, details["pairs"][number], order, workplace)
        answer = ask_member(member, workplace, REVIEW_PROMPT + (TASKS / details["task"] / "task.md").read_text())
    winner_in(answer, order)
    file = opinion_file(folder, number, member, order)
    file.parent.mkdir(exist_ok=True)
    file.write_text(answer)


def winner_in(answer, order):
    found = re.findall(r"^\W*WINNER:\W*(one|two|tie)\W*$", answer, re.MULTILINE)
    if not found:
        raise LabError("A council member gave no WINNER line")
    return {"one": order[0], "two": order[1], TIE: TIE}[found[-1]]


def pairs_for_the_council(folder):
    pairs = read_json(folder / "round.json")["pairs"]
    return [number for number, pair in enumerate(pairs) if all(passed(folder, pair).values())]


def missing_opinions(folder):
    wanted = [(number, member, order) for number in pairs_for_the_council(folder) for member in COUNCIL for order in ORDERS]
    return [one for one in wanted if not opinion_file(folder, *one).exists()]


def hold_council(folder):
    require_code(folder)
    missing = missing_opinions(folder)
    if any(member == CODEX for _, member, _ in missing):
        run(["codex", "login", "status"])
    at_once([(review_blind, folder, *one) for one in missing])


def vote(folder, number, member):
    winners = {winner_in(opinion_file(folder, number, member, order).read_text(), order) for order in ORDERS}
    return winners.pop() if len(winners) == 1 else TIE


def verdict(folder, number, pair):
    checks = passed(folder, pair)
    if not all(checks.values()):
        winner = next((side for side, good in checks.items() if good), TIE)
        return winner, "decided by the checks"
    votes = {member: vote(folder, number, member) for member in COUNCIL}
    winner = next((side for side in pair if list(votes.values()).count(side) >= MAJORITY), TIE)
    return winner, votes


def require_reveal(folder):
    require_code(folder)
    if read_json(folder / "round.json")["reviewed"] and not (folder / "choice.json").exists():
        raise LabError("The person has not chosen yet. Record their choice first")
    if missing_opinions(folder):
        raise LabError("The council has not finished. Use `council` first")


def reveal(folder):
    require_reveal(folder)
    details, key = read_json(folder / "round.json"), read_json(folder / "key.json")
    labels = {commit: "Claude alone" if commit == ALONE else f"Spells {name} ({commit[:7]})" for commit, name in zip(key["setups"], key["names"])}

    def setup_behind(pair, winner):
        return TIE if winner == TIE else labels[key["tries"][pair[winner]]]

    lines, wins = [f"# {folder.name}, code written by {details['model']}", ""], []
    choice_file = folder / "choice.json"
    if choice_file.exists():
        choice = read_json(choice_file)
        lines += [f"**The person chose:** {setup_behind(details['pairs'][choice['pair']], choice['winner'])}, in pair {choice['pair'] + 1}. {choice['why']}", ""]
    lines += ["| Pair | A | B | Winner | Votes |", "|---|---|---|---|---|"]
    for number, pair in enumerate(details["pairs"]):
        winner, votes = verdict(folder, number, pair)
        wins.append(setup_behind(pair, winner))
        shown = votes if isinstance(votes, str) else ", ".join(f"{member}: {setup_behind(pair, side)}" for member, side in votes.items())
        lines.append(f"| {number + 1} | {setup_behind(pair, 'A')} | {setup_behind(pair, 'B')} | {wins[-1]} | {shown} |")
    lines += ["", "| Setup | Pairs won | Checks passed | Minutes, middle | Cost, middle | Skills used |", "|---|---|---|---|---|---|"]
    for commit, label in labels.items():
        results = [read_json(try_folder(folder, name) / "result.json") for name, setup in key["tries"].items() if setup == commit]
        skills = sorted({skill for result in results for skill in result["skills"]})
        lines.append(f"| {label} | {wins.count(label)} of {len(wins)} | {sum(result['passed'] for result in results)} of {len(results)} "
                     f"| {statistics.median(result['minutes'] for result in results)} | ${statistics.median(result['cost_usd'] for result in results):.2f} | {', '.join(skills) or 'none'} |")
    return "\n".join(lines)


def debate(folder, question):
    summary = reveal(folder)
    details, key = read_json(folder / "round.json"), read_json(folder / "key.json")
    number = read_json(folder / "choice.json")["pair"] if (folder / "choice.json").exists() else 0
    pair, newest = details["pairs"][number], key["setups"][-1]
    prompt = (f"You are on a council that improves Spells, a set of instructions for coding agents. `spells/` holds its files. "
              f"In pair {number + 1}, `one/` is A and `two/` is B, with `one.diff` and `two.diff`. The names are now known:\n\n{summary}\n\n"
              "Answer the person's question from the code and the instructions, with file:line as proof. Disagree with them when the code does. "
              "When you propose a change to Spells, propose exactly one: add, reword or delete a rule, with the exact text and file, "
              "why it would have changed this code, and what it could make worse. Prefer deleting or rewording. Never name this project in a rule. "
              f"Under 250 words.\n\nThe question: {question}")
    answers = {}

    def answer(member, workplace):
        answers[member] = ask_member(member, workplace, prompt)

    with tempfile.TemporaryDirectory(prefix="council-") as temporary:
        workplace = pathlib.Path(temporary) / "work"
        workplace.mkdir()
        finished_projects(folder, pair, ("A", "B"), workplace)
        spells_plugins(newest, workplace / "spells")
        at_once([(answer, member, workplace) for member in COUNCIL])
    text = "\n\n".join(f"## {member}\n\n{answers[member]}" for member in COUNCIL)
    with (folder / "debate.md").open("a") as notes:
        notes.write(f"# {question}\n\n{text}\n\n")
    return text


def arguments():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = parser.add_subparsers(dest="command", required=True)
    new = commands.add_parser("new", help="plan a round")
    new.add_argument("task", help="a folder in tasks/")
    new.add_argument("--setups", nargs=2, default=[ALONE, "HEAD"], metavar=("OLD", "NEW"))
    new.add_argument("--tries", type=int, default=3)
    new.add_argument("--model", default="opus")
    new.add_argument("--council-only", action="store_true", help="the person does not review this round")
    for name, explanation in (("run", "write the code"), ("page", "make the person's review page"), ("council", "ask the council, blind"),
                              ("reveal", "show who wrote what")):
        commands.add_parser(name, help=explanation).add_argument("round")
    choose = commands.add_parser("choose", help="record the person's choice")
    choose.add_argument("round")
    choose.add_argument("winner", choices=["A", "B", TIE])
    choose.add_argument("why")
    ask = commands.add_parser("debate", help="ask the council a question, after the reveal")
    ask.add_argument("round")
    ask.add_argument("question")
    return parser.parse_args()


def main():
    chosen = arguments()
    if chosen.command == "new":
        print(create_round(chosen.task, chosen.setups, chosen.tries, chosen.model, not chosen.council_only))
        return
    folder = round_folder(chosen.round)
    if chosen.command == "run":
        write_all(folder)
    elif chosen.command == "page":
        print(make_page(folder))
    elif chosen.command == "choose":
        record_choice(folder, chosen.winner, chosen.why)
    elif chosen.command == "council":
        hold_council(folder)
    elif chosen.command == "reveal":
        print(reveal(folder))
    elif chosen.command == "debate":
        print(debate(folder, chosen.question))


if __name__ == "__main__":
    with contextlib.suppress(KeyboardInterrupt):
        try:
            main()
        except LabError as error:
            sys.exit(f"Stopped: {error}")

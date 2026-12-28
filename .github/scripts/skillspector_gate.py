"""Scan every skill with SkillSpector and block unsafe ones.

Blocks on a High or Critical finding, on any result other than SAFE, and on a scan that did not finish.
Medium and Low findings are only shown. Reviewed false alarms live in .github/skillspector/<skill-path>.yaml.

Usage: skillspector_gate.py <skillspector binary> <SARIF file to write>
"""
import concurrent.futures
import json
import os
import pathlib
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
BASELINES = ROOT / ".github/skillspector"
BLOCKING = {"HIGH", "CRITICAL"}
KNOWN = {"LOW", "MEDIUM"} | BLOCKING
LEVELS = {"LOW": "note", "MEDIUM": "warning"}
SCORES = {"LOW": "2.0", "MEDIUM": "5.0", "HIGH": "8.0", "CRITICAL": "9.5"}


def baseline_for(skill):
    return BASELINES / (skill.as_posix().replace("/", "-") + ".yaml")


def scan(binary, skill):
    command = [binary, "scan", "--no-llm", "--fail-on-incomplete", "--format", "json"]
    if baseline_for(skill).exists():
        command += ["--baseline", str(baseline_for(skill))]
    run = subprocess.run([*command, "--", str(ROOT / skill)], capture_output=True, text=True, check=False)
    try:
        return json.loads(run.stdout)
    except json.JSONDecodeError:
        return {"error": f"no report, exit {run.returncode}: {run.stderr.strip()[-300:]}"}


def reasons_to_block(report):
    if "error" in report:
        return [report["error"]]
    reasons = []
    if report.get("execution_successful") is False or report.get("analysis_completeness", {}).get("is_complete") is not True:
        reasons.append("scan did not finish")
    recommendation = report.get("risk_assessment", {}).get("recommendation")
    if recommendation != "SAFE":
        reasons.append(f"result is {recommendation}")
    serious = sum(issue.get("severity") not in KNOWN - BLOCKING for issue in report["issues"])
    if serious:
        reasons.append(f"{serious} High or Critical")
    return reasons


def cell(text):
    return " ".join(str(text or "").split()).replace("|", "\\|").replace("`", "'")[:120]


def summary(results):
    blocked = sum(bool(reasons) for _, _, reasons in results)
    lines = [f"## SkillSpector: {blocked} of {len(results)} skills blocked", "",
             "| Skill | Gate | Score | Findings | Accepted false alarms |", "| --- | --- | ---: | ---: | ---: |"]
    for skill, report, reasons in results:
        gate = "❌ " + cell(", ".join(reasons)) if reasons else "✅"
        lines.append(f"| `{skill}` | {gate} | {report.get('risk_assessment', {}).get('score', '')} "
                     f"| {len(report.get('issues', []))} | {report.get('suppressed_count', 0)} |")
    lines += ["", "<details><summary>All open findings</summary>", "", "| Severity | Rule | Where | Matched |", "| --- | --- | --- | --- |"]
    for skill, report, _ in results:
        for issue in report.get("issues", []):
            where = issue["location"]
            lines.append(f"| {issue['severity']} | {issue['id']} {cell(issue.get('pattern'))} "
                         f"| `{skill}/{where['file']}:{where.get('start_line') or 1}` | {cell(issue.get('finding'))} |")
    return "\n".join([*lines, "", "</details>", ""])


def sarif(results):
    rules, findings = {}, []
    for skill, report, _ in results:
        for issue in report.get("issues", []):
            text = issue.get("explanation") or issue.get("pattern") or issue["id"]
            rules.setdefault(issue["id"], {"id": issue["id"], "shortDescription": {"text": issue.get("pattern") or issue["id"]},
                                           "properties": {"tags": ["security"], "security-severity": SCORES.get(issue["severity"], "9.5")}})
            findings.append({"ruleId": issue["id"], "level": LEVELS.get(issue["severity"], "error"), "message": {"text": text},
                             "locations": [{"physicalLocation": {
                                 "artifactLocation": {"uri": f"{skill}/{issue['location']['file']}"},
                                 "region": {"startLine": issue["location"].get("start_line") or 1}}}]})
    driver = {"name": "SkillSpector", "informationUri": "https://github.com/NVIDIA/SkillSpector", "rules": list(rules.values())}
    return {"$schema": "https://json.schemastore.org/sarif-2.1.0.json", "version": "2.1.0", "runs": [{"tool": {"driver": driver}, "results": findings}]}


def main():
    binary, sarif_path = sys.argv[1:]
    listed = subprocess.run(["git", "ls-files", "-z", "SKILL.md", "*/SKILL.md"], cwd=ROOT, capture_output=True, text=True, check=True).stdout
    skills = sorted(pathlib.PurePosixPath(name).parent for name in listed.split("\0") if name)
    if not skills:
        sys.exit("No SKILL.md found, so nothing was scanned.")
    unused = set(BASELINES.glob("*")) - {baseline_for(skill) for skill in skills}
    if unused:
        sys.exit(f"No skill matches these files: {sorted(path.name for path in unused)}")
    with concurrent.futures.ThreadPoolExecutor(os.cpu_count()) as pool:
        reports = list(pool.map(lambda skill: scan(binary, skill), skills))
    results = [(skill, report, reasons_to_block(report)) for skill, report in zip(skills, reports)]
    text = summary(results)
    print(text)
    if "GITHUB_STEP_SUMMARY" in os.environ:
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as page:
            page.write(text)
    pathlib.Path(sarif_path).write_text(json.dumps(sarif(results)), encoding="utf-8")
    for skill, _, reasons in results:
        if reasons:
            print(f"::error file={skill}/SKILL.md::SkillSpector blocks {skill}: {', '.join(reasons)}")
    sys.exit(any(reasons for _, _, reasons in results))


if __name__ == "__main__":
    main()

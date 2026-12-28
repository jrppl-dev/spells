"""A changed bundle needs a new version, or Claude Code skips the update. Usage: bundle_versions.py <base commit>"""
import json
import pathlib
import subprocess
import sys

MANIFESTS = (".claude-plugin/plugin.json", ".codex-plugin/plugin.json")


def main():
    # Three dots: only what this branch changed, not what the base gained meanwhile.
    changed = subprocess.run(["git", "diff", "--name-only", f"{sys.argv[1]}...HEAD"], capture_output=True, text=True, check=True).stdout.split("\n")
    failed = False
    for bundle in sorted(path for path in pathlib.Path("bundles").iterdir() if (path / MANIFESTS[0]).exists()):
        versions = {json.loads((bundle / manifest).read_text(encoding="utf-8"))["version"] for manifest in MANIFESTS}
        if len(versions) > 1:
            print(f"::error::{bundle}: the two plugin.json files have different versions: {sorted(versions)}")
            failed = True
        old = subprocess.run(["git", "show", f"{sys.argv[1]}:{bundle}/{MANIFESTS[0]}"], capture_output=True, text=True, check=False)
        if old.returncode == 0 and json.loads(old.stdout)["version"] in versions and any(name.startswith(f"{bundle}/") for name in changed):
            print(f"::error::{bundle} changed but kept its version. Raise it in both plugin.json files.")
            failed = True
    sys.exit(failed)


if __name__ == "__main__":
    main()

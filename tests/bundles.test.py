"""Run with: python3 -I tests/bundles.test.py"""
import json
import os
import pathlib
import re
import subprocess
import sys
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent
HOOK = ROOT / "bundles/gandalf/hooks/protect_secrets.py"


def denied(tool, **tool_input):
    run = subprocess.run([sys.executable, "-I", str(HOOK)], text=True, capture_output=True, check=True,
                         input=json.dumps({"tool_name": tool, "tool_input": tool_input}))
    return bool(run.stdout) and json.loads(run.stdout)["hookSpecificOutput"]["permissionDecision"] == "deny"


class ProtectSecrets(unittest.TestCase):
    def test_denies_secret_files(self):
        for path in ("/a/.env", ".env", "/a/.env.local", "/a/.env.production", "/a/.ENV", "/h/.ssh/id_ed25519",
                     "/h/.aws/credentials", "/h/.config/gh/hosts.yml"):
            with self.subTest(path):
                self.assertTrue(denied("Read", file_path=path))

    def test_denies_commands_naming_them(self):
        for command in ("cat .env", "cat ./sub/.env.local", "cat .env*", "cat .env.*", "cp .env.example .env",
                        "python3 -c \"print(open('.env').read())\"", "ls ~/.ssh", "cd ~ && cat .aws/credentials"):
            with self.subTest(command):
                self.assertTrue(denied("Bash", command=command))

    def test_allows_ordinary_work(self):
        for command in ("cat .env.example", "node -e 'console.log(process.env.HOME)'", "cat .envrc",
                        "git push origin main", "ssh-keygen -h", "ls src/environment"):
            with self.subTest(command):
                self.assertFalse(denied("Bash", command=command))
        self.assertFalse(denied("Read", file_path="/a/.env.example"))
        self.assertFalse(denied("Write", file_path="/a/README.md", content="Copy .env.example to .env"))

    def test_patches_are_checked_by_file_name_only(self):
        patch = "*** Begin Patch\n*** Update File: {}\n@@\n+Copy it to .env\n*** End Patch"
        self.assertTrue(denied("apply_patch", command=patch.format("app/.env")))
        self.assertFalse(denied("apply_patch", command=patch.format("README.md")))


class SharedRules(unittest.TestCase):
    def load(self, home):
        run = subprocess.run([sys.executable, "-I", str(ROOT / "bundles/gandalf/hooks/instructions.py"), "SessionStart"],
                             text=True, capture_output=True, check=True, env={**os.environ, "HOME": home})
        output = json.loads(run.stdout)
        return output["hookSpecificOutput"]["additionalContext"], output.get("systemMessage", "")

    def test_own_style_replaces_only_the_default_style(self):
        rules = (ROOT / "bundles/gandalf/instructions.md").read_text(encoding="utf-8")
        default = (ROOT / "bundles/gandalf/style.md").read_text(encoding="utf-8")
        with tempfile.TemporaryDirectory() as home:
            self.assertEqual(self.load(home), (f"{rules}\n{default}", ""))
            own = pathlib.Path(home) / ".config/spells/style.md"
            own.parent.mkdir(parents=True)
            own.write_text("Rhyme, até ao fim.", encoding="utf-8")
            self.assertEqual(self.load(home), (f"{rules}\nRhyme, até ao fim.", ""))
            own.write_bytes(b"\xff")
            text, warning = self.load(home)
            self.assertEqual(text, f"{rules}\n{default}")
            self.assertIn("could not read", warning)


class Catalogs(unittest.TestCase):
    def test_both_catalogs_offer_the_same_bundles(self):
        claude = json.loads((ROOT / ".claude-plugin/marketplace.json").read_text())
        codex = json.loads((ROOT / ".agents/plugins/marketplace.json").read_text())
        offered = {p["name"]: p["source"] for p in claude["plugins"]}
        self.assertEqual(offered, {p["name"]: p["source"]["path"] for p in codex["plugins"]})
        self.assertEqual((claude["name"], codex["name"]), ("spells", "spells"))
        for name, source in offered.items():
            for tool in (".claude-plugin", ".codex-plugin"):
                self.assertEqual(json.loads((ROOT / source / tool / "plugin.json").read_text())["name"], name)

    def test_no_bundle_ships_unfinished_skills(self):
        shelved = {p.parent.name for p in ROOT.glob("skills/in-progress/*/SKILL.md")}
        shipped = {p.parent.name for p in ROOT.glob("bundles/*/skills/*/SKILL.md")}
        self.assertTrue(shelved)
        self.assertEqual(shelved & shipped, set())


class SkillLinks(unittest.TestCase):
    CALL = re.compile(r"(?<![/$\w])(gandalf|frodo|galadriel):([a-z0-9-]+)")

    def test_no_skill_links_into_another_skill(self):
        for skill in ROOT.glob("bundles/*/skills/*/"):
            for page in skill.rglob("*.md"):
                if page.name == "README.md":
                    continue
                for link in re.findall(r"\]\(([^)\s#]+)", page.read_text()):
                    if ":" not in link:
                        with self.subTest(page=str(page.relative_to(ROOT)), link=link):
                            self.assertTrue((page.parent / link).resolve().is_relative_to(skill.resolve()))

    def test_skills_only_call_skills_and_agents_that_an_agent_can_start(self):
        manual = "\ndisable-model-invocation: true\n"
        callable_names = {(p.parts[-4], p.parent.name) for p in ROOT.glob("bundles/*/skills/*/SKILL.md")
                          if manual not in p.read_text().split("---\n")[1]}
        callable_names |= {(p.parts[-3], p.stem) for p in ROOT.glob("bundles/*/agents/*.md")}
        for page in ROOT.glob("bundles/*/skills/**/*.md"):
            body = page.read_text().split("---\n", 2)[-1] if page.name == "SKILL.md" else page.read_text()
            for call in self.CALL.findall(body):
                with self.subTest(page=str(page.relative_to(ROOT)), call=":".join(call)):
                    self.assertIn(call, callable_names)


class Standards(unittest.TestCase):
    def test_every_edit_names_the_principles_and_the_catalog_defines_them(self):
        principles = {
            "SOLID": ("Single Responsibility:", "Open-Closed:", "Liskov Substitution:", "Interface Segregation:", "Dependency Inversion:"),
            "DRY": ("DRY:",), "KISS": ("KISS:",), "YAGNI": ("YAGNI:",), "Law of Demeter": ("Law of Demeter:",),
            "Convention over Configuration": ("Convention over Configuration:",),
            "Composition over Inheritance": ("object composition over class inheritance",),
        }
        skills = ROOT / "bundles/frodo/skills"
        code_rules = (skills / "standards/references/senior-engineering.md").read_text().split("## Code rules\n")[1].split("\n## ")[0]
        catalog = (skills / "standards/references/design-patterns.md").read_text().split("## Principles\n")[1].split("\n## ")[0]
        rule = re.search(r"^- Principles: .+$", code_rules, re.MULTILINE)
        self.assertIsNotNone(rule)
        for name, definitions in principles.items():
            with self.subTest(name):
                self.assertIn(name, rule[0])
                for definition in definitions:
                    self.assertIn(definition, catalog)


class Docs(unittest.TestCase):
    ROW = re.compile(r"^\| \[([\w-]+)\]\(\.\./bundles/(\w+)/skills/\1/SKILL\.md\) \| (By itself|You call it|Other skills call it) \|", re.MULTILINE)
    # Skill folders are left out: borrowed ones link to files that exist only at their source
    PAGES = tuple(p for p in ROOT.rglob("*.md") if not {"skills", "node_modules"} & set(p.relative_to(ROOT).parts))

    def test_skills_page_lists_every_shipped_skill_and_how_it_starts(self):
        listed = [(bundle, name, starts) for name, bundle, starts in self.ROW.findall((ROOT / "docs/skills.md").read_text())]
        shipped = []
        for path in ROOT.glob("bundles/*/skills/*/SKILL.md"):
            header = path.read_text().split("---\n")[1]
            starts = "By itself"
            if "\ndisable-model-invocation: true\n" in header:
                starts = "You call it"
            elif "\nuser-invocable: false\n" in header:
                starts = "Other skills call it"
            shipped.append((path.parts[-4], path.parent.name, starts))
        self.assertEqual(sorted(listed), sorted(shipped))

    def test_links_between_pages_and_pictures_work(self):
        def anchors(page):
            titles = re.findall(r"^#+ (.+)$", page.read_text(), re.MULTILINE)
            return {re.sub(r"[^\w\- ]", "", title.lower()).replace(" ", "-") for title in titles}

        self.assertTrue(self.PAGES)
        for page in self.PAGES:
            text = re.sub(r"^```.*?^```", "", page.read_text(), flags=re.MULTILINE | re.DOTALL)
            for link in re.findall(r"\]\(([^)\s]+)\)|(?:src|href)=\"([^\"]+)\"", text):
                path, _, anchor = (link[0] or link[1]).partition("#")
                if ":" in path:
                    continue
                with self.subTest(page=str(page.relative_to(ROOT)), link=path + "#" + anchor):
                    target = (page.parent / path).resolve() if path else page
                    self.assertTrue(target.exists())
                    if anchor:
                        self.assertIn(anchor, anchors(target))


unittest.main()

import pathlib
import tempfile
import unittest
from unittest import mock

import lab
import review_page

OLD, NEW = lab.ALONE, "c" * 40


def session(plugins=(), loaded_files=(), servers=(), rules=True):
    start = {"subtype": "init", "plugins": [{"name": name} for name in ("cc-plugin-flag", *plugins)], "mcp_servers": list(servers)}
    hook = {"subtype": "hook_response", "output": '{"additionalContext": "rules"}' if rules else ""}
    return lab.Session([start, hook], list(loaded_files))


class CleanComparisonTest(unittest.TestCase):
    def test_accepts_only_what_was_asked_for(self):
        lab.refuse_outside_instructions(session(), set())
        lab.refuse_outside_instructions(session(plugins=lab.BUNDLES), set(lab.BUNDLES))

    def test_stops_when_something_else_loaded(self):
        for dirty in (session(loaded_files=["/home/me/CLAUDE.md"]), session(plugins=["other"]), session(servers=[{"name": "mail"}])):
            with self.subTest(dirty=dirty), self.assertRaises(lab.LabError):
                lab.refuse_outside_instructions(dirty, set())

    def test_stops_when_the_rules_of_spells_did_not_load(self):
        with self.assertRaises(lab.LabError):
            lab.refuse_outside_instructions(session(plugins=lab.BUNDLES, rules=False), set(lab.BUNDLES))

    def test_sessions_do_not_inherit_the_settings_of_this_one(self):
        with mock.patch.dict("os.environ", {"CLAUDE_CODE_EFFORT": "max", "CLAUDE_CONFIG_DIR": "/work"}):
            environment = lab.neutral_environment()
        self.assertNotIn("CLAUDE_CODE_EFFORT", environment)
        self.assertEqual(environment["CLAUDE_CONFIG_DIR"], "/work")


class RoundTest(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.folder = pathlib.Path(temporary.name)
        self.pairs = [{"A": "a0", "B": "b0"}, {"A": "a1", "B": "b1"}]
        lab.write_json(self.folder / "round.json", {"task": "feature", "model": "opus", "reviewed": True, "pairs": self.pairs})
        lab.write_json(self.folder / "key.json", {"setups": [OLD, NEW], "names": ["none", "HEAD"], "tries": {"a0": OLD, "b0": NEW, "a1": NEW, "b1": OLD}})
        for name in ("a0", "b0", "a1", "b1"):
            self.finish(name)

    def finish(self, name, passed=True):
        result = lab.try_folder(self.folder, name)
        result.mkdir(parents=True, exist_ok=True)
        (result / "code.diff").write_text("diff --git a/src/A.php b/src/A.php\n@@ -1 +1 @@\n-old\n+<b>new</b>\n")
        lab.write_json(result / "result.json", {"passed": passed, "minutes": 2, "cost_usd": 0.5, "skills": []})

    def opinions(self, number, winner):
        for member in lab.COUNCIL:
            for order in lab.ORDERS:
                file = lab.opinion_file(self.folder, number, member, order)
                file.parent.mkdir(exist_ok=True)
                file.write_text(f"Proof.\nWINNER: {'one' if order[0] == winner else 'two'}")

    def test_a_member_who_follows_the_order_votes_tie(self):
        self.opinions(0, "A")
        lab.opinion_file(self.folder, 0, "opus", ("B", "A")).write_text("WINNER: one")
        self.assertEqual(lab.vote(self.folder, 0, "opus"), lab.TIE)
        self.assertEqual(lab.verdict(self.folder, 0, self.pairs[0])[0], "A")

    def test_an_answer_without_a_winner_stops(self):
        with self.assertRaises(lab.LabError):
            lab.winner_in("Both are good.", ("A", "B"))

    def test_broken_code_loses_without_asking_the_council(self):
        self.finish("a0", passed=False)
        self.assertEqual(lab.pairs_for_the_council(self.folder), [1])
        self.assertEqual(lab.verdict(self.folder, 0, self.pairs[0]), ("B", "decided by the checks"))

    def test_names_stay_hidden_until_the_person_and_the_council_answer(self):
        with self.assertRaisesRegex(lab.LabError, "person"):
            lab.reveal(self.folder)
        lab.record_choice(self.folder, "A", "clearer")
        with self.assertRaisesRegex(lab.LabError, "council"):
            lab.reveal(self.folder)

    def test_reveal_counts_wins_by_setup_not_by_letter(self):
        self.opinions(0, "B")
        self.opinions(1, "A")
        lab.write_json(self.folder / "reviewed-pair.json", 1)
        lab.record_choice(self.folder, "B", "clearer")
        report = lab.reveal(self.folder)
        self.assertIn("**The person chose:** Claude alone, in pair 2. clearer", report)
        self.assertIn("| Spells HEAD (ccccccc) | 2 of 2 |", report)

    def test_the_choice_cannot_change(self):
        lab.record_choice(self.folder, "A", "clearer")
        with self.assertRaises(lab.LabError):
            lab.record_choice(self.folder, "B", "changed my mind")

    def test_the_page_never_says_who_wrote_the_code(self):
        page = lab.make_page(self.folder).read_text()
        self.assertIn("&lt;b&gt;new&lt;/b&gt;", page)
        for secret in ("Spells", "alone", NEW, "a0", "b1"):
            self.assertNotIn(secret, page)


class PageTest(unittest.TestCase):
    def test_counts_lines_without_the_file_header(self):
        page = review_page.render("task", {"A": "diff --git a/x b/x\n--- a/x\n+++ b/x\n@@ -1 +1 @@\n-1\n+2\n+3\n"}, {"A": True})
        self.assertIn("+2 −1", page)


class TasksTest(unittest.TestCase):
    def test_every_task_has_a_text_and_checks(self):
        tasks = [folder for folder in lab.TASKS.iterdir() if folder.is_dir()]
        self.assertEqual({folder.name for folder in tasks}, {"feature", "refactor"})
        for folder in tasks:
            self.assertTrue((folder / "task.md").read_text())
            self.assertTrue(list((folder / "checks").glob("*Test.php")))


if __name__ == "__main__":
    unittest.main()

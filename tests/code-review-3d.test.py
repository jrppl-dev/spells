"""Run with: python3 -I tests/code-review-3d.test.py. The call map tests need PHP, `review.py install-phpstan` and `review.py install-ty`."""
import http.client
import json
import os
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import unittest
from unittest import mock

sys.dont_write_bytecode = True
SCRIPTS = pathlib.Path(__file__).resolve().parent.parent / "bundles/frodo/skills/code-review-3d/scripts"
sys.path.insert(0, str(SCRIPTS))

import call_map
import ideas
import notes
import php_code
import python_code
import review
import server
import tools
from changes import ReviewError, find_base, is_private, list_changes

PHPSTAN = tools.PHPSTAN.locate(SCRIPTS.parents[4])
TY = tools.TY.locate(SCRIPTS.parents[4])
NOTE = {"file": "src/A.php", "line": 3, "method": "A::b", "original": "x", "note": "why?", "code": ""}


class TemporaryFolder(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = pathlib.Path(folder.name).resolve()

    def write(self, path, text):
        (self.root / path).parent.mkdir(parents=True, exist_ok=True)
        (self.root / path).write_text(text)

    def git(self, *arguments):
        subprocess.run(["git", "-C", str(self.root), "-c", "user.name=t", "-c", "user.email=t@example.com", *arguments], check=True, capture_output=True)

    def commit_all(self):
        self.git("add", "-A")
        self.git("commit", "-qm", "work")


class Changes(TemporaryFolder):
    def setUp(self):
        super().setUp()
        self.git("init", "-q", "-b", "main")
        self.write("a.php", "one\ntwo\nthree\nfour\n")
        self.write("old name.php", "same\n" * 9)
        self.write("gone.php", "bye\n")
        self.commit_all()
        self.git("switch", "-qc", "work")

    def changes(self):
        return {change.path: change for change in list_changes(self.root, find_base(self.root)[0])}

    def test_finds_committed_uncommitted_and_new_files(self):
        self.write("a.php", "zero\none\ntwo\nfour\n")
        self.commit_all()
        self.write("a.php", "zero\none\ntwo\nfour\nfive\n")
        self.write("new dir/é.php", "hello\n\n")
        self.git("mv", "old name.php", "new name.php")
        self.git("rm", "-q", "gone.php")
        found = self.changes()
        self.assertEqual({path: change.status for path, change in found.items()},
                         {"a.php": "Modified", "new dir/é.php": "New", "new name.php": "Renamed", "gone.php": "Deleted"})
        self.assertEqual(found["a.php"].added, {1, 5})
        self.assertEqual(found["a.php"].removed, {4: ["three"]})
        self.assertEqual(found["new dir/é.php"].added, {1, 2})
        self.assertEqual(found["new name.php"].added, set())
        self.assertEqual(found["gone.php"].removed, {1: ["bye"]})

    def test_leaves_out_later_work_on_main(self):
        self.write("b.php", "mine\n")
        self.commit_all()
        self.git("switch", "-q", "main")
        self.write("theirs.php", "theirs\n")
        self.commit_all()
        self.git("switch", "-q", "work")
        self.assertEqual(list(self.changes()), ["b.php"])

    def test_unknown_base_is_an_error(self):
        with self.assertRaises(ReviewError):
            find_base(self.root, "nothing-like-this")
        with self.assertRaises(ReviewError):
            find_base(self.root, "--output=x")

    def test_private_files_and_files_outside_are_refused(self):
        for path in (".env", "a/.env.local", "config/secrets/prod.key", "auth.json", "id_rsa", ".netrc", "home/.pgpass"):
            self.assertTrue(is_private(path), path)
        for path in (".env.example", ".gitignore", ".github/workflows/tests.yml", "src/Secretary.php", "src/Environment.php"):
            self.assertFalse(is_private(path), path)
        self.write(".env", "A=1")
        for name in (".env", "../../etc/passwd", "missing.php"):
            with self.subTest(name), self.assertRaises(ReviewError):
                review.find_file(self.root, name)


class Notes(TemporaryFolder):
    def test_a_note_is_saved_answered_and_opened_again_by_an_edit(self):
        notes.save_note(self.root, "abcdef12", {**NOTE, "status": "done", "extra": 1})
        self.assertEqual(notes.list_open_notes(self.root), [{"id": "abcdef12", **NOTE, "status": "open", "answer": ""}])
        notes.answer_note(self.root, "abcdef12", "Because.")
        self.assertEqual(notes.list_open_notes(self.root), [])
        self.assertEqual(notes.read_notes(self.root)["abcdef12"]["answer"], "Because.")
        notes.save_note(self.root, "abcdef12", NOTE)
        self.assertEqual(len(notes.list_open_notes(self.root)), 1)

    def test_refuses_what_is_not_a_note(self):
        for note_id, note in (("../../x", NOTE), ("abcdef12", []), ("abcdef12", {**NOTE, "line": "3"}), ("abcdef12", {**NOTE, "note": "x" * 30_000})):
            with self.subTest(note_id), self.assertRaises(ValueError):
                notes.save_note(self.root, note_id, note)

    def test_an_unknown_note_cannot_be_answered(self):
        with self.assertRaises(ReviewError):
            notes.answer_note(self.root, "abcdef12", "x")


    def test_a_note_deleted_while_it_is_answered_is_a_clear_error(self):
        notes.save_note(self.root, "abcdef12", NOTE)
        with mock.patch.object(notes.fcntl, "flock", lambda *_: (self.root / "notes.json").unlink()), self.assertRaises(ReviewError):
            notes.answer_note(self.root, "abcdef12", "x")


class Ideas(TemporaryFolder):
    def setUp(self):
        super().setUp()
        self.write("src/Post.php", "<?php\nclass Post\n{\n    old();\n}\n")

    def show(self, **idea):
        return ideas.show_idea(self.root, self.root, idea)

    def test_new_code_is_paired_with_the_current_lines(self):
        self.show(title="a", changes=[{"file": "src/Post.php", "from": 3, "to": 5, "code": "{\n    one();\n    two();\n}"}])
        rows = ideas.read_board(self.root)["ideas"][0]["changes"][0]["rows"]
        self.assertEqual([(row["no"], row["now"], row["new"]) for row in rows],
                         [(3, "{", "{"), (4, "    old();", "    one();"), (0, None, "    two();"), (5, "}", "}")])

    def test_a_new_file_has_only_new_lines(self):
        self.show(title="a", changes=[{"file": "src/New.php", "code": "<?php\nnew();"}])
        self.assertEqual([row["now"] for row in ideas.read_board(self.root)["ideas"][0]["changes"][0]["rows"]], [None, None])

    def test_an_idea_can_change_and_go_away_and_its_id_is_not_used_again(self):
        first = self.show(title="a", text="b")
        self.show(id=first, done=True)
        idea = ideas.read_board(self.root)["ideas"][0]
        self.assertEqual((idea["title"], idea["text"], idea["done"]), ("a", "b", True))
        ideas.hide_idea(self.root, first)
        self.assertNotEqual(self.show(title="c"), first)

    def test_refuses_what_it_cannot_show(self):
        box = {"id": "a"}
        for idea in ({}, {"title": 3}, {"title": "a", "id": 9}, {"title": "a", "other": 1}, {"title": "a", "changes": [{"file": ".env", "code": ""}]},
                     {"title": "a", "changes": [{"file": "../x.php", "code": ""}]}, {"title": "a", "changes": [{"file": "src/Post.php", "from": 4, "to": 9, "code": ""}]},
                     {"title": "a", "diagram": {"boxes": [box, box]}}, {"title": "a", "diagram": {"boxes": [box], "arrows": [{"from": "a", "to": "b"}]}},
                     {"title": "a", "diagram": {"boxes": [{**box, "at": ".env:1"}]}}, {"title": "a", "diagram": {"boxes": [{**box, "state": "odd"}]}}):
            with self.subTest(idea), self.assertRaises(ReviewError):
                self.show(**idea)
        self.assertEqual(ideas.read_board(self.root)["ideas"], [])

    def test_points_at_a_line_or_a_range_and_clears_it(self):
        for given, first, last in (("src/Post.php:3-5", 3, 5), ("src/Post.php:4", 4, 4), ("src/Post.php", 1, 1)):
            with self.subTest(given):
                stamp = ideas.go_to(self.root, self.root, given)
                self.assertEqual(ideas.read_board(self.root)["place"], {"file": "src/Post.php", "line": first, "last": last, "stamp": stamp})
        for wrong in ("src/Post.php:5-3", "src/Post.php:0-3", "../x.php:1-2"):
            with self.subTest(wrong), self.assertRaises(ReviewError):
                ideas.go_to(self.root, self.root, wrong)
        ideas.clear_place(self.root)
        self.assertIsNone(ideas.read_board(self.root)["place"])

    def test_tells_what_the_page_did_with_the_place(self):
        stamp = ideas.go_to(self.root, self.root, "src/Post.php:3-5")
        with mock.patch.object(ideas, "ANSWER_SECONDS", 0.2):
            ideas.save_looking(self.root, {"arrived": stamp - 1, "arrival": "shown"})
            self.assertIsNone(ideas.wait_for_arrival(self.root, stamp))
            ideas.save_looking(self.root, {"arrived": stamp, "arrival": "waiting"})
            self.assertEqual(ideas.wait_for_arrival(self.root, stamp), "waiting")

    def test_ideas_sent_at_the_same_time_are_all_kept(self):
        threads = [threading.Thread(target=self.show, kwargs={"title": str(number)}) for number in range(12)]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join()
        self.assertEqual({idea["id"] for idea in ideas.read_board(self.root)["ideas"]}, set(range(1, 13)))


class Server(TemporaryFolder):
    def setUp(self):
        super().setUp()
        (self.root / "data.json").write_text("{}")
        threading.Thread(target=server.serve, args=(self.root,), daemon=True).start()
        for _ in range(100):
            if server.find_running(self.root):
                break
            time.sleep(0.02)
        self.port, self.base = json.loads((self.root / "server.json").read_text())["url"].removeprefix("http://127.0.0.1:").split("/", 1)

    def ask(self, method, path, body=None, host=None):
        connection = http.client.HTTPConnection("127.0.0.1", int(self.port), timeout=3)
        connection.request(method, path, body, {"Host": host or f"127.0.0.1:{self.port}"})
        answer = connection.getresponse()
        return answer.status, answer.read()

    def test_serves_the_page_and_keeps_notes(self):
        self.assertEqual(self.ask("GET", f"/{self.base}")[0], 200)
        self.assertEqual(self.ask("PUT", f"/{self.base}notes/abcdef12", json.dumps(NOTE))[0], 200)
        self.assertIn("abcdef12", json.loads(self.ask("GET", f"/{self.base}notes")[1])["notes"])
        self.assertEqual(self.ask("DELETE", f"/{self.base}notes/abcdef12")[0], 200)
        self.assertEqual(notes.read_notes(self.root), {})

    def test_refuses_everyone_without_the_address(self):
        self.assertEqual(self.ask("GET", "/")[0], 404)
        self.assertEqual(self.ask("GET", "/wrong/data")[0], 404)
        self.assertEqual(self.ask("GET", f"/{self.base}data", host="evil.example")[0], 404)
        self.assertEqual(self.ask("PUT", "/wrong/notes/abcdef12", json.dumps(NOTE))[0], 404)
        self.assertEqual(self.ask("GET", f"/{self.base}../../data.json")[0], 404)
        self.assertEqual(self.ask("PUT", f"/{self.base}notes/abcdef12", "{not json")[0], 400)

    def test_tells_the_agent_where_the_reader_is_and_the_page_what_to_show(self):
        self.assertFalse(ideas.read_looking(self.root)["page_open"])
        self.assertEqual(self.ask("PUT", f"/{self.base}looking", json.dumps({"method": "Post::isOpen", "first": 3, "other": "x"}))[0], 200)
        self.assertEqual(ideas.read_looking(self.root), {"page_open": True, "method": "Post::isOpen", "first": 3})
        ideas.show_idea(self.root, self.root, {"title": "a"})
        self.assertEqual(json.loads(self.ask("GET", f"/{self.base}notes")[1])["ideas"][0]["title"], "a")
        self.assertEqual(self.ask("PUT", f"/{self.base}looking", "[]")[0], 400)

    def test_the_page_links_only_to_a_claude_desktop_session(self):
        for given, linked in (("local_0a1b-2c", "local_0a1b-2c"), ("", ""), ("local_a&q=x", ""), ("0a1b-2c", "")):
            with self.subTest(given), mock.patch.dict(os.environ, {"CLAUDE_CODE_HOST_SESSION_ID": given}):
                ideas.mark_agent(self.root)
                self.assertEqual(json.loads(self.ask("GET", f"/{self.base}notes")[1])["session"], linked)

    def test_looking_for_the_server_does_not_make_a_closed_page_look_open(self):
        ideas.save_looking(self.root, {"method": "Post::isOpen"})
        os.utime(self.root / "looking.json", (0, 0))
        self.assertIsNotNone(server.find_running(self.root))
        self.assertFalse(ideas.read_looking(self.root)["page_open"])

    def test_a_page_from_an_older_version_is_not_used(self):
        with mock.patch.object(server, "VERSION", "newer"):
            self.assertIsNone(server.find_running(self.root))
        self.assertIsNotNone(server.find_running(self.root))

    def test_only_this_user_can_read_the_address(self):
        self.assertEqual((self.root / "server.json").stat().st_mode & 0o077, 0)


class PagesFolder(TemporaryFolder):
    def setUp(self):
        super().setUp()
        self.git("init", "-q", "-b", "main")

    def test_pages_stay_in_the_project_and_out_of_git(self):
        root = self.root.resolve()
        page = tools.create_own_folder(root) / review.name_page(root, ["src/Book.php"])
        self.assertEqual(page, root / ".code-maps/3d-Book")
        self.write(".code-maps/3d-Book/data.json", "{}")
        self.assertEqual(review.git(root, "status", "--short", "--untracked-files=all"), "")

    def test_a_folder_that_came_with_the_project_is_refused(self):
        for name in (".code-maps", ".Code-Maps"):
            with self.subTest(name):
                self.write(f"{name}/3d-Book/notes.json", "[]")
                self.git("add", name)
                with self.assertRaisesRegex(review.ReviewError, "in Git"):
                    tools.create_own_folder(self.root)
                self.git("rm", "-rqf", name)

    def test_a_changed_phpstan_is_not_used(self):
        phpstan = tools.PHPSTAN.locate(self.root)
        self.assertFalse(tools.PHPSTAN.is_genuine(phpstan))
        self.write(phpstan.relative_to(self.root), "<?php evil();")
        self.assertFalse(tools.PHPSTAN.is_genuine(phpstan))


class BuiltPage(TemporaryFolder):
    def run_build(self, *files):
        command = [sys.executable, "-I", str(SCRIPTS / "review.py"), "build", "--project", str(self.root)]
        return subprocess.run([*command, *(part for file in files for part in ("--file", file))], check=False, capture_output=True, text=True)

    def build(self, *files):
        run = self.run_build(*files)
        self.assertEqual(run.returncode, 0, run.stderr)
        out = pathlib.Path(re.search(r"^Folder: (.+)$", run.stdout, re.MULTILINE)[1])
        self.assertEqual(out.parent, self.root.resolve() / ".code-maps")
        self.data = json.loads((out / "data.json").read_text())
        self.nodes = {node["name"]: node for node in self.data["nodes"]}
        return run.stdout

    def calls(self, name, inside=False):
        node = self.nodes[name]
        return [(node["lines"][call["line"]]["text"][call["from"]:call["until"]], [self.data["nodes"][to]["name"] for to in call["to"]])
                for call in node["calls"] if "from" in call and call.get("inside", False) == inside]

    def list_names(self, numbers):
        return [self.data["nodes"][number]["name"] for number in numbers]


class PageWithoutCode(BuiltPage):
    def test_changes_without_php_or_python_are_shown(self):
        self.git("init", "-q", "-b", "main")
        self.write("notes.txt", "one\n")
        self.commit_all()
        self.git("switch", "-qc", "work")
        self.write("notes.txt", "one\ntwo\n")
        self.build()
        self.assertTrue(self.nodes["notes.txt"]["changed"])

    def test_a_file_is_shown_without_a_branch_to_compare_with_but_not_after_a_git_error(self):
        self.git("init", "-q", "-b", "trunk")
        self.write("notes.txt", "one\n")
        self.commit_all()
        self.build("notes.txt")
        self.assertFalse(self.nodes["notes.txt"]["changed"])
        self.git("branch", "main")
        (self.root / ".git/index").write_text("broken")
        run = self.run_build("notes.txt")
        self.assertEqual(run.returncode, 1)
        self.assertIn("git diff failed", run.stderr)

    def test_a_link_to_a_private_file_is_left_out(self):
        self.git("init", "-q", "-b", "main")
        self.write("notes.txt", "one\n")
        self.write("secrets/plan.txt", "hidden words\n")
        self.commit_all()
        self.git("switch", "-qc", "work")
        self.write("notes.txt", "one\ntwo\n")
        (self.root / "plan.txt").symlink_to("secrets/plan.txt")
        (self.root / "circle.txt").symlink_to("circle.txt")
        printed = self.build()
        self.assertIn("Private files left out: plan.txt", printed)
        self.assertNotIn("hidden words", json.dumps(self.data))
        self.assertNotIn("plan.txt", self.nodes)


@unittest.skipUnless(shutil.which("php") and PHPSTAN.is_file(), "needs PHP and review.py install-phpstan")
class CallMap(BuiltPage):
    def setUp(self):
        super().setUp()
        self.git("init", "-q", "-b", "main")
        own_folder = tools.create_own_folder(self.root)
        (own_folder / "phpstan").symlink_to(PHPSTAN.parent)
        self.write("composer.json", '{"require": {"php": ">=8.1"}}')
        self.write("src/Book.php", """<?php
namespace App;
#[Entity]
class Book
{
    #[ManyToOne(targetEntity: Author::class)]
    private ?Author $author = null;

    public function pages(): int
    {
        return 1;
    }

    public function length(): int
    {
\t\t$é = 'ü'; return max($this->pages(), $this->pages());
    }
}
""")
        self.write("src/Author.php", "<?php\nnamespace App;\nclass Author {}\n")
        self.write("src/Notifier.php", "<?php\nnamespace App;\ninterface Notifier\n{\n    public function send(Book $book): void;\n}\n")
        self.write("src/Mail.php", """<?php
namespace App;
trait Logs
{
    private function log(): void
    {
    }
}
class Mail implements Notifier
{
    use Logs;

    public function send(Book $book): void
    {
        $this->log();
    }
}
""")
        self.write("src/Service.php", """<?php
namespace App;
class Service
{
    public function __construct(private Notifier $notifier)
    {
    }

    public function run($unknown): void
    {
        $book = new Book();
        $length = $book->length(...);
        $this->notifier->send(book: $book);
        $unknown->something();
        $name = 'run';
        $this->$name(1);
    }
}
""")
        self.commit_all()

    def test_a_file_shows_its_callers_callees_and_mapped_classes(self):
        self.build("src/Book.php")
        self.assertEqual(self.calls("Book::length"), [("pages", ["Book::pages"])] * 2)
        self.assertEqual(self.calls("Book"), [("Author", ["Author"])] * 2)
        self.assertEqual(self.calls("Service::run"), [("Book", ["Book"]), ("length", ["Book::length"]), ("send", ["Notifier::send"]),
                                                     ("something", []), ("$name", [])])
        self.assertEqual([call["args"] for call in self.nodes["Service::run"]["calls"]][2], ["book: $book"])
        self.assertEqual(sum(call.get("unclear", False) for call in self.nodes["Service::run"]["calls"]), 2)

    def test_an_interface_leads_to_the_classes_behind_it_and_a_trait_to_its_body(self):
        self.build("src/Service.php")
        self.assertEqual([self.data["nodes"][i]["name"] for i in self.nodes["Notifier::send"]["implementations"]], ["Mail::send"])
        self.assertEqual(self.calls("Mail::send"), [("log", ["Logs::log"])])

    def test_an_emoji_before_a_call_does_not_move_its_link(self):
        self.write("src/Emoji.php", "<?php\nnamespace App;\nclass Emoji\n{\n    public function go(Book $book): array\n    {\n        return ['\U0001f9d9', $book->pages()];\n    }\n}\n")
        self.build("src/Emoji.php")
        node = self.nodes["Emoji::go"]
        call = node["calls"][0]
        # the browser counts in UTF-16 units, where an emoji is two
        text = node["lines"][call["line"]]["text"].encode("utf-16-le")
        self.assertEqual(text[call["from"] * 2:call["until"] * 2].decode("utf-16-le"), "pages")

    def test_the_file_limit_also_holds_for_the_last_step(self):
        found = call_map.CallMap(self.root, [php_code.Php(self.root, "php", PHPSTAN, self.root / "cache")])
        with mock.patch.object(call_map, "MOST_FILES", 1):
            found.explore(["src/Service.php"], lambda code: code.list_symbols(["src/Service.php"]))
        self.assertEqual(found.read, {"src/Service.php"})
        self.assertIn("src/Book.php", found.unread)

    def test_likely_callers_are_read_first_and_the_others_are_counted(self):
        for name in ("A", "B"):     # their own pages() makes a call to that name say nothing
            self.write(f"src/{name}.php", f"<?php\nnamespace App;\nclass {name}\n{{\n    public function pages(): int {{ return 2; }}\n    public function go(): int {{ return $this->pages(); }}\n}}\n")
        self.write("src/Reader.php", "<?php\nnamespace App;\nclass Reader\n{\n    public function go(Service $service): void { $service->find()->length(); }\n}\n")
        found = call_map.CallMap(self.root, [php_code.Php(self.root, "php", PHPSTAN, self.root / "cache")])
        with mock.patch.object(call_map, "MOST_DIRECT_CALLER_FILES", 2), mock.patch.object(call_map, "LEVELS", 1):
            found.explore(["src/Book.php"], lambda code: code.list_symbols(["src/Book.php"]))
        self.assertTrue({"src/Reader.php", "src/Service.php"} <= found.read)
        self.assertEqual(found.unread, {"src/A.php", "src/B.php"})
        self.assertEqual(found.count_possible_callers()[found.languages[0], "pages"], 2)

    def test_an_unclear_call_counts_as_a_possible_caller(self):
        self.write("src/Reader.php", "<?php\nnamespace App;\nclass Reader\n{\n    public function go($book): void { $book->length(); }\n}\n")
        self.build("src/Book.php")
        self.assertEqual((self.nodes["Book::length"]["possible"], self.nodes["Book::pages"]["possible"]), (1, 0))

    def test_an_attribute_on_a_class_starts_its_invoke(self):
        self.write("src/Handler.php", "<?php\nnamespace App;\n#[AsMessageHandler]\nclass Handler\n{\n    public function __invoke(Book $book): void { $this->go(); }\n    private function go(): void {}\n}\n")
        self.build("src/Handler.php")
        self.assertEqual((self.nodes["Handler::__invoke"]["startedBy"], self.nodes["Handler::go"]["startedBy"]), (["AsMessageHandler"], []))

    def test_folders_ignored_by_git_are_not_listed(self):
        self.write(".gitignore", "/build/\n__pycache__/\n")
        self.write("build/a.txt", "a")
        self.write("src/__pycache__/a.pyc", "a")
        self.write("docs/a.txt", "a")
        self.build("src/Book.php")
        self.assertEqual(self.data["folders"], ["docs", "src"])

    def test_a_new_class_shows_the_code_of_its_methods(self):
        code = "<?php\nnamespace App;\n\nclass Shelf\n{\n    public function add(Book $book): int\n    {\n        return $book->pages();\n    }\n\n    abstract function sort(): void;\n}\n"
        self.git("switch", "-qc", "work")
        self.write("src/Shelf.php", code)
        self.build()
        shelf = self.nodes["Shelf"]
        self.assertEqual([line["text"] for line in shelf["lines"]], code.splitlines())
        self.assertEqual(shelf["lines"][shelf["top"]]["text"], "class Shelf")
        self.assertEqual(self.calls("Shelf"), [])
        self.assertEqual(self.calls("Shelf", inside=True), [("add", ["Shelf::add"]), ("pages", ["Book::pages"]), ("sort", ["Shelf::sort"])])

    def test_an_existing_class_shows_the_first_line_of_each_method(self):
        self.git("switch", "-qc", "work")
        text = (self.root / "src/Book.php").read_text()
        self.write("src/Book.php", text.replace("return 1;", "return 2;"))
        self.build()
        book = self.nodes["Book"]
        rows = [(line["text"].strip(), line.get("edited", False)) for line in book["lines"] if line.get("short")]
        self.assertEqual(rows, [("public function pages(): int", True), ("public function length(): int", False)])
        self.assertFalse(any(line.get("gap") for line in book["lines"]))
        self.assertEqual(self.calls("Book", inside=True), [("pages", ["Book::pages"]), ("length", ["Book::length"])])
        self.assertFalse(book["changed"])
        self.assertEqual(self.data["files"][0]["start"], self.data["nodes"].index(self.nodes["Book::pages"]))

    def test_changes_are_marked_and_the_project_stays_untouched(self):
        self.git("switch", "-qc", "work")
        text = (self.root / "src/Book.php").read_text()
        self.write("src/Book.php", text.replace("return 1;", "return 2;"))
        self.write("notes.txt", "hello\n")
        self.build()
        self.assertEqual([(file["path"], file["status"]) for file in self.data["files"]], [("notes.txt", "New"), ("src/Book.php", "Modified")])
        lines = self.nodes["Book::pages"]["lines"]
        self.assertEqual([line["text"].strip() for line in lines if line.get("changed")], ["return 2;"])
        self.assertEqual([line["text"].strip() for line in lines if line.get("removed")], ["return 1;"])
        self.assertFalse(self.nodes["Book::length"]["changed"])
        self.build()
        self.assertEqual([file["path"] for file in self.data["files"]], ["notes.txt", "src/Book.php"])
        status = subprocess.run(["git", "-C", str(self.root), "status", "--short"], check=False, capture_output=True, text=True).stdout
        self.assertEqual(status.split(), ["M", "src/Book.php", "??", "notes.txt"])

    def test_project_code_is_never_run(self):
        self.write("vendor/autoload.php", "<?php touch(__DIR__ . '/ran');")
        for name in ("psr4", "namespaces", "classmap"):
            self.write(f"vendor/composer/autoload_{name}.php", "<?php\ntouch(dirname(__DIR__) . '/ran');\n$baseDir = dirname(__DIR__, 2);\nreturn " + ("array(\n    'App\\\\' => array($baseDir . '/src'),\n)" if name == "psr4" else "array(\n)") + ";")
        self.write("vendor/composer/autoload_files.php", "<?php\n$vendorDir = dirname(__DIR__);\nreturn array(\n    'a' => $vendorDir . '/functions.php',\n);")
        self.write("vendor/functions.php", "<?php\ntouch(__DIR__ . '/ran');\nfunction helper(): \\App\\Book { return new \\App\\Book(); }")
        self.write("src/Loud.php", "<?php\nnamespace App;\ntouch(dirname(__DIR__) . '/vendor/ran');\nclass Loud { public function go(): void { helper()->pages(); } }")
        self.build("src/Loud.php")
        self.assertEqual(self.calls("Loud::go"), [("helper", ["helper"]), ("pages", ["Book::pages"])])
        self.assertFalse((self.root / "vendor/ran").exists())


@unittest.skipUnless(TY.is_file(), "needs review.py install-ty")
class PythonCallMap(BuiltPage):
    def setUp(self):
        super().setUp()
        self.git("init", "-q", "-b", "main")
        own_folder = tools.create_own_folder(self.root)
        (own_folder / "ty").symlink_to(TY.parent)
        self.write("shop/__init__.py", "")
        self.write("shop/book.py", '''from abc import ABC, abstractmethod


class Author:
    pass


class Book:
    author: "Author"

    def __init__(self, title, pages: int = 1) -> None:
        self.title = title

    @property
    def length(self) -> int:
        return len(self.title)

    @length.setter
    def length(self, value):
        self.title = value


class Notifier(ABC):
    @abstractmethod
    def send(self, book: Book) -> None:
        """Tells someone."""


class Mail(Notifier):
    def send(self, book):
        self.log()

    def log(self): ...
''')
        self.write("shop/service.py", '''import json
from shop.book import Book, Notifier
from shop.book import Book as Volume

LIMIT = 3


def run(notifier: Notifier, unknown):
    é = "ü"; book = Book(é, pages=LIMIT)
    notifier.send(book)
    unknown.go()
    book.length = 2
    json.dumps(f"{book.length} {tidy(book)}")
    return Volume("x")


def tidy(book):
    def inner():
        return 1

    return inner()


handlers = [run]

if __name__ == "__main__":
    run(None, None)
''')
        self.commit_all()

    def test_a_function_shows_its_callees_with_what_it_passes(self):
        self.build("shop/service.py")
        self.assertEqual(self.calls("run"), [
            ("Book", ["Book.__init__"]), ("send", ["Notifier.send"]), ("go", []), ("length", ["Book.length.setter"]), ("dumps", ["dumps"]),
            ("length", ["Book.length"]), ("tidy", ["tidy"]), ("Volume", ["Book.__init__"])])
        self.assertEqual(self.nodes["run"]["calls"][0]["args"], ["é", "pages=LIMIT"])
        self.assertEqual(self.nodes["Book.__init__"]["params"], ["title", "pages: int = 1"])
        self.assertEqual(self.calls("tidy"), [])
        self.assertTrue(self.nodes["dumps"]["library"])

    def test_a_file_shows_its_own_code_and_the_first_line_of_the_rest(self):
        self.build("shop/service.py")
        file = self.nodes["service.py"]
        self.assertEqual([line["text"] for line in file["lines"] if line.get("short")], ["def run(notifier: Notifier, unknown):", "def tidy(book):"])
        self.assertEqual(self.calls("service.py"), [("run", ["run"]), ("run", ["run"])])
        self.assertEqual(file["startedBy"], ["running the file"])
        self.assertEqual(self.data["nodes"][self.nodes["run"]["holder"]]["name"], "service.py")

    def test_a_class_shows_its_callers_types_and_implementations(self):
        self.build("shop/book.py")
        self.assertEqual(self.calls("Book"), [("Author", ["Author"])])
        self.assertEqual(self.list_names(self.nodes["Book"]["methods"]), ["Book.__init__", "Book.length", "Book.length.setter"])
        self.assertEqual(self.list_names(self.nodes["Notifier.send"]["implementations"]), ["Mail.send"])
        self.assertEqual(self.calls("Mail.send"), [("log", ["Mail.log"])])
        self.assertIn("run", self.nodes)

    def test_changes_are_marked_in_new_and_edited_files(self):
        self.git("switch", "-qc", "work")
        text = (self.root / "shop/service.py").read_text()
        self.write("shop/service.py", text.replace("return 1", "return 2").replace("def tidy", "def fold():\n    pass\n\n\ndef tidy"))
        self.write("shop/new.py", "from shop.service import tidy\n\nclass Shelf:\n    def fill(self):\n        tidy(self)\n")
        self.build()
        self.assertEqual({name for name, node in self.nodes.items() if node["changed"]}, {"fold", "tidy", "new.py", "Shelf", "Shelf.fill"})
        self.assertEqual([to for _, to in self.calls("new.py", inside=True)], [["Shelf"], ["Shelf.fill"], ["tidy"]])
        self.assertEqual(review.git(self.root, "status", "--short"), " M shop/service.py\n?? shop/new.py\n")

    def test_code_behind_a_link_to_a_private_file_is_not_shown(self):
        self.write("secrets.py", "def reveal():\n    return 'hidden words'\n")
        (self.root / "shop/plain.py").symlink_to("../secrets.py")
        self.write("shop/new.py", "from shop.plain import reveal\n\ndef go():\n    return reveal()\n")
        self.build()
        self.assertIn("go", self.nodes)
        self.assertNotIn("reveal", self.nodes)
        self.assertNotIn("hidden words", json.dumps(self.data))

    def test_scripts_without_an_ending_and_their_neighbours_are_followed(self):
        self.write("tools/run", "#!/usr/bin/env python3\nimport helper\nhelper.clean()\n")
        self.write("tools/helper.py", "def clean():\n    pass\n")
        self.build("tools/run")
        self.assertEqual(self.calls("run"), [("clean", ["clean"])])

    def test_a_file_that_is_not_valid_python_is_shown_with_a_warning(self):
        self.write("bad.py", "def broken(:\n    pass\n")
        self.assertIn("bad.py could not be read as Python", self.build("bad.py"))
        self.assertEqual(len(self.nodes["bad.py"]["lines"]), 2)

    def test_libraries_in_the_virtual_environment_are_followed_but_hidden(self):
        self.write(".venv/pyvenv.cfg", "home = /usr/bin\nversion = 3.12\n")
        self.write(".venv/lib/python3.12/site-packages/paper/__init__.py", "def fold():\n    press()\n\ndef press(): ...\n")
        self.write("app.py", "import paper\n\ndef start():\n    paper.fold()\n")
        self.build("app.py")
        self.assertEqual(self.calls("start"), [("fold", ["fold"])])
        self.assertTrue(self.nodes["fold"]["library"])
        self.assertEqual(self.calls("fold"), [("press", ["press"])])

    def test_project_code_is_never_run(self):
        self.write("trap.py", "import pathlib\npathlib.Path(__file__).with_name('ran').write_text('x')\n\ndef spring(): ...\n")
        for name in ("ast.py", "json.py", "sitecustomize.py"):
            self.write(name, "raise SystemExit('ran')\n")
        self.build("trap.py")
        self.assertFalse((self.root / "ran").exists())

    def test_ty_writes_only_in_the_project(self):
        home = self.root / "home"
        home.mkdir()
        with mock.patch.dict(os.environ, {"HOME": str(home)}):
            self.build("shop/service.py")
        self.assertEqual(list(home.iterdir()), [])


class PythonReader(TemporaryFolder):
    def read(self, text):
        self.write("a.py", text)
        return python_code.Module(self.root / "a.py", "a.py")

    def test_names_in_a_text_are_found_when_the_parser_gives_no_place(self):
        module = self.read('def go():\n    return f"{len(x)} and {tidy(x)!r:>5}"\n')
        text = {"node": module.tree.body[0].body[0].value, "at": module.position(2, 11)}
        found = module.find_in_text("tidy", text)
        self.assertEqual(module.source[found:found + 4], b"tidy")

    def test_two_functions_with_one_name_stay_apart(self):
        module = self.read("if x:\n    def go(): ...\nelse:\n    def go(): ...\n")
        self.assertEqual([symbol["name"] for symbol in module.symbols], ["a.py", "go", "go (line 4)"])


unittest.main()

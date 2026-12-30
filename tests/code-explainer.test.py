"""The code-explainer page builder: a good map becomes a page, a bad or private reference stops it."""

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

BUILD = Path(__file__).resolve().parent.parent / "bundles/frodo/skills/code-explainer/scripts/build.py"


class BuildPage(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name) / "source"
        self.out = Path(folder.name) / "out"
        self.root.mkdir()
        self.out.mkdir()
        (self.root / "recipe.py").write_text('def bake():\n    return "pizza"\n', encoding="utf-8")
        (self.root / ".env").write_text("NAME=value\n", encoding="utf-8")

    def build(self, ref):
        part = {"id": "oven", "name": "Oven", "layer": "app", "ref": ref, "does": "Bakes", "why": "Dinner", "care": "Hot"}
        content = {
            "project": "Recipes",
            "summary": "Bakes </script> pizza",
            "version": "1",
            "limits": "None",
            "tour": ["oven"],
            "layers": [{"id": "app", "name": "App"}],
            "nodes": [part],
            "edges": [],
            "flows": [],
            "changes": [],
            "risks": [],
            "quiz": [],
        }
        source = self.out / "map.json"
        source.write_text(json.dumps(content), encoding="utf-8")
        page = self.out / "index.html"
        command = [sys.executable, "-I", str(BUILD), str(source), str(self.root), str(page)]
        return subprocess.run(command, capture_output=True, text=True, check=False), page

    def test_a_good_map_becomes_a_page_with_the_code(self):
        result, page = self.build("recipe.py:1-2")
        self.assertEqual(result.returncode, 0, result.stderr)
        text = page.read_text(encoding="utf-8")
        self.assertIn("def bake()", text)
        self.assertNotIn("__DATA__", text)
        self.assertNotIn("Bakes </script>", text)

    def test_a_bad_or_private_reference_stops_the_build(self):
        for ref in ("missing.py:1", "recipe.py:1-99", ".env:1", "../out/map.json:1"):
            with self.subTest(ref=ref):
                result, page = self.build(ref)
                self.assertNotEqual(result.returncode, 0)
                self.assertFalse(page.exists())


if __name__ == "__main__":
    unittest.main()

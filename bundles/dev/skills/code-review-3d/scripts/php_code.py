"""Reads PHP with PHPStan: the classes, the methods and the calls, without running the project's code."""
import hashlib
import json
import os
import re
import shutil
import tempfile
from pathlib import Path

from changes import ReviewError, read_text
from language import Language, create_file_symbol, join_names
from programs import run_program

HERE = Path(__file__).resolve().parent
SYMFONY_START = ("symfony/http-kernel/HttpKernel.php", "symfony/http-kernel/Kernel.php",
                 "symfony/runtime/Runner/Symfony/HttpKernelRunner.php")
QUOTED = r"'((?:[^'\\]|\\.)*)'"     # a text in PHP's single quotes


class Php(Language):
    name, suffix, joiner = "php", ".php", "::"
    libraries = "Symfony and vendor"

    def __init__(self, root, php, phpstan, cache):
        super().__init__(root)
        self.php, self.phpstan, self.cache = find_php(php), phpstan, cache
        self.vendor = self.find_vendor()
        self.class_places = {kind: self.read_composer_list(kind) for kind in ("namespaces", "psr4", "classmap")}

    def find_vendor(self):
        for folder in (self.root / "vendor", *sorted(self.root.glob("*/vendor"))):
            if (folder / "composer/autoload_classmap.php").is_file():
                return folder
        return self.root / "vendor"

    def is_library(self, path):
        return "vendor" in Path(path).parts

    def fold(self, name):
        return name.lower()

    def shorten(self, name):
        return name.rsplit("\\", 1)[-1]

    def list_warnings(self):
        if (self.vendor / "composer/ClassLoader.php").is_file():
            return []
        return ["no vendor folder, so calls into libraries are unclear. Run composer install for the full map."]

    # ---------- reading ----------

    def read(self, paths):
        found = self.run_phpstan(paths)
        symbols = [symbol for file, structures in found["structures"].items() for symbol in self.list_symbols(self.relative(file), structures)]
        calls = [{**call, "file": self.relative(call["file"]), "targets": [{**target, "file": self.relative(target["file"])} for target in call["targets"]]}
                 for call in found["calls"]]
        return symbols, calls

    def list_symbols(self, path, structures):
        if read_text(self.root, path) is None:
            return
        for found in structures:
            if found["kind"] == "function":
                yield {**found, "file": path, "class": "", "abstract": False, "public": True}
                continue
            uses = [{**use, "file": self.relative(use["file"])} for use in found["uses"]]
            yield {**found, "uses": uses, "file": path, "class": found["name"], "params": [], "returns": "", "abstract": False}
            for method in found["methods"]:
                yield {**method, "kind": "method", "file": path, "class": found["name"], "holder": found["name"], "class_attributes": found["attributes"], "in_trait": found["trait"]}
        if not any(found["kind"] == "class" for found in structures):
            yield create_file_symbol(path)

    def run_phpstan(self, paths):
        # the settings keep one name per content, so PHPStan can reuse what it prepared for them
        config = json.dumps(self.make_config())
        config_file = self.cache / f"settings-{hashlib.sha256(config.encode()).hexdigest()[:16]}.neon"
        if not config_file.is_file():
            self.cache.mkdir(parents=True, exist_ok=True)
            config_file.write_text(config)
        with tempfile.TemporaryDirectory(prefix="code-review-3d-") as folder:
            output, places = Path(folder, "map.json"), Path(folder, "class-places.json")
            places.write_text(json.dumps(self.class_places))
            run = run_program(
                [self.php, str(self.phpstan), "analyse", "--no-progress", "--no-ansi", "--memory-limit=2G", "-c", str(config_file),
                 "-a", str(HERE / "phpstan/bootstrap.php"), "--", *(str(self.root / path) for path in paths)],
                cwd=folder, text=True, env=self.make_environment(places, output))
            if not output.is_file():
                raise ReviewError("PHPStan stopped before it finished:\n" + (run.stdout + run.stderr).strip()[-1500:])
            found = json.loads(output.read_text())
        found["structures"] = found["structures"] or {}
        return found

    def make_environment(self, places, output):
        """Only what PHP needs to start, because the full environment can hold secrets."""
        passed = {name: os.environ[name] for name in ("PATH", "HOME", "TMPDIR") if name in os.environ}
        return {**passed, "CODE_REVIEW_3D_CLASS_PLACES": str(places), "CODE_REVIEW_3D_OUTPUT": str(output)}

    def make_config(self):
        """PHPStan's own settings only: the project's phpstan.neon is not read, because it can load the project's code."""
        parameters = {"customRulesetUsed": True, "tmpDir": str(self.cache), "scanFiles": self.list_function_files()}
        if not (self.vendor / "composer/autoload_classmap.php").is_file():
            parameters["scanDirectories"] = [str(self.root / name) for name in ("src", "app", "lib") if (self.root / name).is_dir()]
        version = self.find_php_version()
        if version:
            parameters["phpVersion"] = version
        collectors = [{"class": f"Spells\\CodeReview3d\\{name}", "tags": ["phpstan.collector"]}
                      for name in ("CallCollector", "StructureCollector")]
        rule = {"class": "Spells\\CodeReview3d\\WriteMapRule", "tags": ["phpstan.rules.rule"]}
        return {"parameters": parameters, "services": [*collectors, rule]}

    def list_function_files(self):
        return [path for paths in self.read_composer_list("files").values() for path in paths if Path(path).is_file()]

    def read_composer_list(self, kind):
        """Composer's lists are PHP code that belongs to the project, so they are read as text and never run."""
        listing = self.vendor / f"composer/autoload_{kind}.php"
        if not listing.is_file():
            return {}
        base = {"$vendorDir": str(self.vendor), "$baseDir": str(self.vendor.parent)}
        return {unquote(name): [base[folder] + unquote(path) for folder, path in re.findall(rf"(\$vendorDir|\$baseDir) \. {QUOTED}", value)]
                for name, value in re.findall(rf"^\s*{QUOTED} => (.+)$", listing.read_text(errors="replace"), re.MULTILINE)}

    def find_php_version(self):
        try:
            wanted = json.loads((self.vendor.parent / "composer.json").read_text())["require"]["php"]
        except (OSError, ValueError, KeyError, TypeError):
            return None
        version = re.search(r"(\d+)\.(\d+)", wanted)
        running = run_program([self.php, "-r", "echo PHP_MAJOR_VERSION * 10000 + PHP_MINOR_VERSION * 100;"], text=True)
        needed = int(version[1]) * 10000 + int(version[2]) * 100 if version else 0
        return needed if needed > int(running.stdout or 0) else None

    def relative(self, file):
        try:
            return str(Path(file or "").relative_to(self.root))
        except ValueError:
            return ""

    # ---------- names ----------

    def choose_caller_word(self, symbol):
        if symbol["kind"] == "class" or symbol["name"] == "__construct":
            return "new " + self.shorten(symbol["class"])
        return self.shorten(symbol["name"])

    def choose_searches(self, symbols):
        methods, classes = set(), set()
        for symbol in symbols:
            if symbol["kind"] == "class" or symbol["name"] == "__construct":
                classes.add(self.shorten(symbol["class"]))
            elif symbol["kind"] in ("method", "function"):
                methods.add(self.shorten(symbol["name"]))
        return methods, classes

    def find_callers(self, methods, classes):
        found = []
        if methods:
            found += self.find_mentions(rf"(->|::|[^[:alnum:]_$])[[:space:]]*({join_names(methods)})[[:space:]]*\(")
        if classes:
            names = join_names(classes)
            found += self.find_mentions(rf"new[[:space:]]+[\\[:alnum:]_]*({names})([^[:alnum:]_]|$)|(^|[^[:alnum:]_])({names})::class")
        return found

    def read_names(self, text):
        created = {f"new {name}" for name in re.findall(r"\bnew\s+(?:\w*\\)*(\w+)", text)}
        return set(re.findall(r"(?<!function )\b(\w+)\s*\(", text)) | created, set(re.findall(r"\bfunction\s+&?(\w+)", text))

    def match_name(self, name):
        return re.compile(rb"\bfunction\s+&?\s*(" + re.escape(name.encode()) + rb")\s*(\(|$)", re.IGNORECASE)

    # ---------- where a request comes in ----------

    def list_starts(self, symbol):
        """An attribute on a class, such as a message handler's, starts its __invoke."""
        attributes = symbol["attributes"] + (symbol["class_attributes"] if symbol["kind"] == "method" and symbol["name"] == "__invoke" else [])
        return [text for text in attributes if re.match(r"(Route|As[A-Z]\w+)", text)]

    def is_framework(self, path):
        return "symfony/" in path

    def list_start_files(self, symbols):
        if not any(self.is_controller(symbol) for symbol in symbols):
            return []
        return [str((self.vendor / path).relative_to(self.root)) for path in SYMFONY_START]

    def is_controller(self, symbol):
        if symbol["kind"] != "method" or not symbol["public"] or self.is_library(symbol["file"]):
            return False
        return any(attribute.startswith("Route") for attribute in symbol["attributes"]) or (
            symbol["name"] == "__invoke" and any(attribute.startswith("Route") for attribute in symbol["class_attributes"]))

    def link_start(self, call_map):
        """How a request reaches a controller. Symfony goes through an interface and a variable, which reading alone cannot follow."""
        symfony = {i.rsplit("\\", 1)[-1]: i for i in call_map.symbols if "symfony/http-kernel/" in i or "symfony/runtime/" in i}
        controllers = [i for i, symbol in call_map.symbols.items() if self.is_controller(symbol)]
        steps = (("HttpKernelRunner::run", b"handle", [symfony.get("Kernel::handle")]),
                 ("Kernel::handle", b"handle", [symfony.get("HttpKernel::handle")]),
                 ("HttpKernel::handleRaw", b"$controller", controllers))
        for owner, name, targets in steps:
            if owner not in symfony or not all(targets):
                continue
            raw = (self.root / call_map.symbols[symfony[owner]]["file"]).read_bytes()
            for link in call_map.links[symfony[owner]]:
                if raw[link["start"]:link["end"]] == name:
                    link["to"] = targets


def find_php(wanted):
    php = shutil.which(wanted)
    if not php:
        raise ReviewError(f"PHP is not on this computer ({wanted}). It must be here, not only in Docker, to find the calls.")
    return php


def unquote(text):
    return re.sub(r"\\([\\'])", r"\1", text)

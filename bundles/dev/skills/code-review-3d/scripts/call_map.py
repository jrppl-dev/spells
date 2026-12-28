"""Builds the call map around some files: PHPStan finds the calls, a text search finds the files that may hold callers."""
import hashlib
import json
import os
import re
import tempfile
from collections import Counter, defaultdict
from pathlib import Path

from changes import ReviewError, find_mentions, is_private, read_text
from programs import run_program

HERE = Path(__file__).resolve().parent
LEVELS = 5            # how far from the starting code callers and callees are followed
MOST_DIRECT_CALLER_FILES = 600   # files that may call the starting code
MOST_CALLER_FILES = 250          # the same for each step further out
MOST_FILES = 1000
MOST_LIBRARY_FILES = 150
SYMFONY_START = ("symfony/http-kernel/HttpKernel.php", "symfony/http-kernel/Kernel.php",
                 "symfony/runtime/Runner/Symfony/HttpKernelRunner.php")

QUOTED = r"'((?:[^'\\]|\\.)*)'"     # a text in PHP's single quotes


class CallMap:
    """Symbols (methods, functions, classes, plain files) and the calls between them."""

    def __init__(self, root, php, phpstan, cache):
        self.root, self.php, self.phpstan, self.cache = root, php, phpstan, cache
        self.read = set()       # files PHPStan has seen
        self.symbols = {}       # id -> symbol
        self.by_file = defaultdict(list)
        self.classes = {}       # class name -> id
        self.calls = {}         # (file, start) -> call
        self.unread = set()     # files left out, to keep it quick
        self.names = {}         # file -> the names it calls and the methods it declares
        self.searched = set()
        self.entrances = set()
        self.starts = []
        self.vendor = self.find_vendor()
        self.class_places = {kind: self.read_composer_list(kind) for kind in ("namespaces", "psr4", "classmap")}

    def find_vendor(self):
        for folder in (self.root / "vendor", *sorted(self.root.glob("*/vendor"))):
            if (folder / "composer/autoload_classmap.php").is_file():
                return folder
        return self.root / "vendor"

    def is_library(self, path):
        return "vendor" in Path(path).parts

    # ---------- reading ----------

    def read_files(self, paths):
        new = [path for path in dict.fromkeys(paths) if path not in self.read and not is_private(path)
               and path.endswith(".php") and (self.root / path).is_file()]
        if not new:
            return
        self.read.update(new)
        found = self.run_phpstan(new)
        for file, structures in found["structures"].items():
            self.add_symbols(self.relative(file), structures)
        for call in found["calls"]:
            path = self.relative(call["file"] or "")
            if path in self.read:
                self.calls.setdefault((path, call["start"]), {**call, "file": path})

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
            return str(Path(file).relative_to(self.root))
        except ValueError:
            return ""

    # ---------- symbols ----------

    def add_symbols(self, path, structures):
        text = read_text(self.root, path)
        if text is None:
            return
        for found in structures:
            if found["kind"] == "function":
                self.add_symbol({**found, "file": path, "class": "", "abstract": False, "public": True})
                continue
            class_id = self.add_symbol({**found, "file": path, "class": found["name"], "params": [], "returns": "", "abstract": False})
            self.classes[found["name"].lower()] = class_id
            for method in found["methods"]:
                self.add_symbol({**method, "kind": "method", "file": path, "class": found["name"],
                                 "class_attributes": found["attributes"], "in_trait": found["trait"]})
        if not any(found["kind"] == "class" for found in structures):
            self.add_file(path)

    def add_symbol(self, symbol):
        name = symbol["name"] if symbol["kind"] != "method" else f"{symbol['class']}::{symbol['name']}"
        symbol["id"] = f"{symbol['file']}#{name}"
        if symbol["id"] not in self.by_file[symbol["file"]]:
            self.by_file[symbol["file"]].append(symbol["id"])
        self.symbols[symbol["id"]] = symbol
        return symbol["id"]

    def add_file(self, path):
        """A file without classes: a script, a template, a configuration file."""
        return self.add_symbol({"kind": "file", "name": path.rsplit("/", 1)[-1], "file": path, "class": "", "first": 1, "last": 10**9,
                                "params": [], "returns": "", "attributes": [], "abstract": False})

    def find_owner(self, path, line):
        """The innermost symbol that holds a line: its method, else its class, else the file."""
        holders = [self.symbols[i] for i in self.by_file[path] if self.symbols[i]["first"] <= line <= self.symbols[i]["last"]]
        order = {"method": 0, "function": 0, "class": 1, "file": 2}
        return min(holders, key=lambda s: (order[s["kind"]], s["last"] - s["first"]))["id"] if holders else None

    def find_target(self, target):
        """The id of what a call reaches. Code that was not read gets an entry with its names and types only."""
        path = self.relative(target["file"] or "")
        if not target["method"]:
            known = self.classes.get(target["class"].lower())
        else:
            known = next((i for i in self.by_file.get(path, ()) if self.symbols[i]["kind"] in ("method", "function")
                          and self.symbols[i]["name"].lower() == target["method"].lower()
                          and (self.symbols[i]["class"].lower() == target["class"].lower() or not target["class"])), None)
            # a method that comes from a trait stands in the trait's file, under the trait's name
            known = known or next((i for i in self.by_file.get(path, ()) if self.symbols[i]["kind"] == "method"
                                   and self.symbols[i]["name"].lower() == target["method"].lower() and self.symbols[i]["in_trait"]), None)
        if known:
            return known
        name = "::".join(part for part in (target["class"], target["method"]) if part)
        stub = f"{path or 'php'}#{name}"
        self.symbols.setdefault(stub, {"id": stub, "kind": "stub", "name": target["method"] or target["class"], "class": target["class"], "file": path,
                                       "params": target["params"], "returns": target["returns"], "attributes": [], "abstract": target["abstract"]})
        return stub

    # ---------- links ----------

    def link(self):
        """Who calls whom, after the latest files were read."""
        self.symbols = {i: s for i, s in self.symbols.items() if s["kind"] != "stub"}
        self.links = defaultdict(list)     # id -> [{start, end, args, to: [ids]}], in the order they are written
        self.unclear = set()               # (file, name) of calls that lead nowhere
        texts = {}
        for (path, start), call in sorted(self.calls.items()):
            if path not in texts:
                texts[path] = (self.root / path).read_bytes()
            owner = self.find_owner(path, texts[path].count(b"\n", 0, start) + 1)
            if owner:
                to = list(dict.fromkeys(self.find_target(target) for target in call["targets"]))
                if not to and not self.is_library(path):
                    self.unclear.add((path, texts[path][start:call["end"]].decode(errors="replace")))
                self.links[owner].append({"start": start, "end": call["end"], "args": call["args"], "to": to})
        for class_id in list(self.classes.values()):
            for use in self.symbols[class_id]["uses"]:
                path = self.relative(use["file"] or "")
                if not path or self.is_library(path):
                    continue
                used = self.find_target({"class": use["name"], "method": "", "file": use["file"], "params": [], "returns": "", "abstract": False})
                if used != class_id:
                    self.links[class_id].append({"start": use["start"], "end": use["end"], "args": [], "to": [used], "mapped": True})
        self.link_implementations()
        self.link_symfony_start()
        self.callers = defaultdict(set)
        for owner, links in self.links.items():
            for link in links:
                for to in link["to"]:
                    self.callers[to].add(owner)

    def link_implementations(self):
        self.implementations = defaultdict(list)
        for class_id in self.classes.values():
            for method_id in self.list_methods(class_id):
                method = self.symbols[method_id]
                if method["abstract"]:
                    continue
                for parent in self.list_ancestors(self.symbols[class_id]):
                    declared = f"{parent['file']}#{parent['name']}::{method['name']}"
                    if self.symbols.get(declared, {}).get("abstract"):
                        self.implementations[declared].append(method_id)
        for declared, methods in self.implementations.items():
            self.links[declared].append({"start": -1, "end": -1, "args": [], "to": methods, "implements": True})

    def list_ancestors(self, symbol, seen=()):
        for name in symbol["parents"]:
            parent = self.symbols.get(self.classes.get(name.lower()))
            if parent and parent["id"] not in seen:
                yield parent
                yield from self.list_ancestors(parent, (*seen, parent["id"]))

    def list_methods(self, class_id):
        symbol = self.symbols[class_id]
        return [i for i in self.by_file[symbol["file"]] if self.symbols[i]["kind"] == "method" and self.symbols[i]["class"] == symbol["name"]]

    def is_controller(self, symbol):
        if symbol["kind"] != "method" or not symbol["public"] or self.is_library(symbol["file"]):
            return False
        return any(attribute.startswith("Route") for attribute in symbol["attributes"]) or (
            symbol["name"] == "__invoke" and any(attribute.startswith("Route") for attribute in symbol["class_attributes"]))

    def link_symfony_start(self):
        """How a request reaches a controller. Symfony goes through an interface and a variable, which reading alone cannot follow."""
        symfony = {i.rsplit("\\", 1)[-1]: i for i in self.symbols if "symfony/http-kernel/" in i or "symfony/runtime/" in i}
        controllers = [i for i, symbol in self.symbols.items() if self.is_controller(symbol)]
        steps = (("HttpKernelRunner::run", b"handle", [symfony.get("Kernel::handle")]),
                 ("Kernel::handle", b"handle", [symfony.get("HttpKernel::handle")]),
                 ("HttpKernel::handleRaw", b"$controller", controllers))
        for owner, name, targets in steps:
            if owner not in symfony or not all(targets):
                continue
            raw = (self.root / self.symbols[symfony[owner]]["file"]).read_bytes()
            for link in self.links[symfony[owner]]:
                if raw[link["start"]:link["end"]] == name:
                    link["to"] = targets

    # ---------- following calls ----------

    def explore(self, files, choose_starts):
        """Reads outwards from the starting files, level by level, until nothing new is near."""
        self.read_files(files)
        self.link()
        self.starts = choose_starts(self)
        for level in range(LEVELS):
            most_callers = MOST_CALLER_FILES if level else MOST_DIRECT_CALLER_FILES
            before = len(self.read)
            above, below = self.list_above(), self.list_below()
            wanted = [file for i in above | below for file in self.list_called_files(i) if not self.is_library(file)]
            wanted += self.find_caller_files(above, most_callers) + self.find_implementing_files(above | below)
            new = [path for path in dict.fromkeys(wanted) if path not in self.read]
            room = max(MOST_FILES - len(self.read), 0)
            self.unread.update(new[room:])
            self.read_files(new[:room])
            if len(self.read) == before:
                break
            self.link()
        self.read_edges()

    def count_unread(self):
        return len(self.unread - self.read)

    def list_symbols(self, paths):
        return [i for path in paths for i in self.by_file[path]]

    def list_below(self):
        """The starting code and all project code it leads to."""
        return self.follow(lambda i: [to for link in self.links[i] if not link.get("mapped") or i in self.starts for to in link["to"]])

    def list_above(self):
        """The starting code and all project code that leads to it."""
        return self.follow(lambda i: self.callers[i])

    def follow(self, list_neighbours):
        seen, queue = set(self.starts), list(self.starts)
        while queue:
            for other in list_neighbours(queue.pop()):
                if other not in seen and not self.is_library(self.symbols[other]["file"]):
                    seen.add(other)
                    queue.append(other)
        return seen

    def list_near(self):
        """All of that, what the callers call besides, and the methods of the classes among them."""
        above = self.list_above()
        beside = {to for i in above for link in self.links[i] if not link.get("mapped") for to in link["to"]
                  if not self.is_library(self.symbols[to]["file"])}
        near = above | beside | self.list_below()
        return near | {method for i in near if self.symbols[i]["kind"] == "class" for method in self.list_methods(i)}

    def list_called_files(self, symbol_id):
        return [self.symbols[to]["file"] for link in self.links[symbol_id] for to in link["to"] if self.symbols[to]["file"]]

    def find_caller_files(self, above, most):
        methods, classes = set(), set()
        for symbol in (self.symbols[i] for i in above):
            short_class = symbol["class"].rsplit("\\", 1)[-1]
            if symbol["kind"] == "class" or symbol["name"] == "__construct":
                classes.add(short_class)
            elif symbol["kind"] in ("method", "function"):
                methods.add(symbol["name"].rsplit("\\", 1)[-1])
        methods, classes = methods - self.searched, classes - self.searched
        self.searched |= methods | classes
        found = []
        if methods:
            found += find_mentions(self.root, rf"(->|::|[^[:alnum:]_$])[[:space:]]*({join_names(methods)})[[:space:]]*\(")
        if classes:
            names = join_names(classes)
            found += find_mentions(self.root, rf"new[[:space:]]+[\\[:alnum:]_]*({names})([^[:alnum:]_]|$)|(^|[^[:alnum:]_])({names})::class")
        found = [path for path in dict.fromkeys(found) if path not in self.read and not self.is_library(path)]
        ranked = self.rank_callers(found, methods, set(self.find_files_naming(self.symbols[i]["class"] for i in above)))
        self.unread.update(ranked[most:])
        return ranked[:most]

    def rank_callers(self, paths, methods, named):
        """The likely callers first: files that name the class, or use a method name that only one place declares. Then the rarest names."""
        used = {path: self.read_names(path)[0] & methods for path in paths}
        declared = Counter(name for path in paths for name in self.read_names(path)[1])
        declared.update(symbol["name"] for symbol in self.symbols.values() if symbol["kind"] == "method" and not self.is_library(symbol["file"]))
        spread = Counter(name for names in used.values() for name in names)

        def judge(path):
            likely = path in named or any(declared[name] <= 1 for name in used[path])
            return not likely, min((spread[name] for name in used[path]), default=0), path

        return sorted(paths, key=judge)

    def read_names(self, path):
        if path not in self.names:
            text = read_text(self.root, path) or ""
            created = {f"new {name}" for name in re.findall(r"\bnew\s+(?:\w*\\)*(\w+)", text)}
            self.names[path] = set(re.findall(r"(?<!function )\b(\w+)\s*\(", text)) | created, set(re.findall(r"\bfunction\s+&?(\w+)", text))
        return self.names[path]

    def count_possible_callers(self):
        """Name -> files that use it and are not on the page as callers: they were not read, or what they call is not clear."""
        files = defaultdict(set)
        for path in find_mentions(self.root, r"\("):
            if path not in self.read and not self.is_library(path):
                for name in self.read_names(path)[0]:
                    files[name].add(path)
        for path, name in self.unclear:
            files[name].add(path)
        return Counter({name: len(paths) for name, paths in files.items()})

    def find_implementing_files(self, near):
        return self.find_files_naming(self.symbols[i]["class"] for i in near if self.symbols[i]["abstract"])

    def find_files_naming(self, classes):
        names = {name.rsplit("\\", 1)[-1] for name in classes if name}
        if not names:
            return []
        return [path for path in find_mentions(self.root, rf"(^|[^[:alnum:]_])({join_names(names)})([^[:alnum:]_]|$)") if not self.is_library(path)]

    def read_edges(self):
        """The code one call further than what was followed: the project's, the library's, and the way in from Symfony."""
        near = self.list_near()
        called = list(dict.fromkeys(file for i in near for file in self.list_called_files(i)))
        library = [file for file in called if self.is_library(file)][:MOST_LIBRARY_FILES]
        new = [file for file in called if not self.is_library(file) and file not in self.read]
        room = max(MOST_FILES - len(self.read), 0)
        self.unread.update(new[room:])
        library += new[:room]
        if any(self.is_controller(self.symbols[i]) for i in near):
            library += [str((self.vendor / path).relative_to(self.root)) for path in SYMFONY_START]
        self.read_files(library)
        self.link()

    def list_reached(self, also):
        """What the page shows: the project code near the start, the library code it calls, and Symfony's way in."""
        near = self.list_near() | also
        reached = near | {to for i in near for link in self.links[i] for to in link["to"]}
        library = [i for i in reached if self.is_library(self.symbols[i]["file"])]
        reached |= {to for i in library for link in self.links[i] for to in link["to"]}
        queue = [i for i in near if self.is_controller(self.symbols[i])]
        while queue:
            for caller in self.callers[queue.pop()]:
                hidden = caller not in reached or caller in library
                if hidden and "symfony/" in self.symbols[caller]["file"] and caller not in self.entrances:
                    self.entrances.add(caller)
                    queue.append(caller)
        return reached | self.entrances


def unquote(text):
    return re.sub(r"\\([\\'])", r"\1", text)


def join_names(names):
    return "|".join(sorted(map(re.escape, names)))

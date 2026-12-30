"""Builds the call map around some files: each language finds its own calls, a text search finds the files that may hold callers."""
from collections import Counter, defaultdict

from changes import leads_to_private, read_text
from language import PlainFile

LEVELS = 5            # how far from the starting code callers and callees are followed
MOST_DIRECT_CALLER_FILES = 600   # files that may call the starting code
MOST_CALLER_FILES = 250          # the same for each step further out
MOST_FILES = 1000
MOST_LIBRARY_FILES = 150
CONTAINERS = ("class", "module")
PLAIN_FILE = PlainFile()


class CallMap:
    """Symbols (methods, functions, classes, plain files) and the calls between them."""

    def __init__(self, root, languages):
        self.root = root
        self.languages = languages
        self.owners = {}        # path -> its language
        self.read = set()
        self.symbols = {}       # id -> symbol
        self.by_file = defaultdict(list)
        self.classes = {}       # class name -> id
        self.calls = {}         # (file, start) -> call
        self.unread = set()     # files left out, to keep it quick
        self.names = {}         # file -> the names it calls and the methods it declares
        self.searched = set()
        self.entrances = set()
        self.starts = []
        self.links, self.callers, self.unclear = defaultdict(list), defaultdict(set), set()

    def language_of(self, path):
        if path not in self.owners:
            self.owners[path] = next((language for language in self.languages if language.owns(self.root, path)), PLAIN_FILE)
        return self.owners[path]

    def is_library(self, path):
        return self.language_of(path).is_library(path)

    # ---------- reading ----------

    def read_files(self, paths):
        new = [path for path in dict.fromkeys(paths) if path not in self.read and not leads_to_private(self.root, path)
               and self.language_of(path).can_read and (self.root / path).is_file()]
        self.read.update(new)
        for language in self.languages:
            own = [path for path in new if self.language_of(path) is language]
            if not own:
                continue
            symbols, calls = language.read(own)
            for symbol in symbols:
                self.add_symbol(symbol)
            for call in calls:
                if call["file"] in self.read:
                    self.calls.setdefault((call["file"], call["start"]), call)

    # ---------- symbols ----------

    def add_symbol(self, symbol):
        name = symbol["name"] if symbol["kind"] != "method" else f"{symbol['class']}::{symbol['name']}"
        symbol["id"] = f"{symbol['file']}#{name}"
        symbol["language"] = self.language_of(symbol["file"])
        if symbol["kind"] == "class":
            self.classes[symbol["language"].fold(symbol["name"])] = symbol["id"]
        if symbol["id"] not in self.by_file[symbol["file"]]:
            self.by_file[symbol["file"]].append(symbol["id"])
        self.symbols[symbol["id"]] = symbol
        return symbol["id"]

    def find_owner(self, path, line):
        """The innermost symbol that holds a line: its method, else its class, else the file."""
        holders = [self.symbols[i] for i in self.by_file[path] if self.symbols[i]["first"] <= line <= self.symbols[i]["last"]]
        order = {"method": 0, "function": 0, "class": 1, "module": 2, "file": 2}
        return min(holders, key=lambda s: (order[s["kind"]], s["last"] - s["first"]))["id"] if holders else None

    def find_target(self, target, language):
        """The id of what a call reaches. Code that was not read gets an entry with its names and types only."""
        path = target["file"]
        if not target["method"]:
            known = self.classes.get(language.fold(target["class"]))
        else:
            known = next((i for i in self.by_file.get(path, ()) if self.symbols[i]["kind"] in ("method", "function")
                          and language.fold(self.symbols[i]["name"]) == language.fold(target["method"])
                          and language.fold(self.symbols[i]["class"]) == language.fold(target["class"])), None)
            # a method that comes from a trait stands in the trait's file, under the trait's name
            known = known or next((i for i in self.by_file.get(path, ()) if self.symbols[i]["kind"] == "method"
                                   and language.fold(self.symbols[i]["name"]) == language.fold(target["method"]) and self.symbols[i]["in_trait"]), None)
        if known:
            return known
        name = "::".join(part for part in (target["class"], target["method"]) if part)
        stub = f"{path or language.name}#{name}"
        self.symbols.setdefault(stub, {"id": stub, "kind": "stub", "language": language, "name": target["method"] or target["class"], "class": target["class"], "file": path,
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
                to = list(dict.fromkeys(self.find_target(target, self.language_of(path)) for target in call["targets"]))
                if not to and not self.is_library(path):
                    self.unclear.add((path, texts[path][start:call["end"]].decode(errors="replace")))
                self.links[owner].append({"start": start, "end": call["end"], "args": call["args"], "to": to, "named": call.get("named", False)})
        for class_id in list(self.classes.values()):
            for use in self.symbols[class_id]["uses"]:
                if not use["file"] or self.is_library(use["file"]):
                    continue
                target = {"class": use["name"], "method": "", "file": use["file"], "params": [], "returns": "", "abstract": False}
                used = self.find_target(target, self.symbols[class_id]["language"])
                if used != class_id:
                    self.links[class_id].append({"start": use["start"], "end": use["end"], "args": [], "to": [used], "mapped": True})
        self.link_implementations()
        for language in self.languages:
            language.link_start(self)
        self.callers = defaultdict(set)
        for owner, links in self.links.items():
            for link in links:
                for to in link["to"]:
                    self.callers[to].add(owner)

    def link_implementations(self):
        self.implementations = defaultdict(list)
        for class_id in self.classes.values():
            for method_id in self.list_members(class_id):
                method = self.symbols[method_id]
                if method["abstract"] or method["kind"] != "method":
                    continue
                for parent in self.list_ancestors(self.symbols[class_id]):
                    declared = f"{parent['file']}#{parent['name']}::{method['name']}"
                    if self.symbols.get(declared, {}).get("abstract"):
                        self.implementations[declared].append(method_id)
        for declared, methods in self.implementations.items():
            self.links[declared].append({"start": -1, "end": -1, "args": [], "to": methods, "implements": True})

    def list_ancestors(self, symbol, seen=()):
        for name in symbol["parents"]:
            parent = self.symbols.get(self.classes.get(symbol["language"].fold(name)))
            if parent and parent["id"] not in seen:
                yield parent
                yield from self.list_ancestors(parent, (*seen, parent["id"]))

    def list_members(self, symbol_id):
        """The methods of a class, or the functions and classes of a module."""
        symbol = self.symbols[symbol_id]
        if symbol["kind"] not in CONTAINERS:
            return []
        return [i for i in self.by_file[symbol["file"]] if self.symbols[i].get("holder") == symbol["name"]]

    def list_all_members(self, symbol_id):
        return [i for member in self.list_members(symbol_id) for i in (member, *self.list_all_members(member))]

    def find_holder(self, symbol):
        """The class of a method, or the module of a function."""
        return f"{symbol['file']}#{symbol['holder']}" if symbol.get("holder") else None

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
        return near | {member for i in near if self.symbols[i]["kind"] == "class" or i in self.starts for member in self.list_all_members(i)}

    def list_called_files(self, symbol_id):
        return [self.symbols[to]["file"] for link in self.links[symbol_id] for to in link["to"] if self.symbols[to]["file"]]

    def find_caller_files(self, above, most):
        methods, found = set(), []
        for language in self.languages:
            words, classes = language.choose_searches([self.symbols[i] for i in above if self.symbols[i]["language"] is language])
            words, classes = ({name for name in names if (language, name) not in self.searched} for names in (words, classes))
            self.searched |= {(language, name) for name in words | classes}
            methods |= words
            found += language.find_callers(words, classes)
        found = [path for path in dict.fromkeys(found) if path not in self.read and not self.is_library(path)]
        ranked = self.rank_callers(found, methods, set(self.find_files_naming(above)))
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
            self.names[path] = self.language_of(path).read_names(read_text(self.root, path) or "")
        return self.names[path]

    def count_possible_callers(self):
        """Name -> files that use it and are not on the page as callers: they were not read, or what they call is not clear."""
        files = defaultdict(set)
        for language in self.languages:
            for path in language.find_mentions(r"\("):
                if path not in self.read and not self.is_library(path):
                    for name in self.read_names(path)[0]:
                        files[language, name].add(path)
        for path, name in self.unclear:
            files[self.language_of(path), name].add(path)
        return Counter({name: len(paths) for name, paths in files.items()})

    def find_implementing_files(self, near):
        return self.find_files_naming(i for i in near if self.symbols[i]["abstract"])

    def find_files_naming(self, symbol_ids):
        """Files that name the classes these symbols belong to."""
        names = defaultdict(set)
        for symbol in (self.symbols[i] for i in symbol_ids):
            if symbol["class"]:
                names[symbol["language"]].add(symbol["language"].choose_class_word(symbol))
        return [path for language, classes in names.items() for path in language.find_words(classes) if not self.is_library(path)]

    def read_edges(self):
        """The code one call further than what was followed: the project's, the library's, and the way in from Symfony."""
        near = self.list_near()
        called = list(dict.fromkeys(file for i in near for file in self.list_called_files(i)))
        library = [file for file in called if self.is_library(file)][:MOST_LIBRARY_FILES]
        new = [file for file in called if not self.is_library(file) and file not in self.read]
        room = max(MOST_FILES - len(self.read), 0)
        self.unread.update(new[room:])
        library += new[:room]
        starts = [file for language in self.languages for file in language.list_start_files([self.symbols[i] for i in near])]
        self.read_files(library + starts)
        self.link()

    def list_reached(self, also):
        """What the page shows: the project code near the start, the library code it calls, and the framework's way in."""
        near = self.list_near() | also
        reached = near | {to for i in near for link in self.links[i] for to in link["to"]}
        library = [i for i in reached if self.is_library(self.symbols[i]["file"])]
        reached |= {to for i in library for link in self.links[i] for to in link["to"]}
        queue = [i for i in near if self.symbols[i]["language"].is_controller(self.symbols[i])]
        while queue:
            for caller in self.callers[queue.pop()]:
                hidden = caller not in reached or caller in library
                if hidden and self.symbols[caller]["language"].is_framework(self.symbols[caller]["file"]) and caller not in self.entrances:
                    self.entrances.add(caller)
                    queue.append(caller)
        return reached | self.entrances

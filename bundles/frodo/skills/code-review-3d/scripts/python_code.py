"""Reads Python: its own parser finds the classes, functions and calls, and ty finds what each call reaches. Nothing is run."""
import ast
import builtins
import os
import re
import warnings
from bisect import bisect_right
from pathlib import Path

from changes import LARGEST_FILE, is_private, list_files
from language import Language, create_file_symbol
from tools import OWN_FOLDER
from type_server import TypeServer

FUNCTIONS = (ast.FunctionDef, ast.AsyncFunctionDef)
PROJECT_MARKS = ("*__init__.py", "*pyproject.toml", "*setup.py")
DEFINITIONS = (*FUNCTIONS, ast.ClassDef)
WORD_END = rb")(?![\w\x80-\xff])"
STARTS = re.compile(r"(\w+\.)*(route|get|post|put|patch|delete|websocket|api_route|api_view|action|command|group|callback|task|shared_task|"
                    r"periodic_task|scheduled_job|receiver|listener|on_event|event|fixture|errorhandler|exception_handler|middleware|"
                    r"before_request|after_request|context_processor|register|hookimpl|tool)\b")


class Python(Language):
    name, suffix = "python", ".py"

    def __init__(self, root, ty):
        super().__init__(root)
        self.ty, self.server, self.environment = ty, None, None
        self.modules = {}
        self.unreadable = []

    @classmethod
    def owns(cls, root, path):
        return path.endswith(cls.suffix) or "." not in path.rsplit("/", 1)[-1] and is_python_script(root / path)

    def is_library(self, path):
        folders = path.split("/")[:-1]
        return "site-packages" in folders or "dist-packages" in folders

    def list_warnings(self):
        found = [f"{path} could not be read as Python, so its calls are missing: {reason}" for path, reason in self.unreadable]
        if self.server and not self.environment:
            found.append("no virtual environment (.venv) in the project, so calls into installed libraries are unclear.")
        return found

    # ---------- reading ----------

    def read(self, paths):
        modules = [self.open_module(self.root / path, path) for path in paths]
        sites = [site for module in modules for site in module.list_sites(not self.is_library(module.path))]
        if sites and not self.server:
            self.environment = find_environment(self.root, paths)
            self.server = TypeServer(self.ty, self.root, self.environment, list_import_folders(self.root, paths))
        places = [(site["file"], site["line"], site["column"]) for site in sites]
        calls = []
        for site, found in zip(sites, self.server.find_definitions(places) if sites else []):
            self.resolve(site, found, calls)
        return [symbol for module in modules for symbol in module.symbols], calls

    def resolve(self, site, places, calls):
        definitions = [self.find_definition(place) for place in places]
        targets = [found for found in definitions if found and (found["kind"] == "nested" or found["method"].endswith(".setter") == (site["kind"] == "write"))]
        if site["kind"] == "use":
            for target in targets:
                if target["kind"] == "class":
                    site["owner"]["uses"].append({"name": target["class"], "file": target["file"], "start": site["start"], "end": site["end"]})
                    if site["base"]:
                        site["owner"]["parents"].append(target["class"])
            return
        if site["kind"] == "call":
            if any(target["kind"] == "nested" for target in targets):
                return
            targets = [target.get("constructor") or target for target in targets]
        else:
            targets = [target for target in targets if target["kind"] in ("function", "class") and target["file"]]
            if not targets:
                return
        calls.append({"file": site["file"], "start": site["start"], "end": site["end"], "args": site["args"], "targets": targets,
                      "named": site["kind"] != "call"})

    def find_definition(self, place):
        file, line, column = place
        module = self.modules.get(file) or self.open_module(file, self.name_path(file))
        if (line, column) in module.nested:
            return {"kind": "nested"}
        symbol = module.places.get((line, column))
        if not symbol:
            return None
        return describe_target(symbol, module.path)

    def name_path(self, file):
        path = str(file.relative_to(self.root)) if file.is_relative_to(self.root) else ""
        return "" if path.startswith(f"{OWN_FOLDER}/") else path

    def open_module(self, file, path):
        if file not in self.modules:
            self.modules[file] = Module(file, path)
            if path and self.modules[file].problem:
                self.unreadable.append((path, self.modules[file].problem))
        return self.modules[file]

    # ---------- names ----------

    def shorten(self, name):
        return name.rsplit(":", 1)[-1]

    def choose_class_word(self, symbol):
        return self.shorten(symbol["class"]).rsplit(".", 1)[-1]

    def choose_caller_word(self, symbol):
        if symbol["kind"] == "class" or symbol["name"] == "__init__":
            return self.choose_class_word(symbol)
        return plain_name(symbol["name"])

    def choose_searches(self, symbols):
        words = {self.choose_caller_word(symbol) for symbol in symbols if symbol["kind"] in ("class", "method", "function")}
        return {word for word in words if not word.startswith("__")}, set()

    def find_callers(self, methods, classes):
        return self.find_words(methods)

    def read_names(self, text):
        called = re.findall(r"(?<!def )(?<!class )\b(\w+)\s*\(|\.(\w+)", text)
        return {name for pair in called for name in pair if name}, set(re.findall(r"\bdef\s+(\w+)", text))

    def match_name(self, name):
        name = plain_name(self.shorten(name).rsplit(".", 1)[-1] if ":" in name else name)
        return re.compile(rb"\b(?:def|class)\s+(" + re.escape(name.encode()) + WORD_END)

    def list_starts(self, symbol):
        if symbol["kind"] == "module":
            return symbol["attributes"]
        starts = [text for text in symbol["attributes"] if STARTS.match(text)]
        file = symbol["file"].rsplit("/", 1)[-1]
        if plain_name(symbol["name"]).startswith("test") and symbol["kind"] in ("method", "function") and re.search(r"^tests?[_.]|_test\.|\btests?\.", file):
            starts.append("the tests")
        return starts


class Module:

    def __init__(self, file, path):
        self.path, self.stem, self.problem = path, file.stem if file.stem != "__init__" else file.parent.name, ""
        self.symbols, self.places, self.nested = [], {}, set()
        self.lines, self.tree = [], None
        self.source = b""
        if file.is_file() and not is_private(str(file)) and not is_private(os.path.realpath(file)) and file.stat().st_size <= LARGEST_FILE:
            self.source = file.read_bytes()
        try:
            with warnings.catch_warnings():
                warnings.simplefilter("ignore")
                self.tree = ast.parse(self.source)
        except (SyntaxError, ValueError, RecursionError) as error:
            self.problem = str(error)
            self.symbols = [create_file_symbol(path)]
            return
        self.lines = self.source.split(b"\n")
        self.starts = [0]
        for line in self.lines:
            self.starts.append(self.starts[-1] + len(line) + 1)
        self.add_module()

    def add_module(self):
        name = self.path.rsplit("/", 1)[-1]
        members = []
        self.add_members(self.tree, name, "", members)
        if members:
            attributes = ["running the file"] if any(is_main_check(statement) for statement in self.tree.body) else []
            self.symbols = [{**create_file_symbol(self.path), "kind": "module", "comment": 1, "attributes": attributes}, *members]
        else:
            self.symbols = [create_file_symbol(self.path)]

    def add_members(self, parent, holder, outer, members):
        names, unfinished = set(), is_interface(parent)
        for node in list_definitions(parent):
            name, line, column = node.name, *self.find_name(node)
            if isinstance(node, FUNCTIONS):
                decorators = [ast.unparse(decorator) for decorator in node.decorator_list]
                if any(re.fullmatch(r"(typing\.)?overload", text) for text in decorators):
                    self.places[line, column] = self.describe_function(node, holder, outer, decorators)
                    continue
                name += next((text[len(node.name):] for text in decorators if re.fullmatch(re.escape(node.name) + r"\.(setter|deleter)", text)), "")
            if name in names:
                name += f" (line {line + 1})"
            names.add(name)
            if isinstance(node, FUNCTIONS):
                symbol = {**self.describe_function(node, holder, outer, decorators), "name": name}
                symbol["abstract"] = is_abstract(node, decorators, unfinished)
                members.append(symbol)
                self.nested.update(self.find_name(inner) for inner in ast.walk(node) if isinstance(inner, DEFINITIONS) and inner is not node)
            else:
                full = f"{self.path or self.stem}:{outer.rsplit(':', 1)[-1] + '.' if outer else ''}{name}"
                symbol = {**self.describe(node), "kind": "class", "name": full, "class": full, "holder": holder, "uses": [], "parents": [], "node": node,
                          "params": [], "returns": "", "abstract": False, "attributes": [ast.unparse(decorator) for decorator in node.decorator_list]}
                members.append(symbol)
                inside = []
                self.add_members(node, full, full, inside)
                members += inside
                symbol["constructor"] = next((member for member in inside if member["name"] == "__init__" and member["holder"] == full), None)
            self.places[line, column] = symbol

    def describe(self, node):
        first = min([node.lineno, *(decorator.lineno for decorator in node.decorator_list)])
        comment = first
        while comment > 1 and self.lines[comment - 2].strip().startswith(b"#"):
            comment -= 1
        return {"file": self.path, "first": first, "last": node.end_lineno, "comment": comment}

    def describe_function(self, node, holder, outer, decorators):
        return {**self.describe(node), "kind": "method" if outer else "function", "name": node.name, "class": outer, "holder": holder,
                "params": list_params(node, bool(outer) and "staticmethod" not in decorators), "returns": ast.unparse(node.returns) if node.returns else "",
                "attributes": decorators, "class_attributes": [], "in_trait": False, "abstract": False, "public": not node.name.startswith("_")}

    def find_name(self, node):
        """The line and the column of the name in a definition, counted from 0."""
        for number in range(node.lineno - 1, node.end_lineno):
            found = re.compile(rb"(?:def|class)\s+(" + re.escape(node.name.encode()) + WORD_END).search(self.lines[number], node.col_offset if number == node.lineno - 1 else 0)
            if found:
                return number, found.start(1)
        return node.lineno - 1, node.col_offset

    # ---------- calls ----------

    def list_sites(self, with_names):
        if not self.tree:
            return []
        self.sites, self.with_names = [], with_names
        self.visit(self.tree, None, None)
        return self.sites

    def visit(self, node, owner, text):
        """`owner` is the class whose body this is, `text` the f-string around it."""
        if isinstance(node, ast.ClassDef):
            owner = next((symbol for symbol in self.symbols if symbol.get("node") is node), None)
            for base in [*node.bases, *(keyword.value for keyword in node.keywords)] if self.with_names else []:
                self.add_uses(base, owner, True)
            for part in [*node.decorator_list, *node.body]:
                self.visit(part, owner, None)
            return
        if isinstance(node, (*FUNCTIONS, ast.Lambda)):
            owner = None
        if isinstance(node, ast.JoinedStr):
            text = text or {"node": node, "at": self.position(node.lineno, node.col_offset)}
        if isinstance(node, ast.Call):
            self.add_site(node.func, "call", owner, text, [self.span(argument) for argument in [*node.args, *node.keywords]])
            called = node.func.value if isinstance(node.func, ast.Attribute) else None if isinstance(node.func, ast.Name) else node.func
            for part in filter(None, [called, *node.args, *node.keywords]):
                self.visit(part, owner, text)
            return
        if self.with_names and isinstance(node, (ast.Name, ast.Attribute)) and isinstance(node.ctx, ast.Load):
            self.add_site(node, "use" if owner else "name", owner, text, [])
        if self.with_names and isinstance(node, ast.Attribute) and isinstance(node.ctx, ast.Store):
            self.add_site(node, "write", None, text, [])
        for field, value in ast.iter_fields(node):
            if field in ("annotation", "returns"):
                if owner and value is not None and self.with_names:
                    self.add_uses(value, owner, False)
                continue
            for part in value if isinstance(value, list) else [value]:
                if isinstance(part, ast.AST):
                    self.visit(part, owner, text)

    def add_uses(self, node, owner, base):
        for part in ast.walk(node):
            if isinstance(part, (ast.Name, ast.Attribute)):
                self.add_site(part, "use" if owner else "name", owner, None, [], base and part is node)
            elif isinstance(part, ast.Constant) and isinstance(part.value, str) and part.value.isidentifier() and part.lineno == part.end_lineno:
                start = self.position(part.lineno, part.col_offset) + 1
                self.save_site(part.value, start, "use" if owner else "name", owner, [], False)

    def add_site(self, node, kind, owner, text, args, base=False):
        if not isinstance(node, (ast.Name, ast.Attribute)):
            return
        name = node.id if isinstance(node, ast.Name) else node.attr
        if kind != "call" and (name in ("self", "cls") or isinstance(node, ast.Name) and hasattr(builtins, name)):
            return
        start = self.position(node.end_lineno, node.end_col_offset) - len(name.encode())
        if not self.source.startswith(name.encode(), start):
            start, args = self.find_in_text(name, text), []
        if start is not None:
            self.save_site(name, start, kind, owner, args, base)

    def find_in_text(self, name, text):
        """Before Python 3.12 the parser gives wrong places inside an f-string, so the name is looked for there."""
        if not text:
            return None
        end = self.position(text["node"].end_lineno, text["node"].end_col_offset)
        found = re.compile(rb"\b" + re.escape(name.encode()) + rb"\b").search(self.source, text["at"], end)
        return found.start() if found else None

    def save_site(self, name, start, kind, owner, args, base):
        line = bisect_right(self.starts, start) - 1
        self.sites.append({"file": self.path, "name": name, "start": start, "end": start + len(name.encode()), "line": line, "column": start - self.starts[line],
                           "kind": kind, "owner": owner, "args": args, "base": base})

    def position(self, line, column):
        return self.starts[line - 1] + column

    def span(self, node):
        value = node.value if isinstance(node, ast.keyword) else node
        return [self.position(node.lineno, node.col_offset), self.position(value.end_lineno, value.end_col_offset)]


def describe_target(symbol, path):
    """What a call to this symbol says about it."""
    constructor = symbol.get("constructor")
    return {"kind": "class" if symbol["kind"] == "class" else "function", "class": symbol["class"], "method": "" if symbol["kind"] == "class" else symbol["name"],
            "file": path, "params": symbol["params"], "returns": symbol["returns"], "abstract": symbol["abstract"],
            "constructor": describe_target(constructor, path) if constructor else None}


def list_definitions(parent):
    for node in ast.iter_child_nodes(parent):
        if isinstance(node, DEFINITIONS):
            yield node
        elif isinstance(node, (ast.If, ast.Try, ast.With, ast.For, ast.While, ast.ExceptHandler)):
            yield from list_definitions(node)


def list_params(node, bound):
    """The parameters with their types and defaults, without the `self` that the caller does not write."""
    given = node.args
    plain = [*given.posonlyargs, *given.args]
    defaults = [None] * (len(plain) - len(given.defaults)) + given.defaults
    params = [write_param(argument, default) for argument, default in zip(plain, defaults)][1 if bound else 0:]
    if given.vararg:
        params.append("*" + write_param(given.vararg))
    params += [write_param(argument, default) for argument, default in zip(given.kwonlyargs, given.kw_defaults)]
    if given.kwarg:
        params.append("**" + write_param(given.kwarg))
    return params


def write_param(argument, default=None):
    text = argument.arg + (f": {ast.unparse(argument.annotation)}" if argument.annotation else "")
    return text + (f" = {ast.unparse(default)}" if default else "")


def is_interface(node):
    return isinstance(node, ast.ClassDef) and any(re.search(r"\b(Protocol|ABC|ABCMeta)\b", ast.unparse(base)) for base in [*node.bases, *node.keywords])


def is_abstract(node, decorators, unfinished):
    if any(re.search(r"\babstract\w+$", text) for text in decorators):
        return True
    body = [part for part in node.body if not (isinstance(part, ast.Expr) and isinstance(part.value, ast.Constant) and isinstance(part.value.value, str))]
    if len(body) != 1:
        return unfinished and not body
    if isinstance(body[0], ast.Raise) and body[0].exc:
        return "NotImplementedError" in ast.unparse(body[0].exc)
    return unfinished and (isinstance(body[0], ast.Pass) or isinstance(body[0], ast.Expr) and isinstance(body[0].value, ast.Constant))


def is_main_check(statement):
    return isinstance(statement, ast.If) and "__name__" in ast.unparse(statement.test) and "__main__" in ast.unparse(statement.test)


def plain_name(name):
    """The name as the code writes it, without what tells two definitions with one name apart."""
    return re.split(r"[. ]", name)[0]


def is_python_script(file):
    if not file.is_file():
        return False
    with file.open("rb") as content:
        return bool(re.match(rb"#!.*\bpython", content.readline(200)))


def find_environment(root, paths):
    """The virtual environment nearest to the files, where the installed libraries are."""
    folders = dict.fromkeys(folder for path in paths for folder in (root / path).parents if folder.is_relative_to(root))
    for folder in sorted(folders, key=lambda folder: -len(folder.parts)):
        for settings in sorted([*folder.glob("*/pyvenv.cfg"), *folder.glob(".*/pyvenv.cfg")]):
            return settings.parent
    active = os.environ.get("VIRTUAL_ENV")
    return Path(active) if active and (Path(active) / "pyvenv.cfg").is_file() else None


def list_import_folders(root, paths):
    """The folders that imports start from: each project's own, its `src`, and the ones that hold a package."""
    folders = {root}
    for mark in list_files(root, PROJECT_MARKS):
        folder = (root / mark).parent
        while (folder / "__init__.py").is_file() and folder != root:
            folder = folder.parent
        folders.add(folder)
    sources = {folder / "src" for folder in folders if (folder / "src").is_dir() and not (folder / "src/__init__.py").is_file()}
    folders = {folder for folder in folders if not any(source in folder.parents for source in sources)} | sources
    first = (root / paths[0]).parent
    return sorted(map(str, folders), key=lambda folder: (not first.is_relative_to(folder), -len(folder)))

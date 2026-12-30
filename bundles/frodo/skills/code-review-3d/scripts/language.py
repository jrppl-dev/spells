"""What the call map and the page ask of a language."""
import re

from changes import find_mentions


class Language:
    name = suffix = ""
    joiner = "."
    libraries = "libraries"
    can_read = True

    def __init__(self, root):
        self.root = root

    def is_library(self, path):
        return False

    def read(self, paths):
        """The symbols declared in these files, and the calls made in them."""
        raise NotImplementedError

    def list_warnings(self):
        return []

    @classmethod
    def owns(cls, root, path):
        return path.endswith(cls.suffix)

    def fold(self, name):
        return name

    def shorten(self, name):
        return name

    def label(self, symbol):
        short_class, name = self.shorten(symbol["class"]), self.shorten(symbol["name"])
        return f"{short_class}{self.joiner}{name}" if symbol["kind"] in ("method", "stub") and short_class and name != short_class else name

    def choose_caller_word(self, symbol):
        """What a file says when it calls this."""
        return self.shorten(symbol["name"])

    def choose_class_word(self, symbol):
        """What a file says when it names the class this belongs to."""
        return self.shorten(symbol["class"])

    def choose_searches(self, symbols):
        """The names of methods and functions, and of classes, whose callers are searched."""
        return set(), set()

    def find_callers(self, methods, classes):
        return []

    def find_mentions(self, pattern):
        return find_mentions(self.root, pattern, "*" + self.suffix)

    def find_words(self, words):
        return self.find_mentions(rf"(^|[^[:alnum:]_])({join_names(words)})([^[:alnum:]_]|$)") if words else []

    def read_names(self, text):
        """The names a text calls, and the ones it declares."""
        return set(), set()

    def match_name(self, name):
        """A pattern for the line that names a method, a function or a class."""
        raise NotImplementedError

    def list_starts(self, symbol):
        """What starts this code from outside, such as a route."""
        return []

    def link_start(self, call_map):
        """Adds the calls that a framework makes and that reading alone cannot follow."""

    def list_start_files(self, symbols):
        return []

    def is_controller(self, symbol):
        return False

    def is_framework(self, path):
        return False


class PlainFile(Language):
    """A file whose calls are not searched, such as a template."""
    name = "plain"
    can_read = False

    def __init__(self):
        super().__init__(None)


def create_file_symbol(path):
    return {"kind": "file", "name": path.rsplit("/", 1)[-1], "file": path, "class": "", "first": 1, "last": 10**9,
            "params": [], "returns": "", "attributes": [], "abstract": False}


def join_names(names):
    return "|".join(sorted(map(re.escape, names)))

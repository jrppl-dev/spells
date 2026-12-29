"""The programs that find the calls. Each is downloaded into the project's own folder and checked before every use."""
import hashlib
import io
import platform
import sys
import tarfile
from dataclasses import dataclass

from changes import ReviewError, git
from programs import run_program

OWN_FOLDER = ".code-maps"


@dataclass(frozen=True)
class Tool:
    name: str
    version: str
    file: str
    url: str
    sha256: str
    member: str = ""

    def locate(self, root):
        return root / OWN_FOLDER / self.name.lower() / self.file

    def is_genuine(self, file):
        return file.is_file() and self.matches(file.read_bytes())

    def matches(self, content):
        return hashlib.sha256(content).hexdigest() == self.sha256

    def require(self, root):
        file = self.locate(root)
        if not self.is_genuine(file):
            raise ReviewError(f"{self.name} is not installed. Ask the user, then run: review.py install-{self.name.lower()}")
        return file

    def install(self, root):
        create_own_folder(root)
        file = self.locate(root)
        file.parent.mkdir(exist_ok=True)
        partial = file.with_name(file.name + ".partial")
        run = run_program(["curl", "-fsSL", "--proto", "=https", "-o", str(partial), self.url], text=True)
        if run.returncode:
            raise ReviewError(f"Could not download {self.name}: {run.stderr.strip()}")
        content = self.unpack(partial.read_bytes())
        if not self.matches(content):
            partial.unlink()
            raise ReviewError(f"The downloaded {self.name} is not the expected file, so it was deleted.")
        partial.write_bytes(content)
        partial.chmod(0o700)
        partial.replace(file)
        return file

    def unpack(self, content):
        if not self.member:
            return content
        try:
            with tarfile.open(fileobj=io.BytesIO(content), mode="r:gz") as archive:
                return archive.extractfile(self.member).read()
        except (tarfile.TarError, OSError, KeyError, AttributeError):
            return b""


PHPSTAN_VERSION = "2.4.1"
PHPSTAN = Tool("PHPStan", PHPSTAN_VERSION, f"phpstan-{PHPSTAN_VERSION}.phar",
               f"https://github.com/phpstan/phpstan/releases/download/{PHPSTAN_VERSION}/phpstan.phar",
               "cffaef13a39181cf196706da6540a9a987430306716044860cb04677d5406690")


def create_own_folder(root):
    if git(root, "ls-files", "--", f":(top,icase){OWN_FOLDER}"):
        raise ReviewError(f"{OWN_FOLDER} is in Git, so its notes and programs may come from someone else. Remove it from Git first.")
    folder = root / OWN_FOLDER
    folder.mkdir(exist_ok=True, mode=0o700)
    (folder / ".gitignore").write_text("*\n")
    return folder

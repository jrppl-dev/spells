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
TY_VERSION = "1.5.0"
TY_SHA256 = {
    "aarch64-apple-darwin": "55dd32abc1c0ae2c7481167e773b83d8864d9c3b424971075a45fa2d38526b05",
    "x86_64-apple-darwin": "fe4a534240818ea281eca3fb962504cec2f1eced4cd45b2bf938e1ba44991a50",
    "x86_64-unknown-linux-gnu": "3b95e878f1290122fea3f3eaae03dbc8589cbbcf8dc2dda80b58a4ab891f25eb",
    "aarch64-unknown-linux-gnu": "b6ad807a0fbe55163ae45f4343dcf33bb37d40454a9f1e5919f2f69b6099e5df",
}


def choose_ty():
    system = {"darwin": "apple-darwin", "linux": "unknown-linux-gnu"}.get(sys.platform)
    machine = {"arm64": "aarch64", "amd64": "x86_64"}.get(platform.machine().lower(), platform.machine())
    target = f"{machine}-{system}"
    return Tool("ty", TY_VERSION, f"ty-{TY_VERSION}", f"https://github.com/astral-sh/ty/releases/download/{TY_VERSION}/ty-{target}.tar.gz",
                TY_SHA256.get(target, ""), f"ty-{target}/ty")


TY = choose_ty()


def create_own_folder(root):
    if git(root, "ls-files", "--", f":(top,icase){OWN_FOLDER}"):
        raise ReviewError(f"{OWN_FOLDER} is in Git, so its notes and programs may come from someone else. Remove it from Git first.")
    folder = root / OWN_FOLDER
    folder.mkdir(exist_ok=True, mode=0o700)
    (folder / ".gitignore").write_text("*\n")
    return folder

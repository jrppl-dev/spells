"""The one place that starts other programs: git, php, curl, ty and the page's own server. A list of arguments, never a shell."""
import subprocess
from subprocess import DEVNULL, PIPE

__all__ = ["DEVNULL", "PIPE", "run_program", "start_program"]


def run_program(command, check=False, **settings):
    return subprocess.run(command, check=check, capture_output=True, **settings)


def start_program(command, **settings):
    """A program that keeps running, for the caller to talk to or to leave alone."""
    return subprocess.Popen(command, stderr=DEVNULL, **settings)

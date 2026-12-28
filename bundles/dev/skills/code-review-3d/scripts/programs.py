"""The one place that starts other programs: git, php and curl. A list of arguments, never a shell."""
import subprocess


def run_program(command, check=False, **settings):
    return subprocess.run(command, check=check, capture_output=True, **settings)

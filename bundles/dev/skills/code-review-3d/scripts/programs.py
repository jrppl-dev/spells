"""The one place that starts other programs: git, php and curl. A list of arguments, never a shell."""
import subprocess


def run_program(command, **settings):
    return subprocess.run(command, capture_output=True, **settings)

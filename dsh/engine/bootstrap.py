"""Create the AutoSci engine virtualenv and install its Python dependencies.

Run once from the repository root:
    python dsh/engine/bootstrap.py

The engine supervisor looks for <repo>/.venv/Scripts/python.exe (Windows) or
<repo>/.venv/bin/python, so this script uses the same location.
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
VENV = REPO / ".venv"
REQUIRED_IMPORTS = ["yaml", "ruamel.yaml", "pymupdf", "requests", "feedparser"]


def venv_python() -> Path:
    return VENV / ("Scripts/python.exe" if os.name == "nt" else "bin/python")


def main() -> int:
    if not venv_python().exists():
        print(json.dumps({"event": "venv-create", "path": str(VENV)}), flush=True)
        subprocess.check_call([sys.executable, "-m", "venv", str(VENV)])
    python = venv_python()
    requirements = REPO / "requirements.txt"
    if requirements.exists():
        print(json.dumps({"event": "pip-install", "requirements": str(requirements)}), flush=True)
        subprocess.check_call([str(python), "-m", "pip", "install", "--quiet",
                               "--disable-pip-version-check", "-r", str(requirements)])
    preview = REPO / "dsh" / "engine" / "requirements-preview.txt"
    if preview.exists():
        print(json.dumps({"event": "pip-install-preview", "requirements": str(preview)}), flush=True)
        subprocess.check_call([str(python), "-m", "pip", "install", "--quiet",
                               "--disable-pip-version-check", "-r", str(preview)])
    code = """
import importlib, json, sys
missing = []
for name in %r:
    try:
        importlib.import_module(name)
    except Exception as exc:
        missing.append(f"{name}: {exc}")
print(json.dumps({"python": sys.version.split()[0], "missing": missing}))
""" % (REQUIRED_IMPORTS,)
    result = subprocess.run([str(python), "-c", code], capture_output=True, text=True)
    print(result.stdout.strip())
    print(result.stderr.strip(), file=sys.stderr)
    return 0 if result.returncode == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())

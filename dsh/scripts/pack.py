"""Build a self-contained (packed) engine from the linked upstream checkout.

    python dsh/scripts/pack.py

Copies runtime/, tools/, templates/ into dsh/engine/core/ and writes
UPSTREAM.json. The bundle files list includes engine/, so `pnpm pack` then
ships a standalone package.
"""
from __future__ import annotations

import json
import shutil
import subprocess
from pathlib import Path

DSH = Path(__file__).resolve().parents[1]
REPO = DSH.parent
CORE = DSH / "engine" / "core"


def git(*args: str) -> str:
    try:
        return subprocess.run(["git", "-C", str(REPO), *args], capture_output=True,
                              text=True, check=True, encoding="utf-8",
                              errors="replace").stdout.strip()
    except Exception:
        return ""


def main() -> int:
    if CORE.exists():
        shutil.rmtree(CORE)
    CORE.mkdir(parents=True)
    for name in ("runtime", "tools", "templates"):
        source = REPO / name
        if not source.exists():
            print(f"missing upstream directory: {source}")
            return 1
        shutil.copytree(source, CORE / name,
                        ignore=shutil.ignore_patterns("__pycache__", "*.pyc", ".pytest_cache"))
    manifest = {
        "packedAt": __import__("datetime").datetime.now().isoformat(timespec="seconds"),
        "upstreamCommit": git("rev-parse", "HEAD"),
        "upstreamBranch": git("rev-parse", "--abbrev-ref", "HEAD"),
        "source": "linked -> packed",
    }
    (CORE / "UPSTREAM.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2),
                                        encoding="utf-8")
    print(json.dumps(manifest, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

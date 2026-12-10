"""Atomic writes, backups, and JSONL appends for one engine process."""
from __future__ import annotations

import json
import os
import shutil
import tempfile
import threading
import time
from pathlib import Path

from .contract import EngineError

_WRITE_LOCK = threading.RLock()


def _backup(root: Path, path: Path) -> None:
    if not path.exists():
        return
    try:
        rel = path.resolve().relative_to(root.resolve())
    except ValueError:
        return
    target = root / ".autosci" / "backup" / rel / time.strftime("%Y%m%d-%H%M%S")
    target.parent.mkdir(parents=True, exist_ok=True)
    try:
        shutil.copy2(path, target)
    except OSError:
        pass


def atomic_write(root: Path, path: Path, text: str) -> None:
    with _WRITE_LOCK:
        path.parent.mkdir(parents=True, exist_ok=True)
        _backup(root, path)
        fd, tmp_name = tempfile.mkstemp(prefix=".autosci-", suffix=".tmp", dir=str(path.parent))
        try:
            with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as handle:
                handle.write(text)
                handle.flush()
                os.fsync(handle.fileno())
            os.replace(tmp_name, path)
        except Exception:
            try:
                os.unlink(tmp_name)
            except OSError:
                pass
            raise


def append_text(root: Path, path: Path, text: str) -> None:
    with _WRITE_LOCK:
        path.parent.mkdir(parents=True, exist_ok=True)
        with open(path, "a", encoding="utf-8", newline="\n") as handle:
            handle.write(text)
            handle.flush()
            os.fsync(handle.fileno())


def append_jsonl(root: Path, path: Path, record: dict) -> None:
    append_text(root, path, json.dumps(record, ensure_ascii=False) + "\n")


def read_jsonl(path: Path) -> list[dict]:
    if not path.exists():
        return []
    out = []
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            row = json.loads(line)
        except json.JSONDecodeError:
            continue
        if isinstance(row, dict):
            out.append(row)
    return out


def safe_child(root: Path, rel: str) -> Path:
    candidate = (root / rel).resolve()
    try:
        candidate.relative_to(root.resolve())
    except ValueError:
        raise EngineError("E_PATH_ESCAPE", f"path escapes workspace: {rel}") from None
    return candidate

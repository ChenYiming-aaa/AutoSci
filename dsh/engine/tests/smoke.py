"""End-to-end smoke test for the DSH-AutoSci engine.

Run from the repository root:
    .venv/Scripts/python.exe -m dsh.engine.tests.smoke
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

REPO = Path(__file__).resolve().parents[3]
DSH_DIR = REPO / "dsh"
PYTHON = REPO / ".venv" / ("Scripts/python.exe" if os.name == "nt" else "bin/python")


def rpc(base: str, token: str, method: str, params: dict | None = None) -> dict:
    body = json.dumps({"id": "1", "method": method, "params": params or {}}).encode()
    request = urllib.request.Request(
        base + "/rpc", data=body, method="POST",
        headers={"authorization": f"Bearer {token}", "content-type": "application/json"},
    )
    with urllib.request.urlopen(request, timeout=20) as response:
        payload = json.loads(response.read())
    if "error" in payload:
        raise AssertionError(f"{method} failed: {payload['error']}")
    return payload["result"]


def main() -> int:
    workspace = Path(tempfile.mkdtemp(prefix="autosci-ws-"))
    token = "smoke-token"
    proc = subprocess.Popen(
        [str(PYTHON), "-m", "engine.server", "--workspace", str(workspace),
         "--port", "0", "--token", token],
        cwd=str(DSH_DIR), stdout=subprocess.PIPE, stderr=subprocess.PIPE,
        text=True, encoding="utf-8",
    )
    try:
        line = proc.stdout.readline().strip()
        if not line:
            raise AssertionError("engine produced no handshake: " + proc.stderr.read())
        handshake = json.loads(line)
        base = f"http://127.0.0.1:{handshake['port']}"

        init = rpc(base, token, "init", {"topic": "smoke"})
        assert init["initialized"]

        state = rpc(base, token, "state")
        assert state["initialized"], state

        paper = rpc(base, token, "create", {
            "kind": "papers", "title": "Efficient Attention",
            "fields": {"tags": ["smoke"], "importance": 4},
            "body": "## Problem & Context\nSmoke test paper.\n",
        })
        concept = rpc(base, token, "create", {
            "kind": "concepts", "title": "Flash Attention",
            "fields": {"tags": ["smoke"]}, "body": "## Definition\nSmoke concept.\n",
        })
        idea = rpc(base, token, "create", {
            "kind": "ideas", "title": "Sparse Routing",
            "fields": {"origin": "smoke", "tags": ["smoke"], "priority": 2},
        })
        assert paper["created"] and concept["created"] and idea["created"]

        edge = rpc(base, token, "link", {
            "from": f"papers/{paper['slug']}", "to": f"concepts/{concept['slug']}",
            "type": "uses_concept", "evidence": "smoke", "confidence": "high",
        })
        assert edge.get("created") or edge.get("deduped")

        got = rpc(base, token, "get", {"ref": f"papers/{paper['slug']}"})
        assert got["frontmatter"]["title"] == "Efficient Attention"
        assert any(e["type"] == "uses_concept" for e in got["outEdges"])

        lint = rpc(base, token, "lint", {})
        assert "counts" in lint

        log = rpc(base, token, "logTail", {"tail": 10})
        assert log["total"] >= 3

        context = rpc(base, token, "context", {"purpose": "ideation", "maxChars": 4000})
        assert context["brief"]

        print(json.dumps({
            "ok": True,
            "workspace": str(workspace),
            "counts": state["counts"],
            "lint": lint["counts"],
            "paper": paper["slug"],
            "edge": edge.get("edge"),
        }, ensure_ascii=False, indent=2))
        return 0
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()


if __name__ == "__main__":
    raise SystemExit(main())

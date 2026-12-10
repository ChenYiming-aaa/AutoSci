"""DSH-AutoSci engine: loopback HTTP JSON-RPC over one workspace.

Usage:
    python dsh/engine/server.py --workspace <dir> --port 0 --token <secret>

The first stdout line is a handshake: {"event":"ready","port":...}.
"""
from __future__ import annotations

import argparse
import json
import os
import secrets
import signal
import sys
import threading
import time
import traceback
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from .workspace import Workspace
from .contract import EngineError
from . import preview as P

MAX_BODY = 16 * 1024 * 1024


class Rpc:
    def __init__(self, workspace: Workspace):
        self.ws = workspace
        self.started = time.time()

    def dispatch(self, method: str, params: dict) -> dict:
        p = params or {}
        if method == "health":
            return {"ok": True, "version": "0.1.0", "pid": os.getpid(),
                    "uptime": round(time.time() - self.started, 3),
                    "workspace": str(self.ws.project)}
        if method == "state":
            return self.ws.state()
        if method == "revision":
            return {"revision": self.ws.revision()}
        if method in ("list", "search"):
            return self.ws.list(p.get("kind") or p.get("type") or "papers",
                                query=p.get("query", ""), field=p.get("field", ""),
                                value=p.get("value", ""), limit=p.get("limit", 50))
        if method == "get":
            return self.ws.get(p.get("ref", ""), body=bool(p.get("body", True)),
                               max_chars=int(p.get("maxChars", 8000)))
        if method == "create":
            return self.ws.create(p.get("kind") or p.get("type"), p.get("title", ""),
                                  fields=p.get("fields"), body=p.get("body"),
                                  dry_run=bool(p.get("dryRun", False)))
        if method == "update":
            return self.ws.update(p.get("ref", ""), set_fields=p.get("set"),
                                  append_fields=p.get("append"),
                                  transition=p.get("transition"), reason=p.get("reason", ""),
                                  dry_run=bool(p.get("dryRun", False)))
        if method == "link":
            return self.ws.link(p.get("from", ""), p.get("to", ""), p.get("type", ""),
                                evidence=p.get("evidence", ""), confidence=p.get("confidence", ""),
                                dry_run=bool(p.get("dryRun", False)))
        if method == "lint":
            return self.ws.lint(fix=bool(p.get("fix", False)), dry_run=bool(p.get("dryRun", False)))
        if method == "log":
            return self.ws.log(p.get("message", ""), skill=p.get("skill", "autosci"))
        if method == "logTail":
            return self.ws.log_tail(int(p.get("tail", 100)))
        if method == "context":
            return self.ws.context(p.get("purpose", "general"), int(p.get("maxChars", 8000)))
        if method == "graph":
            return self.ws.graph(kinds=p.get("kinds"), edge_types=p.get("edgeTypes"),
                                 limit=int(p.get("limit", 500)))
        if method == "worktree":
            return self.ws.worktree(p.get("action", "list"), name=p.get("name", ""),
                                    from_rev=p.get("from", ""), path=p.get("path", ""),
                                    branch=p.get("branch", ""))
        if method == "git":
            return self.ws.git(p.get("action", "status"), message=p.get("message", ""),
                               paths=p.get("paths"), branch=p.get("branch", ""),
                               limit=int(p.get("limit", 20)))
        if method == "merge":
            return self.ws.merge(list(p.get("branches") or []), base=p.get("base", ""),
                                 abort=bool(p.get("abort", False)))
        if method == "publish":
            return self.ws.publish(p.get("branch", ""), push=bool(p.get("push", True)),
                                   pr=bool(p.get("pr", False)), title=p.get("title", ""),
                                   body=p.get("body", ""), base=p.get("base", ""),
                                   token=p.get("githubToken", ""))
        if method == "archive":
            return self.ws.archive(p.get("tag", ""), bundle=bool(p.get("bundle", True)))
        if method == "discover":
            return self.ws.discover(p.get("query") or p.get("topic") or "", int(p.get("limit", 10)))
        if method == "ingest":
            return self.ws.ingest(p.get("source", ""), title=p.get("title", ""),
                                  tags=p.get("tags"), concepts=p.get("concepts"),
                                  dry_run=bool(p.get("dryRun", False)))
        if method == "init":
            return self.ws.init(p.get("topic", ""))
        if method == "files":
            return P.list_dir(self.ws.project, p.get("path", ""))
        if method == "filePreview":
            return P.preview_file(self.ws.project, p.get("path", ""))
        if method == "dashboard":
            return self.ws.dashboard()
        if method == "tags":
            return self.ws.tags()
        if method == "maturity":
            return self.ws.maturity()
        if method == "regenerate":
            return self.ws.regenerate(p.get("kind", ""))
        if method == "runTool":
            return self.ws.run_tool(p.get("tool", ""), p.get("args") or [])
        if method == "searchAll":
            return self.ws.search_all(p.get("query", ""), int(p.get("limit", 80)))
        if method == "checkpoints":
            return self.ws.checkpoints(p.get("name", ""))
        raise EngineError("E_UNKNOWN_METHOD", f"unknown method: {method}")


def make_handler(rpc: Rpc, token: str):
    class Handler(BaseHTTPRequestHandler):
        server_version = "AutoSciEngine/0.1"

        def log_message(self, fmt, *args):  # noqa: A003
            sys.stderr.write(f"[engine] {fmt % args}\n")

        def _json(self, status: int, payload: dict):
            body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            self.send_response(status)
            self.send_header("content-type", "application/json; charset=utf-8")
            self.send_header("content-length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):  # noqa: N802
            if self.path == "/health":
                self._json(200, rpc.dispatch("health", {}))
            else:
                self._json(404, {"error": "not found"})

        def do_POST(self):  # noqa: N802
            if self.path != "/rpc":
                self._json(404, {"error": "not found"})
                return
            auth = self.headers.get("authorization", "")
            if not secrets.compare_digest(auth, f"Bearer {token}"):
                self._json(401, {"error": "unauthorized"})
                return
            try:
                length = int(self.headers.get("content-length", "0") or 0)
            except ValueError:
                length = 0
            if length <= 0 or length > MAX_BODY:
                self._json(400, {"error": "bad content length"})
                return
            try:
                request = json.loads(self.rfile.read(length))
            except json.JSONDecodeError as exc:
                self._json(400, {"error": f"bad json: {exc}"})
                return
            request_id = request.get("id")
            method = request.get("method", "")
            params = request.get("params") or {}
            try:
                result = rpc.dispatch(method, params)
                self._json(200, {"id": request_id, "result": result})
            except EngineError as exc:
                self._json(200, {"id": request_id, "error": {
                    "code": exc.code, "message": exc.message, "data": exc.data}})
            except Exception as exc:  # noqa: BLE001
                sys.stderr.write(traceback.format_exc())
                self._json(200, {"id": request_id, "error": {
                    "code": "E_INTERNAL", "message": str(exc)}})

    return Handler


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="DSH-AutoSci engine")
    parser.add_argument("--workspace", required=True)
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=0)
    parser.add_argument("--token", default="")
    parser.add_argument("--log-level", default="info")
    args = parser.parse_args(argv)

    token = args.token or secrets.token_hex(32)
    workspace = Workspace(args.workspace)
    rpc = Rpc(workspace)
    server = ThreadingHTTPServer((args.host, args.port), make_handler(rpc, token))
    port = server.server_address[1]

    print(json.dumps({
        "event": "ready", "port": port, "pid": os.getpid(),
        "version": "0.1.0", "workspace": str(workspace.project),
    }), flush=True)

    stop = threading.Event()

    def shutdown(signum, frame):  # noqa: ARG001
        stop.set()
        threading.Thread(target=server.shutdown, daemon=True).start()

    try:
        signal.signal(signal.SIGINT, shutdown)
        signal.signal(signal.SIGTERM, shutdown)
    except (ValueError, OSError):
        pass

    try:
        server.serve_forever(poll_interval=0.25)
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

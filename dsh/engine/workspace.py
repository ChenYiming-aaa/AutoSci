"""Workspace operations for the DSH-AutoSci engine."""
from __future__ import annotations

import contextlib
import io
import json
import os
import re
import subprocess
from pathlib import Path

from . import contract as C
from .contract import EngineError
from . import frontmatter as F
from . import git_ops
from . import ingest as I
from .write import append_jsonl, atomic_write, read_jsonl, safe_child

SLUG_RE = re.compile(r"^[a-z0-9][a-z0-9-]*$")
SUMMARY_KEYS = {"papers": "papers", "concepts": "concepts", "topics": "topics",
                "people": "people", "ideas": "ideas", "methods": "methods",
                "experiments": "experiments", "Summary": "summaries",
                "foundations": "foundations"}


def _git(root: Path, *args: str, timeout: int = 5) -> str | None:
    try:
        result = subprocess.run(
            ["git", "-C", str(root), *args],
            capture_output=True, text=True, timeout=timeout,
            encoding="utf-8", errors="replace",
        )
    except (OSError, subprocess.TimeoutExpired):
        return None
    if result.returncode != 0:
        return None
    return result.stdout.strip()


class Workspace:
    def __init__(self, project: str | Path):
        raw = Path(project).expanduser()
        if not raw.is_absolute():
            raw = raw.resolve()
        self.project = raw.resolve()
        if (self.project / "wiki").is_dir():
            self.wiki = self.project / "wiki"
        elif self.project.name == "wiki" and (self.project / "papers").is_dir():
            self.wiki = self.project
            self.project = self.project.parent
        elif (self.project / "runtime").is_dir() and (self.project / "tools").is_dir():
            self.wiki = self.project / "wiki"
        else:
            self.wiki = self.project / "wiki"
        self.graph_dir = self.wiki / "graph"

    # ---------------- reads ----------------

    def initialized(self) -> bool:
        return self.wiki.is_dir() and any(
            (self.wiki / C.kind_dir(kind)).is_dir() for kind in C.L.ENTITIES
        )

    def _pages(self, kind: str, *, with_body: bool = False, limit: int | None = None):
        directory = self.wiki / C.kind_dir(kind)
        if not directory.is_dir():
            return
        for path in sorted(directory.glob("*.md")):
            if path.name.startswith("."):
                continue
            try:
                fm, body = F.read_page(path)
            except EngineError:
                continue
            yield path, fm, body if with_body else ""
            if limit is not None and limit <= 0:
                return

    def counts(self) -> dict:
        out = {}
        for kind in C.L.ENTITIES:
            directory = self.wiki / C.kind_dir(kind)
            out[SUMMARY_KEYS.get(kind, kind)] = len(list(directory.glob("*.md"))) if directory.is_dir() else 0
        out["edges"] = len(self.edges())
        out["citations"] = len(self.citations())
        return out

    def revision(self) -> str:
        files = [p for p in self.wiki.rglob("*") if p.is_file()] if self.wiki.is_dir() else []
        stamps = []
        for path in files:
            try:
                stamps.append(path.stat().st_mtime_ns)
            except OSError:
                pass
        return f"{max(stamps) if stamps else 0}:{len(files)}"

    def git_state(self) -> dict:
        return git_ops.status(self.project)

    def state(self) -> dict:
        return {
            "workspace": str(self.project),
            "wiki": str(self.wiki),
            "initialized": self.initialized(),
            "counts": self.counts(),
            "git": self.git_state(),
            "revision": self.revision(),
            "kinds": list(C.L.ENTITIES),
        }

    def resolve(self, ref: str) -> tuple[str, str, Path]:
        ref = (ref or "").strip().replace("\\", "/")
        if not ref:
            raise EngineError("E_BAD_REF", "empty entity reference")
        if ref.startswith("wiki/"):
            ref = ref[5:]
        if ref.endswith(".md"):
            ref = ref[:-3]
        parts = [p for p in ref.split("/") if p and p != "."]
        if len(parts) >= 2:
            try:
                kind = C.normalize_kind(parts[0])
            except EngineError:
                kind = None
            if kind is not None:
                slug = parts[-1]
                path = self.wiki / C.kind_dir(kind) / f"{slug}.md"
                if path.exists():
                    return kind, slug, path
                raise EngineError("E_NOT_FOUND", f"page not found: {ref}", {"expected": str(path)})
        slug = parts[-1] if parts else ""
        hits = []
        for kind in C.L.ENTITIES:
            path = self.wiki / C.kind_dir(kind) / f"{slug}.md"
            if path.exists():
                hits.append((kind, slug, path))
        if len(hits) == 1:
            return hits[0]
        if len(hits) > 1:
            raise EngineError("E_AMBIGUOUS_REF", f"slug appears in several kinds: {slug}",
                              {"hits": [f"{k}/{s}" for k, s, _ in hits]})
        raise EngineError("E_NOT_FOUND", f"page not found: {ref}")

    def list(self, kind: str, *, query: str = "", field: str = "", value: str = "",
             limit: int = 50) -> dict:
        kind = C.normalize_kind(kind)
        limit = max(1, min(int(limit or 50), 500))
        rows, total = [], 0
        query = (query or "").strip().lower()
        for path, fm, _ in self._pages(kind):
            if field and value:
                fv = fm.get(field)
                if isinstance(fv, list):
                    if value not in [str(x) for x in fv]:
                        continue
                elif str(fv) != value:
                    continue
            if query:
                hay = " ".join(str(fm.get(k, "")) for k in ("title", "name", "slug", "tldr", "definition"))
                if query not in hay.lower() and query not in path.stem:
                    continue
            total += 1
            if len(rows) < limit:
                rows.append({
                    "kind": kind,
                    "slug": path.stem,
                    "title": fm.get("title") or fm.get("name") or path.stem,
                    "status": fm.get("status") or fm.get("maturity"),
                    "importance": fm.get("importance"),
                    "priority": fm.get("priority"),
                    "date": fm.get("date_added") or fm.get("date_updated") or fm.get("date_proposed"),
                    "tags": C.to_plain(fm.get("tags", [])),
                    "path": str(path.relative_to(self.project)).replace("\\", "/"),
                })
        return {"rows": rows, "total": total, "truncated": total > len(rows), "kind": kind}

    def get(self, ref: str, *, body: bool = True, max_chars: int = 8000) -> dict:
        kind, slug, path = self.resolve(ref)
        fm, text = F.read_page(path)
        node = f"{kind}/{slug}"
        edges = self.edges() + self.citations()
        backlinks = [e for e in edges if e.get("to") == node]
        outgoing = [e for e in edges if e.get("from") == node]
        result = {
            "kind": kind,
            "slug": slug,
            "path": str(path.relative_to(self.project)).replace("\\", "/"),
            "frontmatter": F.plain_frontmatter(fm),
            "backlinks": backlinks,
            "outEdges": outgoing,
            "truncated": False,
        }
        if body:
            limit = max(500, min(int(max_chars or 8000), 20000))
            result["body"] = text[:limit]
            result["truncated"] = len(text) > limit
        return result

    def edges(self) -> list[dict]:
        return read_jsonl(self.graph_dir / "edges.jsonl")

    def citations(self) -> list[dict]:
        return read_jsonl(self.graph_dir / "citations.jsonl")

    # ---------------- writes ----------------

    def _template(self, kind: str) -> str:
        name = C.kind_dir(kind)
        path = C.BASE_ROOT / "runtime" / "templates" / f"{name}.md.tmpl"
        if path.exists():
            return path.read_text(encoding="utf-8").strip() + "\n"
        return "## Notes\n\n"

    def create(self, kind: str, title: str, *, fields: dict | None = None,
               body: str | None = None, dry_run: bool = False) -> dict:
        kind = C.normalize_kind(kind)
        title = (title or (fields or {}).get("title") or (fields or {}).get("name") or "").strip()
        if not title:
            raise EngineError("E_TITLE_REQUIRED", "title is required")
        provided = dict(fields or {})
        slug = str(provided.pop("slug", "") or C.new_slug(title))
        if not SLUG_RE.match(slug):
            raise EngineError("E_BAD_SLUG", f"invalid slug: {slug}", {"slug": slug})
        path = self.wiki / C.kind_dir(kind) / f"{slug}.md"
        if path.exists():
            raise EngineError("E_EXISTS", f"page already exists: {kind}/{slug}", {"path": str(path)})
        fm = C.defaults(kind)
        fm["slug"] = slug
        if "title" in C.fields(kind) or "title" in C.defaults(kind) or kind in ("papers", "concepts", "topics", "Summary", "foundations"):
            fm["title"] = title
        else:
            fm["name"] = title
        fm.update(provided)
        errors = C.validate_entity(kind, fm)
        if errors:
            raise EngineError("E_VALIDATION", "invalid entity fields", {"errors": errors})
        page_body = body if body is not None else self._template(kind)
        if dry_run:
            return {"dryRun": True, "kind": kind, "slug": slug, "path": str(path), "frontmatter": C.to_plain(fm)}
        atomic_write(self.project, path, F.compose(fm, page_body))
        self.log(f"create {kind}/{slug}", skill="autosci")
        return {"created": True, "kind": kind, "slug": slug, "path": str(path.relative_to(self.project)).replace("\\", "/"),
                "frontmatter": F.plain_frontmatter(fm)}

    def update(self, ref: str, *, set_fields: dict | None = None, append_fields: dict | None = None,
               transition: str | None = None, reason: str = "", dry_run: bool = False) -> dict:
        kind, slug, path = self.resolve(ref)
        fm, body = F.read_page(path)
        before = C.to_plain(fm)
        changed: list[str] = []
        for key, value in (set_fields or {}).items():
            fm[key] = value
            changed.append(key)
        for key, value in (append_fields or {}).items():
            current = fm.get(key)
            if not isinstance(current, list):
                current = []
            values = value if isinstance(value, list) else [value]
            fm[key] = current + [v for v in values if v not in current]
            changed.append(key)
        if transition:
            old = fm.get("status")
            error = C.L.validate_lifecycle_transition(kind, old, transition)
            if error:
                raise EngineError("E_BAD_TRANSITION", error, {"from": old, "to": transition})
            fm["status"] = transition
            if kind == "ideas" and transition in ("validated", "failed"):
                fm["date_resolved"] = C.today()
                if transition == "failed" and reason:
                    fm["failure_reason"] = reason
            if kind == "experiments" and transition in ("completed", "abandoned"):
                fm["date_completed"] = C.today()
            changed.append("status")
        errors = C.validate_entity(kind, fm)
        if errors:
            raise EngineError("E_VALIDATION", "invalid entity fields", {"errors": errors})
        after = C.to_plain(fm)
        if dry_run:
            return {"dryRun": True, "kind": kind, "slug": slug, "changed": sorted(set(changed)), "before": before, "after": after}
        atomic_write(self.project, path, F.compose(fm, body))
        self.log(f"update {kind}/{slug}: {', '.join(sorted(set(changed)))}", skill="autosci")
        return {"updated": True, "kind": kind, "slug": slug, "changed": sorted(set(changed)), "after": after}

    def link(self, from_ref: str, to_ref: str, edge_type: str, *, evidence: str = "",
             confidence: str = "", dry_run: bool = False) -> dict:
        from_kind, from_slug, _ = self.resolve(from_ref)
        to_kind, to_slug, _ = self.resolve(to_ref)
        node_from, node_to = f"{from_kind}/{from_slug}", f"{to_kind}/{to_slug}"
        spec = C.edge_spec(edge_type)
        if not C.L.edge_endpoint_matches(edge_type, from_kind, to_kind):
            raise EngineError("E_BAD_ENDPOINT", f"{edge_type} does not connect {from_kind} -> {to_kind}",
                              {"expected": spec.get("endpoints")})
        attrs = {"evidence": evidence, "confidence": confidence, "source": "manual"}
        errors = C.L.validate_edge_attributes(edge_type, {k: v for k, v in attrs.items() if v})
        if errors:
            raise EngineError("E_BAD_ATTRIBUTE", "invalid edge attributes", {"errors": errors})
        symmetric = bool(C.L.edge_is_symmetric(edge_type))
        if symmetric and node_from > node_to:
            node_from, node_to = node_to, node_from
        if edge_type == "cites":
            path = self.graph_dir / "citations.jsonl"
            record = {"from": node_from, "to": node_to, "type": "cites",
                      "source": "manual", "date": C.today()}
        else:
            path = self.graph_dir / "edges.jsonl"
            record = {"from": node_from, "to": node_to, "type": edge_type,
                      "evidence": evidence, "date": C.today()}
            if confidence:
                record["confidence"] = confidence
            if symmetric:
                record["symmetric"] = True
        for existing in read_jsonl(path):
            if existing.get("from") == node_from and existing.get("to") == node_to and existing.get("type") == edge_type:
                return {"deduped": True, "edge": record}
        if dry_run:
            return {"dryRun": True, "edge": record}
        append_jsonl(self.project, path, record)
        self.log(f"link {node_from} --{edge_type}--> {node_to}", skill="autosci")
        return {"created": True, "edge": record}

    def lint(self, *, fix: bool = False, dry_run: bool = False) -> dict:
        issues = C.lint_mod.lint(self.wiki)
        fixes = []
        if fix:
            fixes = [r.to_dict() for r in C.lint_mod.fix_issues(self.wiki, issues, dry_run=dry_run)]
        payload = [i.to_dict() for i in issues]
        counts = {"error": 0, "warning": 0, "info": 0}
        for issue in issues:
            if issue.level == "🔴":
                counts["error"] += 1
            elif issue.level == "🟡":
                counts["warning"] += 1
            else:
                counts["info"] += 1
        return {"issues": payload, "counts": counts, "fixed": fixes, "dryRun": dry_run}

    def log(self, message: str, skill: str = "autosci") -> dict:
        entry = f"## [{C.today()}] {skill} | {message}\n"
        path = self.wiki / "log.md"
        if not path.exists():
            atomic_write(self.project, path, f"# OmegaWiki Log\n\n{entry}")
        else:
            from .write import append_text
            append_text(self.project, path, entry)
        return {"logged": True, "entry": entry.strip()}

    def log_tail(self, tail: int = 100) -> dict:
        path = self.wiki / "log.md"
        if not path.exists():
            return {"entries": [], "total": 0}
        entries = []
        for line in path.read_text(encoding="utf-8").splitlines():
            match = re.match(r"^## \[(.+?)\] (.+)$", line.strip())
            if match:
                entries.append({"date": match.group(1), "text": match.group(2)})
        tail = max(1, min(int(tail or 100), 2000))
        return {"entries": entries[-tail:], "total": len(entries)}

    def context(self, purpose: str = "general", max_chars: int = 8000) -> dict:
        purpose = purpose if purpose in C.rw.CONTEXT_BUDGETS else "general"
        max_chars = max(1000, min(int(max_chars or 8000), 30000))
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            C.rw.compile_context(str(self.wiki), purpose, max_chars)
        brief_path = self.graph_dir / "context_brief.md"
        brief = brief_path.read_text(encoding="utf-8") if brief_path.exists() else buf.getvalue()
        sections = [line[3:].strip() for line in brief.splitlines() if line.startswith("## ")]
        return {"purpose": purpose, "brief": brief, "sections": sections, "truncated": len(brief) > max_chars}

    def run_tool(self, tool: str, args: list[str] | None = None) -> dict:
        import subprocess
        import sys as _sys
        allow = {
            "hiera": ("-m", "tools.hiera.cli"),
            "remote": ("tools/remote.py",),
            "reset": ("tools/reset_wiki.py",),
            "poster": ("tools/poster.py",),
            "rasterize": ("tools/rasterize_latex.py",),
            "send_email": ("tools/send_email.py",),
            "wiki2dag": ("tools/wiki2dag.py",),
            "fetch_s2": ("tools/fetch_s2.py",),
            "fetch_deepxiv": ("tools/fetch_deepxiv.py",),
            "fetch_wikipedia": ("tools/fetch_wikipedia.py",),
            "fetch_arxiv": ("tools/fetch_arxiv.py",),
            "daily_arxiv": ("tools/daily_arxiv.py",),
            "discover": ("tools/discover.py",),
            "backfill_citations": ("tools/backfill_citations.py",),
        }
        if tool not in allow:
            raise EngineError("E_BAD_TOOL", f"tool not allowed: {tool}", {"valid": sorted(allow)})
        root = Path(__file__).resolve().parents[2]
        argv = [str(item) for item in (args or []) if isinstance(item, (str, int, float))]
        if tool == "hiera":
            command = [_sys.executable, *allow[tool], "--project", str(self.project), *argv]
            cwd = root
        elif tool in ("remote", "reset", "poster", "rasterize", "send_email", "wiki2dag",
                      "fetch_s2", "fetch_deepxiv", "fetch_wikipedia", "fetch_arxiv", "daily_arxiv", "discover",
                      "backfill_citations"):
            command = [_sys.executable, str(root / allow[tool][0]), *argv]
            cwd = self.project
            if tool == "reset" and not any(str(a).startswith("--project-root") for a in argv):
                command.extend(["--project-root", str(self.project)])
        else:
            raise EngineError("E_BAD_TOOL", "unsupported tool")
        try:
            env = os.environ.copy()
            if tool == "hiera":
                env["AUTOSCI_TOOLS_ROOT"] = str(root)
            completed = subprocess.run(command, cwd=str(cwd), capture_output=True, text=True,
                                       timeout=300, encoding="utf-8", errors="replace", env=env)
        except subprocess.TimeoutExpired as exc:
            raise EngineError("E_TOOL_TIMEOUT", f"{tool} timed out after 300s") from exc
        return {
            "tool": tool,
            "command": command,
            "code": completed.returncode,
            "ok": completed.returncode == 0,
            "stdout": (completed.stdout or "")[-30000:],
            "stderr": (completed.stderr or "")[-12000:],
        }

    def regenerate(self, kind: str) -> dict:
        mapping = {
            "index": "rebuild_index",
            "context-brief": "rebuild_context_brief",
            "open-questions": "rebuild_open_questions",
        }
        name = mapping.get(kind)
        if not name:
            raise EngineError("E_BAD_KIND", f"unknown regenerate kind: {kind}", {"valid": sorted(mapping)})
        frame = getattr(C.rw, name, None)
        if not frame:
            raise EngineError("E_NO_ENGINE", f"missing research_wiki.{name}")
        output = io.StringIO()
        try:
            with contextlib.redirect_stdout(output), contextlib.redirect_stderr(output):
                frame(str(self.wiki))
        except Exception as exc:
            raise EngineError("E_REGENERATE", f"{name} failed: {exc}") from exc
        return {"kind": kind, "ok": True, "stdout": output.getvalue()[-4000:]}

    def maturity(self) -> dict:
        counts = self.counts()
        return {
            "counts": counts,
            "papers": counts.get("papers", 0),
            "ideas": counts.get("ideas", 0),
            "methods": counts.get("methods", 0),
            "experiments": counts.get("experiments", 0),
            "thresholds": {"papers_warm": 5, "papers_hot": 20, "ideas_warm": 5, "ideas_hot": 15},
        }

    def tags(self) -> dict:
        counts: dict[str, int] = {}
        entities = []
        for kind in C.L.ENTITIES:
            for path, fm, _ in self._pages(kind):
                tags = [str(tag) for tag in (fm.get("tags") or []) if str(tag).strip()]
                for tag in tags:
                    counts[tag] = counts.get(tag, 0) + 1
                if tags:
                    entities.append({"kind": kind, "slug": path.stem,
                                     "title": fm.get("title") or fm.get("name") or path.stem,
                                     "tags": tags})
        rows = [{"tag": tag, "count": count} for tag, count in counts.items()]
        rows.sort(key=lambda item: (-item["count"], item["tag"].lower()))
        return {"tags": rows, "entities": entities, "total": len(rows)}

    def dashboard(self) -> dict:
        counts = self.counts()

        def rows(kind: str, pick, limit: int = 120):
            out = []
            for path, fm, _ in self._pages(kind):
                item = {"slug": path.stem, "kind": kind}
                item.update(pick(fm, path))
                out.append(item)
                if len(out) >= limit:
                    break
            return out

        checkpoints = self.checkpoints()
        open_questions = ""
        gap_path = self.graph_dir / "open_questions.md"
        if gap_path.exists():
            open_questions = gap_path.read_text(encoding="utf-8")[:20000]
        return {
            "counts": counts,
            "git": self.git_state(),
            "methods": rows("methods", lambda fm, path: {
                "name": fm.get("name") or fm.get("title") or path.stem,
                "type": fm.get("type") or "other",
                "tags": fm.get("tags") or [],
            }),
            "experiments": rows("experiments", lambda fm, path: {
                "title": fm.get("title") or path.stem,
                "status": fm.get("status") or "planned",
                "linked_idea": fm.get("linked_idea"),
                "metrics": fm.get("metrics") or [],
                "key_result": fm.get("key_result"),
            }),
            "ideas": rows("ideas", lambda fm, path: {
                "title": fm.get("title") or path.stem,
                "status": fm.get("status") or "proposed",
                "priority": fm.get("priority"),
                "novelty_score": fm.get("novelty_score"),
                "target_venue": fm.get("target_venue"),
            }),
            "papers": rows("papers", lambda fm, path: {
                "title": fm.get("title") or path.stem,
                "importance": fm.get("importance"),
                "tags": fm.get("tags") or [],
                "year": fm.get("year"),
            }, 200),
            "openQuestions": open_questions,
            "log": self.log_tail(30),
            "checkpoints": checkpoints.get("checkpoints", []),
        }

    def search_all(self, query: str = "", limit: int = 80) -> dict:
        query = (query or "").strip().lower()
        limit = max(1, min(int(limit or 80), 300))
        rows = []
        for kind in C.L.ENTITIES:
            for path, fm, _ in self._pages(kind):
                title = str(fm.get("title") or fm.get("name") or path.stem)
                tags = " ".join(str(tag) for tag in (fm.get("tags") or []))
                hay = f"{title} {path.stem} {tags} {fm.get('tldr', '')}".lower()
                if query and query not in hay:
                    continue
                rows.append({"kind": kind, "slug": path.stem, "title": title,
                             "status": fm.get("status"), "tags": fm.get("tags") or []})
                if len(rows) >= limit:
                    return {"rows": rows, "total": len(rows), "truncated": True, "query": query}
        return {"rows": rows, "total": len(rows), "truncated": False, "query": query}

    def checkpoints(self, name: str = "") -> dict:
        directory = self.project / ".checkpoints"
        if name:
            if not re.match(r"^discover-[A-Za-z0-9._-]+\.json$", name):
                raise EngineError("E_BAD_CHECKPOINT", "invalid checkpoint name")
            path = (directory / name).resolve()
            try:
                path.relative_to(directory.resolve())
            except ValueError:
                raise EngineError("E_PATH", "path escapes checkpoints directory") from None
            if not path.is_file():
                raise EngineError("E_NOT_FOUND", f"checkpoint not found: {name}")
            if path.stat().st_size > 2 * 1024 * 1024:
                raise EngineError("E_TOO_LARGE", "checkpoint larger than 2 MiB")
            try:
                return {"name": name, "data": json.loads(path.read_text(encoding="utf-8", errors="replace"))}
            except json.JSONDecodeError as exc:
                raise EngineError("E_BAD_CHECKPOINT", f"invalid checkpoint JSON: {exc}") from exc
        items = []
        if directory.is_dir():
            for path in sorted(directory.glob("discover-*.json"), key=lambda item: item.stat().st_mtime, reverse=True):
                try:
                    stat = path.stat()
                except OSError:
                    continue
                items.append({"name": path.name, "size": stat.st_size, "mtime": int(stat.st_mtime)})
        return {"checkpoints": items}

    def graph(self, *, kinds: list[str] | None = None, edge_types: list[str] | None = None,
              limit: int = 500) -> dict:
        kinds = [C.normalize_kind(k) for k in kinds] if kinds else list(C.L.ENTITIES)
        edge_types = set(edge_types) if edge_types else None
        nodes = []
        for kind in kinds:
            for path, fm, _ in self._pages(kind):
                nodes.append({
                    "id": f"{kind}/{path.stem}",
                    "kind": kind,
                    "label": fm.get("title") or fm.get("name") or path.stem,
                    "status": fm.get("status"),
                })
        edges = []
        for edge in self.edges() + self.citations():
            if edge_types and edge.get("type") not in edge_types:
                continue
            edges.append(edge)
        limit = max(1, min(int(limit or 500), 2000))
        return {"nodes": nodes[:limit], "edges": edges[:limit], "totalNodes": len(nodes), "totalEdges": len(edges)}

    def init(self, topic: str = "") -> dict:
        C.rw.init_wiki(str(self.wiki))
        if topic:
            self.log(f"init topic: {topic}", skill="autosci")
        return {"initialized": True, "workspace": str(self.project), "wiki": str(self.wiki)}

    # ---------------- git ----------------

    def git(self, action: str, *, message: str = "", paths: list[str] | None = None,
            branch: str = "", limit: int = 20) -> dict:
        if action == "status":
            return git_ops.status(self.project)
        if action == "diff":
            return git_ops.diff(self.project)
        if action == "log":
            return git_ops.log(self.project, limit)
        if action == "branches":
            return git_ops.branches(self.project)
        if action == "commit":
            return git_ops.commit(self.project, message, paths)
        if action == "checkout":
            return git_ops.checkout(self.project, branch)
        if action == "remote":
            return {"remotes": git_ops.status(self.project).get("remotes", [])}
        raise EngineError("E_UNKNOWN_ACTION", f"unknown git action: {action}")

    def worktree(self, action: str, *, name: str = "", from_rev: str = "",
                 path: str = "", branch: str = "") -> dict:
        if action == "create":
            return git_ops.worktree_create(self.project, name, from_rev)
        if action == "list":
            return git_ops.worktree_list(self.project)
        if action == "remove":
            return git_ops.worktree_remove(self.project, path)
        if action == "restore":
            return git_ops.worktree_restore(self.project, path, branch)
        if action == "prune":
            from . import git_ops as go
            go._run(self.project, "worktree", "prune")
            return {"pruned": True}
        raise EngineError("E_UNKNOWN_ACTION", f"unknown worktree action: {action}")

    def merge(self, branches: list[str], base: str = "", abort: bool = False) -> dict:
        if abort:
            return git_ops.abort_merge(self.project)
        base = base or (git_ops.status(self.project).get("branch") or "main")
        result = git_ops.merge(self.project, branches, base)
        if result["conflicts"]:
            return result
        warnings = []
        for name, fn in (
            ("dedup-edges", lambda: C.rw.dedup_edges(str(self.wiki))),
            ("dedup-citations", lambda: C.rw.dedup_citations(str(self.wiki))),
            ("rebuild-index", lambda: C.rw.rebuild_index(str(self.wiki))),
            ("rebuild-context-brief", lambda: C.rw.rebuild_context_brief(str(self.wiki))),
            ("rebuild-open-questions", lambda: C.rw.rebuild_open_questions(str(self.wiki))),
        ):
            try:
                with contextlib.redirect_stdout(io.StringIO()):
                    fn()
            except Exception as exc:  # noqa: BLE001
                warnings.append(f"{name}: {exc}")
        try:
            self.log(f"merge {', '.join(branches)} into {base}", skill="autosci")
            commit = git_ops.commit(self.project, "autosci(merge): post-merge rebuild")
            result["commit"] = commit
        except EngineError as exc:
            warnings.append(f"post-merge commit: {exc.message}")
        result["warnings"] = warnings
        return result

    def publish(self, branch: str, *, push: bool = True, pr: bool = False,
                title: str = "", body: str = "", base: str = "",
                token: str = "") -> dict:
        if not base:
            base = git_ops.status(self.project).get("defaultBranch") or "main"
        result = {"pushed": False, "pr": None}
        if push:
            result["push"] = git_ops.push(self.project, branch, token=token)
            result["pushed"] = True
        if pr:
            result["pr"] = git_ops.create_pr(self.project, branch, base,
                                             title or f"AutoSci: {branch}", body or "", token=token)
        return result

    def archive(self, tag: str, *, bundle: bool = True) -> dict:
        return git_ops.archive(self.project, tag, bundle)

    # ---------------- ingest / discover ----------------

    def discover(self, query: str, limit: int = 10) -> dict:
        query = (query or "").strip()
        if not query:
            raise EngineError("E_BAD_QUERY", "query is required")
        candidates = I.search_arxiv(query, limit)
        return {"query": query, "candidates": candidates, "count": len(candidates)}

    def ingest(self, source: str, *, title: str = "", tags: list[str] | None = None,
               concepts: list[str] | None = None, dry_run: bool = False) -> dict:
        source = (source or "").strip()
        if not source:
            raise EngineError("E_BAD_SOURCE", "source is required")
        tags = list(tags or ["auto-ingest"])
        fields: dict = {"tags": tags}
        warnings: list[str] = []
        identifier = I.arxiv_id(source)
        if identifier:
            meta = I.fetch_arxiv(identifier)
            title = title or meta["title"]
            summary = meta["summary"]
            fields["arxiv"] = identifier
            if summary:
                fields["tldr"] = summary[:300]
            body = (
                f"## Abstract\n\n{summary}\n\n"
                f"## Links\n\n- arXiv: <{meta['url']}>\n"
                f"- Authors: {', '.join(meta['authors'])}\n"
                f"- Published: {meta['published']}\n"
            )
            origin = f"arXiv:{identifier}"
        else:
            path = Path(source)
            if not path.is_absolute():
                path = (self.project / path).resolve()
            title_from_source, text, source_type = I.read_source(path)
            title = title or title_from_source
            fields["source_type"] = source_type
            text = I.clean_text(text)
            body = (
                f"## Extracted text\n\n{text}\n\n"
                f"## Links\n\n- Source: `{path}`\n"
            )
            origin = str(path)
        kind = "paper"
        try:
            paper = self.create("papers", title, fields=fields, body=body, dry_run=dry_run)
        except EngineError as exc:
            if exc.code != "E_EXISTS":
                raise
            slug = C.new_slug(title)
            paper = {"created": False, "kind": "papers", "slug": slug, "existing": True}
        created_concepts = []
        if concepts:
            for concept_title in concepts:
                concept_title = str(concept_title).strip()
                if not concept_title:
                    continue
                try:
                    concept = self.create("concepts", concept_title,
                                          fields={"tags": tags, "maturity": "active"},
                                          body=f"## Definition\n\nIntroduced or used by {origin}.\n",
                                          dry_run=dry_run)
                    created_concepts.append(concept["slug"])
                    concept_ref = f"concepts/{concept['slug']}"
                except EngineError as exc:
                    if exc.code != "E_EXISTS":
                        warnings.append(f"concept {concept_title}: {exc.message}")
                        continue
                    concept_ref = f"concepts/{C.new_slug(concept_title)}"
                if not dry_run:
                    try:
                        self.link(paper["slug"] if "/" in paper["slug"] else f"papers/{paper['slug']}",
                                  concept_ref, "uses_concept",
                                  evidence=f"Ingested from {origin}", confidence="medium")
                    except EngineError as exc:
                        warnings.append(f"link {concept_title}: {exc.message}")
        if not dry_run:
            self.log(f"ingest {paper.get('slug')} from {origin}", skill="autosci")
        return {"paper": paper, "concepts": created_concepts, "warnings": warnings, "origin": origin}



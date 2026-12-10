"""Read-only file listing and preview conversion for the Research view.

Kept outside workspace.py because it is presentation-only: no wiki mutation.
"""
from __future__ import annotations

import csv
import html
import io
import json
import mimetypes
from pathlib import Path

from .contract import EngineError

TEXT_EXT = {
    ".txt", ".md", ".markdown", ".rst", ".tex", ".bib", ".py", ".js", ".jsx", ".ts", ".tsx",
    ".json", ".yaml", ".yml", ".toml", ".ini", ".cfg", ".sh", ".ps1", ".bat", ".c", ".h",
    ".cpp", ".hpp", ".java", ".go", ".rs", ".rb", ".php", ".sql", ".css", ".scss", ".xml",
    ".jsonl", ".ndjson", ".log", ".r", ".m", ".jl", ".lua", ".vue", ".svelte",
}
IMAGE_EXT = {".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp", ".svg", ".ico"}
RAW_EXT = IMAGE_EXT | {".pdf", ".html", ".htm"}
SKIP_DIRS = {".git", ".autosci", "node_modules", "__pycache__", ".venv", "venv", "dist", "build", ".next", "archive"}


def _safe(root: Path, rel: str) -> Path:
    root = root.resolve()
    candidate = (root / (rel or "")).resolve()
    if candidate != root and root not in candidate.parents:
        raise EngineError("E_PATH", "path escapes the workspace")
    return candidate


def list_dir(root: Path, rel: str = "") -> dict:
    target = _safe(root, rel)
    if not target.exists():
        raise EngineError("E_NOT_FOUND", f"not found: {rel}")
    if not target.is_dir():
        raise EngineError("E_NOT_DIR", f"not a directory: {rel}")
    entries = []
    for child in sorted(target.iterdir(), key=lambda item: (not item.is_dir(), item.name.lower())):
        if child.name in SKIP_DIRS or child.name.startswith(".git"):
            continue
        try:
            stat = child.stat()
        except OSError:
            continue
        entries.append({
            "name": child.name,
            "path": str(child.relative_to(root)).replace("\\", "/"),
            "kind": "dir" if child.is_dir() else "file",
            "size": None if child.is_dir() else stat.st_size,
            "mtime": int(stat.st_mtime),
        })
    return {"path": rel.replace("\\", "/"), "entries": entries}


def _table(rows: list[list[str]]) -> str:
    if not rows:
        return "<p class='muted'>empty</p>"
    head = "".join(f"<th>{html.escape(str(cell))}</th>" for cell in rows[0])
    body = "".join(
        "<tr>" + "".join(f"<td>{html.escape(str(cell))}</td>" for cell in row) + "</tr>"
        for row in rows[1:201]
    )
    return f"<table><thead><tr>{head}</tr></thead><tbody>{body}</tbody></table>"


def _docx(path: Path) -> str:
    import docx
    document = docx.Document(str(path))
    parts = []
    for paragraph in document.paragraphs:
        text = paragraph.text.strip()
        if not text:
            continue
        style = (paragraph.style.name or "").lower()
        if "heading" in style:
            parts.append(f"<h3>{html.escape(text)}</h3>")
        else:
            parts.append(f"<p>{html.escape(text)}</p>")
    for index, table in enumerate(document.tables):
        rows = [[cell.text for cell in row.cells] for row in table.rows]
        parts.append(f"<h4>Table {index + 1}</h4>" + _table(rows))
    return "".join(parts) or "<p class='muted'>empty document</p>"


def _xlsx(path: Path) -> str:
    import openpyxl
    workbook = openpyxl.load_workbook(str(path), read_only=True, data_only=True)
    parts = []
    for sheet in workbook.worksheets[:3]:
        rows = []
        for index, row in enumerate(sheet.iter_rows(values_only=True)):
            if index > 200:
                break
            rows.append(["" if value is None else value for value in row])
        parts.append(f"<h3>{html.escape(sheet.title)}</h3>" + _table(rows))
    workbook.close()
    return "".join(parts) or "<p class='muted'>empty workbook</p>"


def _pptx(path: Path) -> str:
    from pptx import Presentation
    presentation = Presentation(str(path))
    parts = []
    for index, slide in enumerate(presentation.slides, 1):
        texts = []
        for shape in slide.shapes:
            if getattr(shape, "has_text_frame", False) and shape.text.strip():
                texts.append(html.escape(shape.text.strip()).replace("\n", "<br>"))
        parts.append(f"<h3>Slide {index}</h3><p>{'<br>'.join(texts) or '<span class=muted>no text</span>'}</p>")
    return "".join(parts) or "<p class='muted'>empty presentation</p>"


def _csv(path: Path) -> str:
    text = path.read_text(encoding="utf-8", errors="replace")
    reader = csv.reader(io.StringIO(text))
    rows = []
    for index, row in enumerate(reader):
        if index > 200:
            break
        rows.append(row)
    return _table(rows)


def _ipynb(path: Path) -> str:
    data = json.loads(path.read_text(encoding="utf-8", errors="replace"))
    parts = []
    for cell in data.get("cells", []):
        source = "".join(cell.get("source", []))
        if cell.get("cell_type") == "markdown":
            parts.append(f"<pre class='md'>{html.escape(source)}</pre>")
        else:
            parts.append(f"<pre class='code'>{html.escape(source)}</pre>")
    return "".join(parts) or "<p class='muted'>empty notebook</p>"


def preview_file(root: Path, rel: str) -> dict:
    path = _safe(root, rel)
    if not path.exists() or not path.is_file():
        raise EngineError("E_NOT_FOUND", f"not found: {rel}")
    suffix = path.suffix.lower()
    if suffix in IMAGE_EXT:
        return {"path": rel, "kind": "image", "mime": mimetypes.guess_type(path.name)[0] or "application/octet-stream"}
    if suffix == ".pdf":
        return {"path": rel, "kind": "pdf", "mime": "application/pdf"}
    if suffix in (".html", ".htm"):
        return {"path": rel, "kind": "html-raw", "mime": "text/html"}
    if suffix in TEXT_EXT:
        text = path.read_text(encoding="utf-8", errors="replace")
        return {"path": rel, "kind": "text", "text": text[:200000], "truncated": len(text) > 200000,
                "language": suffix.lstrip(".")}
    if suffix == ".docx":
        return {"path": rel, "kind": "html", "html": _docx(path)}
    if suffix in (".xlsx", ".xlsm"):
        return {"path": rel, "kind": "html", "html": _xlsx(path)}
    if suffix == ".pptx":
        return {"path": rel, "kind": "html", "html": _pptx(path)}
    if suffix == ".csv":
        return {"path": rel, "kind": "html", "html": _csv(path)}
    if suffix == ".ipynb":
        return {"path": rel, "kind": "html", "html": _ipynb(path)}
    return {"path": rel, "kind": "binary", "mime": mimetypes.guess_type(path.name)[0] or "application/octet-stream",
            "size": path.stat().st_size}

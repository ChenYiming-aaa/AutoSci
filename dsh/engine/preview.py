"""Read-only file listing and preview conversion for the Research view.

Kept outside workspace.py because it is presentation-only: no wiki mutation.
"""
from __future__ import annotations

import base64
import csv
import hashlib
import html
import io
import json
import mimetypes
import os
import re
import threading
from pathlib import Path

from .contract import EngineError

OFFICE_EXT = {".docx", ".xlsx", ".pptx", ".doc", ".xls", ".ppt"}
_OFFICE_LOCK = threading.Lock()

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


def _color(value) -> str | None:
    if value is None:
        return None
    text = str(value).strip()
    if text.startswith("#"):
        return text if len(text) in (4, 7) else None
    if len(text) == 8:
        text = text[2:]
    return f"#{text}" if len(text) == 6 else None


def _sheet_number(value, number_format: str) -> str:
    if value is None:
        return ""
    try:
        if isinstance(value, (int, float)) and not isinstance(value, bool):
            fmt = (number_format or "").lower()
            if "%" in fmt:
                return f"{value * 100:.1f}%"
            if "0.00" in fmt:
                return f"{value:.2f}"
            if "0.0" in fmt:
                return f"{value:.1f}"
            if float(value).is_integer():
                return str(int(value))
    except Exception:
        pass
    return str(value)


def _xlsx_sheets(path: Path) -> dict:
    import openpyxl
    from openpyxl.utils import get_column_letter
    workbook = openpyxl.load_workbook(str(path), data_only=True, read_only=False)
    sheets = []
    try:
        for sheet in workbook.worksheets[:6]:
            max_row = min(max(sheet.max_row or 1, 1), 201)
            max_col = min(max(sheet.max_column or 1, 1), 40)
            rows = []
            for row in sheet.iter_rows(min_row=1, max_row=max_row, min_col=1, max_col=max_col):
                cells = []
                for cell in row:
                    style = {}
                    try:
                        if cell.font and cell.font.bold:
                            style["bold"] = True
                        if cell.font and cell.font.italic:
                            style["italic"] = True
                        if cell.font and cell.font.color and cell.font.color.rgb:
                            color = _color(cell.font.color.rgb)
                            if color:
                                style["color"] = color
                        if cell.fill and cell.fill.fill_type and cell.fill.fgColor and cell.fill.fgColor.rgb:
                            color = _color(cell.fill.fgColor.rgb)
                            if color:
                                style["bg"] = color
                        if cell.alignment:
                            if cell.alignment.horizontal:
                                style["align"] = cell.alignment.horizontal
                            if cell.alignment.wrap_text:
                                style["wrap"] = True
                    except Exception:
                        pass
                    value = _sheet_number(cell.value, cell.number_format)
                    if style:
                        cells.append({"v": value, "s": style})
                    else:
                        cells.append({"v": value})
                rows.append(cells)
            widths = []
            for index in range(1, max_col + 1):
                letter = get_column_letter(index)
                width = sheet.column_dimensions[letter].width or 8.43
                widths.append(max(56, min(380, int(width * 7.2))))
            merges = [str(item) for item in sheet.merged_cells.ranges][:100]
            sheets.append({
                "name": sheet.title,
                "widths": widths,
                "rows": rows,
                "merges": merges,
                "truncated": (sheet.max_row or 0) > 200 or (sheet.max_column or 0) > 40,
                "rowsTotal": sheet.max_row or 0,
                "colsTotal": sheet.max_column or 0,
            })
    finally:
        workbook.close()
    return {"kind": "sheet", "source": "xlsx", "sheets": sheets}


def _csv_sheet(path: Path) -> dict:
    text = path.read_text(encoding="utf-8", errors="replace")
    try:
        dialect = csv.Sniffer().sniff(text[:4096])
        reader = csv.reader(io.StringIO(text), dialect)
    except Exception:
        reader = csv.reader(io.StringIO(text))
    rows = []
    for index, row in enumerate(reader):
        if index > 200:
            break
        cells = []
        for value in row[:40]:
            cells.append({"v": value, "s": {"bold": True}} if index == 0 else {"v": value})
        rows.append(cells)
    width = max((len(row) for row in rows), default=1)
    widths = []
    for index in range(max(1, min(width, 40))):
        longest = max((len(str(row[index].get("v", ""))) for row in rows if index < len(row)), default=8)
        widths.append(max(70, min(380, longest * 8 + 24)))
    return {"kind": "sheet", "source": "csv", "sheets": [{
        "name": path.stem, "widths": widths, "rows": rows, "merges": [],
        "truncated": len(rows) > 200, "rowsTotal": len(rows), "colsTotal": width,
    }]}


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


def _word_html(root: Path, path: Path) -> str | None:
    """Word -> filtered HTML with local images inlined as data URLs."""
    if os.name != "nt":
        return None
    try:
        import pythoncom
        import win32com.client
    except ImportError:
        return None
    stat = path.stat()
    key = hashlib.sha1(f"word|{path.resolve()}|{stat.st_mtime_ns}|{stat.st_size}".encode()).hexdigest()[:20]
    cache = root / ".autosci" / "preview" / f"word-{key}"
    cache.mkdir(parents=True, exist_ok=True)
    target = cache / "document.htm"
    if not target.exists() or target.stat().st_size == 0:
        with _OFFICE_LOCK:
            if not target.exists() or target.stat().st_size == 0:
                pythoncom.CoInitialize()
                app = None
                opened = None
                try:
                    app = win32com.client.DispatchEx("Word.Application")
                    app.Visible = False
                    app.DisplayAlerts = 0
                    try:
                        app.AutomationSecurity = 3
                    except Exception:
                        pass
                    opened = app.Documents.Open(str(path), ReadOnly=True)
                    opened.SaveAs2(str(target), FileFormat=10)  # wdFormatFilteredHTML
                    opened.Close(False)
                    opened = None
                except Exception:
                    return None
                finally:
                    try:
                        if opened is not None:
                            opened.Close(False)
                    except Exception:
                        pass
                    try:
                        if app is not None:
                            app.Quit()
                    except Exception:
                        pass
                    pythoncom.CoUninitialize()
    try:
        text = target.read_text(encoding="gb18030", errors="replace")
    except Exception:
        text = target.read_text(encoding="utf-8", errors="replace")
    text = re.sub(r"charset=[^\"'>]+", "charset=utf-8", text, count=1, flags=re.I)
    text = re.sub(r"<script[\s\S]*?</script>", "", text, flags=re.I)

    def inline(match: re.Match) -> str:
        src = match.group(1)
        if src.startswith(("http:", "https:", "data:", "file:")):
            return match.group(0)
        candidate = (cache / src).resolve()
        if cache.resolve() not in candidate.parents or not candidate.is_file():
            return match.group(0)
        mime = mimetypes.guess_type(candidate.name)[0] or "application/octet-stream"
        data = base64.b64encode(candidate.read_bytes()).decode()
        return f'src="data:{mime};base64,{data}"'

    return re.sub(r'src="([^"]+)"', inline, text, flags=re.I)


def _ppt_slides(root: Path, path: Path) -> dict | None:
    """PowerPoint -> one PNG per slide, returned as data URLs."""
    if os.name != "nt":
        return None
    try:
        import pythoncom
        import win32com.client
    except ImportError:
        return None
    stat = path.stat()
    key = hashlib.sha1(f"slides|{path.resolve()}|{stat.st_mtime_ns}|{stat.st_size}".encode()).hexdigest()[:20]
    cache = root / ".autosci" / "preview" / f"slides-{key}"
    cache.mkdir(parents=True, exist_ok=True)
    files = sorted(cache.glob("slide-*.png"), key=lambda item: int(re.search(r"slide-(\d+)", item.name).group(1)))
    if not files:
        with _OFFICE_LOCK:
            files = sorted(cache.glob("slide-*.png"), key=lambda item: int(re.search(r"slide-(\d+)", item.name).group(1)))
            if not files:
                pythoncom.CoInitialize()
                app = None
                presentation = None
                try:
                    app = win32com.client.DispatchEx("PowerPoint.Application")
                    try:
                        app.AutomationSecurity = 3
                    except Exception:
                        pass
                    try:
                        presentation = app.Presentations.Open(str(path), ReadOnly=True, WithWindow=False)
                    except Exception:
                        presentation = app.Presentations.Open(str(path), ReadOnly=True)
                    for index, slide in enumerate(presentation.Slides, 1):
                        if index > 80:
                            break
                        slide.Export(str(cache / f"slide-{index}.png"), "PNG", 1280, 720)
                    presentation.Close()
                    presentation = None
                except Exception:
                    return None
                finally:
                    try:
                        if presentation is not None:
                            presentation.Close()
                    except Exception:
                        pass
                    try:
                        if app is not None:
                            app.Quit()
                    except Exception:
                        pass
                    pythoncom.CoUninitialize()
                files = sorted(cache.glob("slide-*.png"), key=lambda item: int(re.search(r"slide-(\d+)", item.name).group(1)))
    if not files:
        return None
    slides = []
    for index, file in enumerate(files[:80], 1):
        data = base64.b64encode(file.read_bytes()).decode()
        slides.append({"index": index, "image": f"data:image/png;base64,{data}"})
    return {"kind": "slides", "slides": slides, "count": len(slides)}


def _office_pdf(root: Path, path: Path) -> str | None:
    """Render a Word/Excel/PowerPoint file to PDF with installed Microsoft Office.

    Uses COM automation on Windows. Results are cached under .autosci/preview and
    keyed by path + mtime + size, so repeated previews are instant.
    """
    if os.name != "nt":
        return None
    try:
        import pythoncom
        import win32com.client
    except ImportError:
        return None
    stat = path.stat()
    key = hashlib.sha1(f"{path.resolve()}|{stat.st_mtime_ns}|{stat.st_size}".encode()).hexdigest()[:20]
    cache_dir = root / ".autosci" / "preview"
    cache_dir.mkdir(parents=True, exist_ok=True)
    target = cache_dir / f"{key}.pdf"
    if target.exists() and target.stat().st_size > 0:
        return str(target)
    suffix = path.suffix.lower()
    with _OFFICE_LOCK:
        if target.exists() and target.stat().st_size > 0:
            return str(target)
        pythoncom.CoInitialize()
        app = None
        opened = None
        try:
            if suffix in (".docx", ".doc"):
                app = win32com.client.DispatchEx("Word.Application")
                app.Visible = False
                app.DisplayAlerts = 0
                try:
                    app.AutomationSecurity = 3
                except Exception:
                    pass
                opened = app.Documents.Open(str(path), ReadOnly=True)
                opened.ExportAsFixedFormat(str(target), 17)
                opened.Close(False)
                opened = None
            elif suffix in (".xlsx", ".xls"):
                app = win32com.client.DispatchEx("Excel.Application")
                app.Visible = False
                app.DisplayAlerts = False
                try:
                    app.AutomationSecurity = 3
                except Exception:
                    pass
                opened = app.Workbooks.Open(str(path), ReadOnly=True)
                opened.ExportAsFixedFormat(0, str(target))
                opened.Close(False)
                opened = None
            elif suffix in (".pptx", ".ppt"):
                app = win32com.client.DispatchEx("PowerPoint.Application")
                try:
                    app.AutomationSecurity = 3
                except Exception:
                    pass
                try:
                    opened = app.Presentations.Open(str(path), ReadOnly=True, WithWindow=False)
                except Exception:
                    opened = app.Presentations.Open(str(path), ReadOnly=True)
                opened.SaveAs(str(target), 32)
                opened.Close()
                opened = None
        except Exception:
            return None
        finally:
            try:
                if opened is not None:
                    opened.Close(False)
            except Exception:
                pass
            try:
                if app is not None:
                    app.Quit()
            except Exception:
                pass
            pythoncom.CoUninitialize()
    return str(target) if target.exists() and target.stat().st_size > 0 else None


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
        word = _word_html(root, path)
        if word:
            return {"path": rel, "kind": "word-html", "html": word}
        rendered = _office_pdf(root, path)
        if rendered:
            return {"path": rel, "kind": "pdf", "mime": "application/pdf", "file": rendered, "converted": True}
        return {"path": rel, "kind": "html", "html": _docx(path)}
    if suffix == ".pptx":
        slides = _ppt_slides(root, path)
        if slides:
            return {"path": rel, **slides}
        rendered = _office_pdf(root, path)
        if rendered:
            return {"path": rel, "kind": "pdf", "mime": "application/pdf", "file": rendered, "converted": True}
        return {"path": rel, "kind": "html", "html": _pptx(path)}
    if suffix in (".doc", ".ppt", ".xls"):
        rendered = _office_pdf(root, path)
        if rendered:
            return {"path": rel, "kind": "pdf", "mime": "application/pdf", "file": rendered, "converted": True}
    if suffix in (".xlsx", ".xlsm"):
        return {"path": rel, **_xlsx_sheets(path)}
    if suffix == ".csv":
        return {"path": rel, **_csv_sheet(path)}
    if suffix == ".ipynb":
        return {"path": rel, "kind": "html", "html": _ipynb(path)}
    return {"path": rel, "kind": "binary", "mime": mimetypes.guess_type(path.name)[0] or "application/octet-stream",
            "size": path.stat().st_size}

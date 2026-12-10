"""Source ingestion helpers: local PDF/TeX/text and arXiv metadata."""
from __future__ import annotations

import re
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

from .contract import EngineError

ARXIV_API = "https://export.arxiv.org/api/query"
ATOM = {"a": "http://www.w3.org/2005/Atom"}
ARXIV_ID = re.compile(r"(?:(?:arxiv\.org/(?:abs|pdf)/)|(?:arxiv:))?\s*(\d{4}\.\d{4,5})(?:v\d+)?", re.I)


def arxiv_id(source: str) -> str | None:
    match = ARXIV_ID.search(source or "")
    return match.group(1) if match else None


def _get(url: str, timeout: int = 30) -> bytes:
    request = urllib.request.Request(url, headers={"user-agent": "AutoSci-DSH/0.1"})
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return response.read()
    except Exception as exc:  # noqa: BLE001
        raise EngineError("E_NETWORK", f"request failed: {url}: {exc}") from exc


def _entry(node) -> dict:
    def text(tag):
        found = node.find(f"a:{tag}", ATOM)
        return (found.text or "").strip() if found is not None else ""

    link = ""
    for child in node.findall("a:link", ATOM):
        if child.get("rel") == "alternate":
            link = child.get("href", "")
            break
    return {
        "id": text("id").rsplit("/", 1)[-1],
        "title": " ".join(text("title").split()),
        "summary": " ".join(text("summary").split()),
        "published": text("published"),
        "updated": text("updated"),
        "url": link or text("id"),
        "authors": [name.text.strip() for name in node.findall("a:author/a:name", ATOM) if name.text],
    }


def fetch_arxiv(identifier: str) -> dict:
    url = f"{ARXIV_API}?{urllib.parse.urlencode({'id_list': identifier, 'max_results': 1})}"
    root = ET.fromstring(_get(url))
    entries = root.findall("a:entry", ATOM)
    if not entries:
        raise EngineError("E_ARXIV_NOT_FOUND", f"arXiv id not found: {identifier}")
    entry = _entry(entries[0])
    entry["arxiv"] = identifier
    return entry


def search_arxiv(query: str, limit: int = 10) -> list[dict]:
    limit = max(1, min(int(limit or 10), 30))
    params = urllib.parse.urlencode({
        "search_query": f"all:{query}",
        "start": 0,
        "max_results": limit,
        "sortBy": "relevance",
        "sortOrder": "descending",
    })
    root = ET.fromstring(_get(f"{ARXIV_API}?{params}", timeout=45))
    return [_entry(node) for node in root.findall("a:entry", ATOM)]


def read_source(path: Path) -> tuple[str, str, str]:
    """Return (title, text, source_type) for a local source."""
    if not path.exists() or not path.is_file():
        raise EngineError("E_NOT_FOUND", f"source not found: {path}")
    suffix = path.suffix.lower()
    if suffix == ".pdf":
        try:
            import pymupdf
        except ImportError:
            try:
                import fitz as pymupdf
            except ImportError:
                raise EngineError("E_NO_PYMUPDF", "PDF support requires PyMuPDF (pip install pymupdf)") from None
        title = path.stem
        try:
            document = pymupdf.open(path)
            if document.metadata and document.metadata.get("title"):
                title = str(document.metadata["title"]).strip() or title
            pages = []
            for index, page in enumerate(document):
                pages.append(page.get_text("text"))
                if index >= 60:
                    break
            text = "\n\n".join(pages)
        finally:
            try:
                document.close()
            except Exception:  # noqa: BLE001
                pass
        return title, text, "pdf"
    if suffix in (".tex", ".md", ".txt", ".markdown", ".rst"):
        text = path.read_text(encoding="utf-8", errors="replace")
        title = path.stem
        if suffix == ".tex":
            match = re.search(r"\\title\{(.+?)\}", text, re.S)
            if match:
                title = re.sub(r"\\[a-zA-Z]+\*?(?:\[[^\]]*\])?\{?", "", match.group(1)).strip("{} ")
        else:
            for line in text.splitlines():
                if line.startswith("# "):
                    title = line[2:].strip()
                    break
        return title, text, "tex" if suffix == ".tex" else "text"
    raise EngineError("E_UNSUPPORTED_SOURCE", f"unsupported source type: {suffix}")


def clean_text(text: str, limit: int = 20000) -> str:
    text = re.sub(r"\n{3,}", "\n\n", text.replace("\x00", " "))
    return text[:limit]

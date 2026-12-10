from __future__ import annotations

import sys
from pathlib import Path

import pytest

REPO = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO))

from dsh.engine import preview as P  # noqa: E402


def test_list_and_text(tmp_path: Path):
    (tmp_path / "src").mkdir()
    (tmp_path / "src" / "main.py").write_text("print('hi')\n", encoding="utf-8")
    (tmp_path / "notes.md").write_text("# Notes\n", encoding="utf-8")
    listing = P.list_dir(tmp_path)
    assert {entry["name"] for entry in listing["entries"]} == {"src", "notes.md"}
    preview = P.preview_file(tmp_path, "src/main.py")
    assert preview["kind"] == "text"
    assert "print('hi')" in preview["text"]


def test_office_previews(tmp_path: Path):
    docx = pytest.importorskip("docx")
    openpyxl = pytest.importorskip("openpyxl")
    document = docx.Document()
    document.add_paragraph("hello docx")
    document.save(tmp_path / "a.docx")
    workbook = openpyxl.Workbook()
    workbook.active.append(["x", "y"])
    workbook.save(tmp_path / "a.xlsx")
    assert "hello docx" in P.preview_file(tmp_path, "a.docx")["html"]
    assert "<table>" in P.preview_file(tmp_path, "a.xlsx")["html"]


def test_path_escape_rejected(tmp_path: Path):
    with pytest.raises(Exception):
        P.preview_file(tmp_path, "../outside.txt")

"""Frontmatter read/write with ruamel.yaml (round-trip, order-preserving)."""
from __future__ import annotations

import io
from pathlib import Path

from ruamel.yaml import YAML

from .contract import EngineError, to_plain

_YAML = YAML(typ="rt")
_YAML.preserve_quotes = True
_YAML.width = 4096
_YAML.indent(mapping=2, sequence=2, offset=0)
_YAML.allow_duplicate_keys = False


def split(text: str) -> tuple[str, str]:
    """Return (frontmatter_text, body). Missing frontmatter yields ("", text)."""
    if text.startswith("\ufeff"):
        text = text[1:]
    lines = text.splitlines(keepends=True)
    if not lines or lines[0].strip() != "---":
        return "", text
    for index in range(1, len(lines)):
        if lines[index].strip() == "---":
            fm = "".join(lines[1:index])
            body = "".join(lines[index + 1:])
            return fm, body
    raise EngineError("E_BAD_FRONTMATTER", "frontmatter opened with --- but never closed")


def parse_page_text(text: str) -> tuple[dict, str]:
    fm_text, body = split(text)
    if not fm_text.strip():
        return {}, body
    try:
        data = _YAML.load(fm_text)
    except Exception as exc:  # ruamel raises many subclasses
        raise EngineError("E_BAD_FRONTMATTER", f"cannot parse frontmatter: {exc}") from exc
    if data is None:
        return {}, body
    if not isinstance(data, dict):
        raise EngineError("E_BAD_FRONTMATTER", "frontmatter must be a mapping")
    return dict(data), body


def read_page(path: Path) -> tuple[dict, str]:
    try:
        text = path.read_text(encoding="utf-8")
    except FileNotFoundError:
        raise EngineError("E_NOT_FOUND", f"page not found: {path}") from None
    return parse_page_text(text)


def dump_frontmatter(fm: dict) -> str:
    stream = io.StringIO()
    _YAML.dump(dict(fm), stream)
    return stream.getvalue().rstrip("\n") + "\n"


def compose(fm: dict, body: str) -> str:
    body = body if body.endswith("\n") or body == "" else body + "\n"
    return f"---\n{dump_frontmatter(fm)}---\n\n{body.lstrip(chr(10))}"


def plain_frontmatter(fm: dict) -> dict:
    return to_plain(fm)

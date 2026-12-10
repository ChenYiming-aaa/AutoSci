"""Contract access for the DSH-AutoSci engine (linked mode).

The engine lives in ``<AutoSci>/dsh/engine`` and imports the upstream
``runtime`` package and ``tools`` modules directly. No vendored copy.
"""
from __future__ import annotations

import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]  # dsh/engine -> dsh -> repo
CORE_ROOT = Path(__file__).resolve().parent / "core"
if (REPO_ROOT / "tools").is_dir() and (REPO_ROOT / "runtime").is_dir():
    BASE_ROOT = REPO_ROOT
elif (CORE_ROOT / "tools").is_dir() and (CORE_ROOT / "runtime").is_dir():
    BASE_ROOT = CORE_ROOT
else:
    raise RuntimeError(
        "AutoSci core not found. Expected <repo>/tools + <repo>/runtime (linked) "
        "or dsh/engine/core/tools + runtime (packed). Run dsh/scripts/pack.py."
    )
for _p in (BASE_ROOT, BASE_ROOT / "tools"):
    if str(_p) not in sys.path:
        sys.path.insert(0, str(_p))

import runtime.loader as L  # noqa: E402
import research_wiki as rw  # noqa: E402
import lint as lint_mod  # noqa: E402


class EngineError(Exception):
    """Structured engine failure carrying a stable code."""

    def __init__(self, code: str, message: str, data: dict | None = None):
        super().__init__(message)
        self.code = code
        self.message = message
        self.data = data or {}


def kind_dir(kind: str) -> str:
    spec = L.ENTITIES.get(kind)
    if not spec:
        raise EngineError("E_UNKNOWN_KIND", f"unknown entity kind: {kind}", {"kinds": list(L.ENTITIES)})
    return spec["dir"].rstrip("/").split("/")[-1]


def kind_from_dir(name: str) -> str | None:
    for kind, spec in L.ENTITIES.items():
        if spec["dir"].rstrip("/").split("/")[-1] == name:
            return kind
    return None


def normalize_kind(value: str) -> str:
    if value in L.ENTITIES:
        return value
    for kind, spec in L.ENTITIES.items():
        if spec["dir"].rstrip("/").split("/")[-1].lower() == value.lower():
            return kind
    raise EngineError("E_UNKNOWN_KIND", f"unknown entity kind: {value}", {"kinds": list(L.ENTITIES)})


def fields(kind: str) -> dict:
    return L.ENTITIES[kind].get("fields", {})


def defaults(kind: str) -> dict:
    out = {}
    for name, spec in fields(kind).items():
        if "default" in spec:
            value = spec["default"]
            out[name] = list(value) if isinstance(value, list) else dict(value) if isinstance(value, dict) else value
    return out


def required_fields(kind: str) -> list[str]:
    return [name for name, spec in fields(kind).items() if spec.get("required")]


def enum_values(kind: str, name: str) -> list | None:
    spec = fields(kind).get(name, {})
    return spec.get("values") if spec.get("type") == "enum" else None


def edge_spec(edge_type: str) -> dict:
    if edge_type not in L.EDGES:
        raise EngineError("E_UNKNOWN_EDGE", f"unknown edge type: {edge_type}", {"types": sorted(L.EDGES)})
    return L.EDGES[edge_type]


def today() -> str:
    return rw._today()


def new_slug(title: str) -> str:
    return rw.slugify(title)


def is_plain(value) -> bool:
    return isinstance(value, (str, int, float, bool)) or value is None


def to_plain(value):
    """Convert ruamel comment maps / sequences to plain JSON-safe values."""
    if isinstance(value, dict):
        return {str(k): to_plain(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [to_plain(v) for v in value]
    if hasattr(value, "isoformat"):
        return value.isoformat()
    return value


def validate_entity(kind: str, fm: dict) -> list[str]:
    """Validate a page's frontmatter against runtime/schema/entities.yaml."""
    errors: list[str] = []
    spec_fields = fields(kind)

    for name in required_fields(kind):
        if name not in fm or fm.get(name) in (None, ""):
            errors.append(f"missing required field: {name}")

    for name, value in fm.items():
        spec = spec_fields.get(name)
        if spec is None:
            continue
        if value in (None, ""):
            continue
        ftype = spec.get("type")
        if ftype == "enum" and value not in spec.get("values", []):
            errors.append(f"{name}={value!r} not in {spec.get('values')}")
        elif ftype == "int":
            if isinstance(value, bool) or not isinstance(value, int):
                errors.append(f"{name} must be an integer")
            elif "range" in spec and not (spec["range"][0] <= value <= spec["range"][1]):
                errors.append(f"{name} out of range {spec['range']}")
        elif ftype == "list_str":
            if not isinstance(value, list) or any(not isinstance(v, str) for v in value):
                errors.append(f"{name} must be a list of strings")
        elif ftype == "list_int":
            if not isinstance(value, list) or any(not isinstance(v, int) for v in value):
                errors.append(f"{name} must be a list of integers")
        elif ftype in ("link", "list_link"):
            if ftype == "link" and not isinstance(value, str):
                errors.append(f"{name} must be a string link")
            if ftype == "list_link" and (not isinstance(value, list) or any(not isinstance(v, str) for v in value)):
                errors.append(f"{name} must be a list of string links")
        elif ftype == "object" and not isinstance(value, dict):
            errors.append(f"{name} must be an object")

    for name, spec in spec_fields.items():
        when = spec.get("required_when")
        if when:
            for other, expected in when.items():
                if fm.get(other) == expected and not fm.get(name):
                    errors.append(f"{name} is required when {other}={expected!r}")

    return errors

"""Git operations for a research workspace (no third-party dependency)."""
from __future__ import annotations

import json
import re
import subprocess
import urllib.error
import urllib.request
from pathlib import Path

from .contract import EngineError

SAFE = re.compile(r"[^A-Za-z0-9._/-]+")


def _run(root: Path, *args: str, timeout: int = 120, check: bool = True) -> subprocess.CompletedProcess:
    try:
        result = subprocess.run(
            ["git", "-C", str(root), *args],
            capture_output=True, text=True, timeout=timeout,
            encoding="utf-8", errors="replace",
        )
    except FileNotFoundError:
        raise EngineError("E_NO_GIT", "git is not installed or not on PATH") from None
    except subprocess.TimeoutExpired:
        raise EngineError("E_GIT_TIMEOUT", f"git {' '.join(args)} timed out")
    if check and result.returncode != 0:
        raise EngineError("E_GIT", (result.stderr or result.stdout or "git failed").strip(),
                          {"args": list(args), "code": result.returncode})
    return result


def is_repo(root: Path) -> bool:
    return _run(root, "rev-parse", "--is-inside-work-tree", check=False).stdout.strip() == "true"


def ensure_repo(root: Path) -> None:
    if not is_repo(root):
        raise EngineError("E_NOT_GIT", f"workspace is not a git repository: {root}",
                          {"hint": "run: git init && git add -A && git commit -m baseline"})


def status(root: Path) -> dict:
    if not is_repo(root):
        return {"isRepo": False, "branch": None, "head": None, "dirty": None, "remotes": [], "ahead": None, "behind": None, "defaultBranch": None}
    branch = _run(root, "rev-parse", "--abbrev-ref", "HEAD", check=False).stdout.strip() or None
    head = _run(root, "rev-parse", "--short", "HEAD", check=False).stdout.strip() or None
    dirty = bool(_run(root, "status", "--porcelain", check=False).stdout.strip())
    remotes = [line.split()[0] for line in _run(root, "remote", check=False).stdout.splitlines() if line.strip()]
    remote_head = _run(root, "symbolic-ref", "--short", "refs/remotes/origin/HEAD", check=False).stdout.strip()
    default_branch = remote_head.rsplit("/", 1)[-1] if remote_head else None
    if not default_branch:
        for candidate in ("main", "master"):
            if _run(root, "branch", "--list", candidate, check=False).stdout.strip():
                default_branch = candidate
                break
    ahead = behind = None
    if branch and "origin" in remotes:
        counts = _run(root, "rev-list", "--left-right", "--count", f"origin/{branch}...{branch}", check=False).stdout.strip()
        if counts:
            parts = counts.split()
            if len(parts) == 2:
                behind, ahead = int(parts[0]), int(parts[1])
    return {"isRepo": True, "branch": branch, "head": head, "dirty": dirty,
            "remotes": remotes, "ahead": ahead, "behind": behind, "defaultBranch": default_branch}


def worktree_root(root: Path) -> Path:
    return root / ".autosci" / "worktrees"


def _safe(name: str) -> str:
    cleaned = SAFE.sub("-", name).strip("-")
    if not cleaned:
        raise EngineError("E_BAD_NAME", "empty worktree/branch name")
    return cleaned


def worktree_create(root: Path, name: str, from_rev: str = "", enter_path: bool = False) -> dict:
    ensure_repo(root)
    safe = _safe(name)
    branch = safe if safe.startswith("autosci/") else f"autosci/{safe}"
    path = worktree_root(root) / safe
    if path.exists():
        raise EngineError("E_EXISTS", f"worktree path already exists: {path}")
    existing = _run(root, "branch", "--list", branch, check=False).stdout.strip()
    if existing:
        raise EngineError("E_EXISTS", f"branch already exists: {branch}")
    base = from_rev or "HEAD"
    base_commit = _run(root, "rev-parse", base).stdout.strip()
    _run(root, "worktree", "add", "-b", branch, str(path), base_commit)
    return {"path": str(path), "branch": branch, "baseCommit": base_commit,
            "repositoryRoot": str(root), "entered": False}


def worktree_list(root: Path) -> dict:
    if not is_repo(root):
        return {"worktrees": []}
    out = _run(root, "worktree", "list", "--porcelain", check=False).stdout
    entries, current = [], {}
    for line in out.splitlines():
        if line.startswith("worktree "):
            if current:
                entries.append(current)
            current = {"path": line[len("worktree "):].strip()}
        elif line.startswith("HEAD "):
            current["head"] = line[len("HEAD "):].strip()
        elif line.startswith("branch "):
            current["branch"] = line[len("branch "):].strip()
        elif line == "detached":
            current["detached"] = True
    if current:
        entries.append(current)
    return {"worktrees": entries}


def worktree_remove(root: Path, path: str, force: bool = True) -> dict:
    ensure_repo(root)
    args = ["worktree", "remove"]
    if force:
        args.append("--force")
    _run(root, *args, path)
    return {"removed": True, "path": path, "branchKept": True}


def worktree_restore(root: Path, path: str, branch: str) -> dict:
    ensure_repo(root)
    if Path(path).exists():
        raise EngineError("E_EXISTS", f"restore path already exists: {path}")
    _run(root, "worktree", "add", path, branch)
    return {"restored": True, "path": path, "branch": branch}


def commit(root: Path, message: str, paths: list[str] | None = None) -> dict:
    ensure_repo(root)
    if not message.strip():
        raise EngineError("E_BAD_COMMIT", "commit message is required")
    if paths:
        _run(root, "add", "--", *paths)
    else:
        _run(root, "add", "-A")
    staged = _run(root, "diff", "--cached", "--name-only", check=False).stdout.strip()
    if not staged:
        return {"committed": False, "reason": "nothing staged"}
    _run(root, "commit", "-m", message)
    head = _run(root, "rev-parse", "--short", "HEAD").stdout.strip()
    return {"committed": True, "head": head, "files": staged.splitlines()}


def diff(root: Path, cached: bool = False) -> dict:
    args = ["diff", "--stat"]
    if cached:
        args.append("--cached")
    out = _run(root, *args, check=False).stdout
    return {"diff": out}


def log(root: Path, limit: int = 20) -> dict:
    out = _run(root, "log", f"-{max(1, min(limit, 200))}", "--oneline", "--decorate", check=False).stdout
    return {"log": out.splitlines()}


def branches(root: Path) -> dict:
    out = _run(root, "branch", "--list", check=False).stdout
    return {"branches": [line.strip().lstrip("* ").strip() for line in out.splitlines() if line.strip()]}


def checkout(root: Path, branch: str) -> dict:
    ensure_repo(root)
    _run(root, "checkout", branch)
    return {"branch": branch}


def merge(root: Path, branch_names: list[str], base: str = "main") -> dict:
    ensure_repo(root)
    current = _run(root, "rev-parse", "--abbrev-ref", "HEAD").stdout.strip()
    if current != base:
        raise EngineError("E_NOT_ON_BASE", f"merge must run on {base!r}, current is {current!r}")
    if _run(root, "status", "--porcelain").stdout.strip():
        raise EngineError("E_DIRTY", "base checkout has uncommitted changes")
    merged = []
    for branch in branch_names:
        exists = _run(root, "branch", "--list", branch, check=False).stdout.strip()
        if not exists:
            raise EngineError("E_NO_BRANCH", f"branch not found: {branch}")
        result = _run(root, "merge", "--no-ff", "-m", f"autosci(merge): {branch}", branch, check=False)
        if result.returncode != 0:
            conflicts = _run(root, "diff", "--name-only", "--diff-filter=U", check=False).stdout.splitlines()
            return {"merged": merged, "conflicts": conflicts, "failedBranch": branch,
                    "output": (result.stdout + result.stderr).strip()}
        merged.append(branch)
    return {"merged": merged, "conflicts": [], "failedBranch": None, "output": ""}


def abort_merge(root: Path) -> dict:
    _run(root, "merge", "--abort", check=False)
    return {"aborted": True}


def push(root: Path, branch: str, remote: str = "origin", token: str = "") -> dict:
    ensure_repo(root)
    remotes = _run(root, "remote", check=False).stdout.split()
    if remote not in remotes:
        raise EngineError("E_NO_REMOTE", f"remote not found: {remote}")
    args = ["git", "-C", str(root)]
    env = None
    if token:
        import base64
        env = dict(__import__("os").environ)
        env["GIT_TERMINAL_PROMPT"] = "0"
        encoded = base64.b64encode(f"x-access-token:{token}".encode()).decode()
        args += ["-c", "credential.helper=", "-c", f"http.extraHeader=AUTHORIZATION: basic {encoded}"]
    result = subprocess.run(
        [*args, "push", "-u", remote, branch],
        capture_output=True, text=True, timeout=120,
        encoding="utf-8", errors="replace", env=env,
    )
    if result.returncode != 0:
        raise EngineError("E_PUSH", (result.stderr or result.stdout).strip(),
                          {"hint": "no force push is attempted; resolve divergence manually"})
    return {"pushed": True, "branch": branch, "remote": remote, "output": result.stdout.strip()}


def _github_repo(root: Path) -> tuple[str, str] | None:
    url = _run(root, "remote", "get-url", "origin", check=False).stdout.strip()
    match = re.search(r"github\.com[:/]([^/]+)/([^/]+?)(?:\.git)?/?$", url)
    if not match:
        return None
    return match.group(1), match.group(2)


def create_pr(root: Path, branch: str, base: str, title: str, body: str, token: str = "") -> dict:
    if token:
        repo = _github_repo(root)
        if repo is None:
            raise EngineError("E_NO_GITHUB_REMOTE", "origin is not a GitHub repository")
        owner, name = repo
        payload = json.dumps({"title": title, "head": branch, "base": base, "body": body}).encode()
        request = urllib.request.Request(
            f"https://api.github.com/repos/{owner}/{name}/pulls",
            data=payload, method="POST",
            headers={"authorization": f"Bearer {token}", "accept": "application/vnd.github+json",
                     "content-type": "application/json", "user-agent": "AutoSci-DSH/0.1"},
        )
        try:
            with urllib.request.urlopen(request, timeout=60) as response:
                data = json.loads(response.read())
        except urllib.error.HTTPError as exc:
            detail = exc.read().decode("utf-8", "replace")[:500]
            raise EngineError("E_PR", f"GitHub PR failed ({exc.code}): {detail}") from exc
        except Exception as exc:  # noqa: BLE001
            raise EngineError("E_PR", f"GitHub PR failed: {exc}") from exc
        return {"created": True, "url": data.get("html_url"), "number": data.get("number")}
    try:
        result = subprocess.run(
            ["gh", "pr", "create", "--base", base, "--head", branch, "--title", title, "--body", body],
            cwd=str(root), capture_output=True, text=True, timeout=120,
            encoding="utf-8", errors="replace",
        )
    except FileNotFoundError:
        raise EngineError("E_NO_GH", "gh CLI not installed and no GITHUB_TOKEN is configured") from None
    except subprocess.TimeoutExpired:
        raise EngineError("E_GH_TIMEOUT", "gh pr create timed out")
    if result.returncode != 0:
        raise EngineError("E_PR", (result.stderr or result.stdout).strip(),
                          {"hint": "run gh auth login first, or configure GITHUB_TOKEN"})
    return {"created": True, "url": result.stdout.strip().splitlines()[-1]}


def archive(root: Path, tag: str, bundle: bool = True) -> dict:
    ensure_repo(root)
    tag = _safe(tag)
    head = _run(root, "rev-parse", "HEAD").stdout.strip()
    dirty = bool(_run(root, "status", "--porcelain").stdout.strip())
    if dirty:
        raise EngineError("E_DIRTY", "commit or stash changes before archiving")
    existing = _run(root, "rev-parse", "--verify", f"refs/tags/{tag}", check=False).stdout.strip()
    if existing and existing != head:
        raise EngineError("E_TAG_EXISTS", f"tag {tag!r} already points to {existing}; choose a new tag")
    if not existing:
        _run(root, "tag", "-a", tag, "-m", f"autosci archive {tag}")
    archive_dir = root / "archive"
    archive_dir.mkdir(exist_ok=True)
    manifest = {
        "tag": tag,
        "head": head,
        "branch": _run(root, "rev-parse", "--abbrev-ref", "HEAD").stdout.strip(),
        "createdAt": __import__("datetime").datetime.now().isoformat(timespec="seconds"),
    }
    stem = tag.replace("/", "-")
    manifest_path = archive_dir / f"{stem}.json"
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    bundle_path = None
    if bundle:
        bundle_path = archive_dir / f"{stem}.bundle"
        _run(root, "bundle", "create", str(bundle_path), "--all")
    return {"tag": tag, "head": head, "manifest": str(manifest_path),
            "bundle": str(bundle_path) if bundle_path else None}

from __future__ import annotations

import subprocess
import sys
from pathlib import Path

import pytest

REPO = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO))

from dsh.engine.workspace import Workspace  # noqa: E402


@pytest.fixture()
def ws(tmp_path: Path) -> Workspace:
    workspace = Workspace(tmp_path)
    workspace.init()
    return workspace


def test_create_link_get_update(ws: Workspace):
    paper = ws.create("papers", "Efficient Attention", fields={"tags": ["test"], "importance": 4})
    concept = ws.create("concepts", "Sparse Attention", fields={"tags": ["test"]})
    assert paper["created"] and concept["created"]

    edge = ws.link(f"papers/{paper['slug']}", f"concepts/{concept['slug']}",
                   "uses_concept", evidence="abstract", confidence="high")
    assert edge["created"]

    page = ws.get(f"papers/{paper['slug']}", body=False)
    assert page["frontmatter"]["title"] == "Efficient Attention"
    assert any(e["type"] == "uses_concept" for e in page["outEdges"])

    idea = ws.create("ideas", "Sparse Routing", fields={"origin": "test", "tags": ["test"], "priority": 2})
    updated = ws.update(f"ideas/{idea['slug']}", transition="in_progress")
    assert updated["after"]["status"] == "in_progress"

    with pytest.raises(Exception):
        ws.update(f"ideas/{idea['slug']}", transition="validated")

    lint = ws.lint(fix=False)
    assert lint["counts"]["error"] == 0


def test_state_and_context(ws: Workspace):
    ws.create("papers", "Paper A", fields={"tags": ["test"], "importance": 3})
    state = ws.state()
    assert state["initialized"] is True
    assert state["counts"]["papers"] == 1
    context = ws.context("ideation", 3000)
    assert context["brief"]


def _git(ws: Workspace, *args: str) -> str:
    result = subprocess.run(["git", "-C", str(ws.project), *args],
                            capture_output=True, text=True, encoding="utf-8")
    assert result.returncode == 0, result.stderr
    return result.stdout.strip()


def test_git_worktree_merge_archive(ws: Workspace):
    _git(ws, "init")
    _git(ws, "config", "user.email", "test@example.com")
    _git(ws, "config", "user.name", "Test")
    (ws.project / ".gitignore").write_text("archive/\n.autosci/\n", encoding="utf-8")
    _git(ws, "add", "-A")
    _git(ws, "commit", "-m", "baseline")

    created = ws.worktree("create", name="ingest/test")
    worktree = Path(created["path"])
    assert worktree.exists()
    branch = created["branch"]

    from dsh.engine.workspace import Workspace as W
    wt_ws = W(worktree)
    wt_ws.create("concepts", "Worktree Concept", fields={"tags": ["wt"]})
    from dsh.engine import git_ops
    git_ops.commit(worktree, "add worktree concept")

    merged = ws.merge([branch], base=ws.git_state()["branch"])
    assert merged["conflicts"] == []
    assert merged["merged"] == [branch]
    assert (ws.wiki / "concepts" / "worktree-concept.md").exists()

    archived = ws.archive("autosci/test")
    assert Path(archived["bundle"]).exists()
    assert archived["tag"] == "autosci/test"


def test_publish_to_local_bare_remote(ws: Workspace):
    _git(ws, "init")
    _git(ws, "config", "user.email", "test@example.com")
    _git(ws, "config", "user.name", "Test")
    _git(ws, "add", "-A")
    _git(ws, "commit", "-m", "baseline")
    bare = ws.project.parent / (ws.project.name + "-remote.git")
    subprocess.run(["git", "init", "--bare", str(bare)], check=True, capture_output=True)
    _git(ws, "remote", "add", "origin", str(bare))
    branch = ws.git_state()["branch"]
    from dsh.engine import git_ops
    pushed = git_ops.push(ws.project, branch)
    assert pushed["pushed"] is True
    listed = subprocess.run(["git", "-C", str(bare), "branch", "--list", branch],
                            capture_output=True, text=True)
    assert branch in listed.stdout


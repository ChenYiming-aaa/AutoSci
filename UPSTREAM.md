# UPSTREAM — AutoSci 上游基线与 DSH 集成层

## 仓库

| 项 | 值 |
|---|---|
| 上游 | https://github.com/PKU-DAIR/AutoSci |
| fork（origin） | https://github.com/ChenYiming-aaa/AutoSci |
| 基线 commit | `d9a7ddee18aa839f05fa45b8086c5f96472400f8`（v1.5.0，2026-12-09） |
| 集成分支 | `dsh/main` |
| 集成层目录 | `dsh/`（只增不改） |

## 布局

```text
AutoSci/
├── runtime/  tools/  templates/   # 上游核心；尽量不改
├── dsh/                           # DSH 集成层（bundle + host + engine + skills + UI）
├── UPSTREAM.md                    # 本文件
└── CHANGELOG-DSH.md               # 集成层变更
```

## 原则

1. **`dsh/` 只增不改**：bundle、Host 插件、技能、引擎适配、工作区模板都在这里。
2. **上游核心改动最小化**：如必须改 `tools/` 或 `runtime/`，单独 commit，message 前缀 `[dsh-core]`，并在此文件记录「改了什么、为什么、影响哪些命令、对应测试」。
3. **不提交用户科研数据**：`wiki/`、`raw/`、`runs/`、`paper/` 属于使用仓库，不进入本 fork。
4. **不 force push、不 rewrite 历史**；发布用 tag `dsh-vX.Y.Z`。

## 同步上游

```bash
git fetch upstream
git switch dsh/main
git merge upstream/main        # 或按团队习惯 rebase
pytest dsh/tests && pytest tests
git tag dsh-vX.Y.Z && git push origin dsh/main --tags
```

## 核心补丁记录

| 日期 | 文件 | 原因 | 影响 | 测试 |
|---|---|---|---|---|
| 2026-12-10 | `tools/research_wiki.py::_is_linked_worktree` / `_refuse_in_linked_worktree` | Windows 中文路径下 `subprocess` 默认 GBK 解码失败，导致 `rebuild-context-brief` / `rebuild-open-questions` 抛 `NoneType.strip`；且原实现用引擎 cwd 而非 wiki 仓库 | 两个 rebuild 命令能在任意 cwd、非 ASCII 路径下工作；签名新增可选 `wiki_root` | `dsh` merge 冒烟 + 直接调用两函数 |

## 已验证（2026-12-10，DSH Desktop 0.2.2-rc.5 / Windows 11）

- Bundle 安装/卸载、Host 工具注册、技能提供者、`settings.section` slot：通过。
- Host 路由 `/autosci/api/*`：通过；必须 `ctx.effect` 包裹，否则卸载后泄漏。
- linked 引擎 import 上游 `runtime.loader`：通过；`state` p50 1.54 ms。
- `ctx.worktrees` 在当前 desktop profile 插件/agent 上下文不可见 → 默认引擎 `git worktree`（已实测）。
- `git worktree` + `merge=union`：通过（Windows）。
- `git push` 到 fork：通过；`gh` 未登录，PR 自动化待认证。

## 相关文档（方案稿，不随 fork 提交）

- 源码解剖、目标架构、路线图、接口骨架、判断复核、Git 工作流、最终方案：位于工作区 `dsh-autosci/docs/`。

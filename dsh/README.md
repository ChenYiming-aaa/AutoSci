# dsh/ — DSH 集成层

> 把 AutoSci 接入 DeepSeek Harness 的 bundle、Host 插件、Python 引擎适配、中文技能与 Research 视图。
>
> 状态：**P0/P1 + Git 工具 + 基础 UI 已实现**（2026-12-10）。已在 desktop profile 安装并通过端到端验证。

## 结构

```text
dsh/
├── package.json              # @local/dsh-autosci（bundle）
├── cordis.patch.yml          # host 插件
├── index.js                  # Host 入口（apply）
├── client.js                 # Research 视图 / 设置页 / 工具卡（无构建）
├── host/                     # 工具 / 路由 / 技能 / 引擎守护
├── engine/                   # Python 引擎（linked 或 packed）
├── skills/                   # 技能目录（当前 13 个，目标 26）
├── workspace-template/       # 一键建库模板
└── locale/  icon.svg
```

## 已实现

- 引擎：health/state/list/get/create/update/link/lint/log/context/graph/init + worktree/git/merge/publish/archive。
- Host 工具：16 个 `autosci_*`，全部 effect-owned；只读路由 `/autosci/api/*`（owner peer）。
- 技能：`autosci`、`autosci-init`、`autosci-check`、`autosci-write`、`autosci-discover`、`autosci-ingest`、`autosci-ideate`、`autosci-review`、`autosci-exp-design`、`autosci-daily`、`autosci-paper-plan`、`autosci-paper-draft`、`autosci-paper-compile`（中文）。
- UI：`conversation.view` 的「科研」视图（概览/阅读）、`settings.section` 的 AutoSci 页、`autosci_*` 工具卡。
- 安全：随机 token、loopback、路径限制、写前备份、默认不 force、不直推 main。

## 运行模式

- **linked（开发）**：`install_bundle target=<AutoSci>/dsh`；引擎直接 `import` 上游 `../tools`，不复制。
- **packed（分发）**：待实现（`pack.py`）。

## 已验证的硬约束

1. 所有注册（工具、技能、路由、命令、prompt section）必须 `ctx.effect` 包裹；否则卸载后泄漏、无法重载。
2. 会话 cwd 用 `ctx.workingDirectory.ensure(exec.agent)`；`process.cwd()` 是 profile 目录。
3. `ctx.worktrees` 在当前 desktop profile 不可见 → worktree 默认走引擎 `git worktree`；服务可用时优先。
4. Host 路由必须校验 owner peer；PoC 未校验时会匿名 200。
5. 工具可用原生 JSON Schema 注册；不强制依赖 `defineTool`。
6. Bash/Python 的 UTF-8：Windows 中文路径下 subprocess 必须显式 `encoding="utf-8", errors="replace"`（已在 core patch 修复）。

## 安装

```text
plugin_manager install_bundle target=<AutoSci>/dsh
```

在新会话的 View 选择「科研」，或打开设置 → AutoSci 设置默认项目路径。

## 上游

见根目录 `UPSTREAM.md`。`dsh/` 只增不改；核心补丁单独 commit 并记录。

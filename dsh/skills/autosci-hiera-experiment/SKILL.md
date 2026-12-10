---
name: autosci-hiera-experiment
description: 对已有实验运行可选的 Hiera 迭代候选搜索（隔离 sidecar）：init/propose/admit/approve/preflight/run/tune/loop/status/recover/finalize，不改 wiki、不替代 exp-design/run/eval。Use when 用户明确要 Hiera、候选搜索、多轮迭代实验。
---

# autosci-hiera-experiment — Hiera 侧车搜索

> Hiera 是隔离的候选搜索 sidecar：读 wiki/design 作为只读输入，所有状态写入 `runs/hiera/<slug>/<run-id>/`，绝不改 wiki schema/页面/状态/log，也绝不替代正式实验。

## 前置

- 已有一个 `experiments/<slug>` 页与设计。
- 用户明确选择 Hiera 路径。
- 先读 `references/README.md` 与 `references/interface.md`（随技能提供）；字段/权限不清时读运行契约，不猜。
- 需要用户确认：机制假设、metric/direction、命令、资源、local/remote、允许写的路径。

## 命令

统一通过 `autosci_hiera` 工具执行（内部 `python -m tools.hiera.cli --project <project>`）：

```text
autosci_hiera { action: "init", project, slug, runId }
autosci_hiera { action: "propose", project, slug, runId, round, limit }
autosci_hiera { action: "admit", project, slug, runId, candidate, spec, sourceDir }
autosci_hiera { action: "approve", project, slug, runId }
autosci_hiera { action: "preflight", project, slug, runId, candidate }
autosci_hiera { action: "run", project, slug, runId, candidate, depth: "screen" }
autosci_hiera { action: "tune", ... } / { action: "loop", ... }
autosci_hiera { action: "status", ... } / { action: "recover", ... }
autosci_hiera { action: "finalize", project, slug, runId }
```

## 阶段门（不得静默连跳）

1. `init` → 展示 readiness_errors；语义空间只有 baseline 时停，等用户补机制/关系/metric。
2. `propose` → 只展示 point ID/metadata，不写源码。
3. 作者阶段 → 只在 `drafts/` 写经过审阅的源码与 spec；不要重复 propose。
4. `admit` → 只导入用户已审阅的 draft，形成不可变候选。
5. **approve 必须用户明确批准**执行边界（命令、资源、环境）后才能调用。
6. `preflight` → `run --depth screen` → 迭代（propose/tune/loop）→ `status/recover` 只观察不重提交。
7. `finalize` → 只写 sidecar 报告；需要确认性结果时回到正式 `autosci-exp-run` / `autosci-exp-eval`。

## 约束

- 绝不改 wiki；不创建 wiki 实体/边/状态。
- 缺参数就问，不猜。
- approve 不接受“继续”作为授权，必须是明确批准。
- 远端 attempt 只能 recover，不能自动重跑。

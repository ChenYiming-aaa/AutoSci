---
name: autosci-reset
description: 按范围重置科研工作区（wiki / raw / log / checkpoints / all）；先 dry-run 展示计划，用户明确确认后才执行。Use when 用户说 reset、清空 wiki、重置工作区、重来。
---

# autosci-reset — 重置工作区

> 破坏性操作：先展示计划，再等明确确认。`raw/` 删除不进 Git，重点警告。

## 输入

- `scope` 必填：`wiki` / `raw` / `log` / `checkpoints` / `all`，可逗号组合。

## 步骤

1. `autosci_reset { project, scope, dryRun: true }` 获取删除/重置计划。
2. 按 scope 分组展示：将删除 N 个文件、重置 M 个文件；`raw/all` 额外警告不可恢复。
3. 问用户明确确认（yes/no）。**没有明确 yes 不执行。**
4. 执行：`autosci_reset { project, scope, dryRun: false, yes: true }`。
5. 若 scope 不含 `log`，`autosci_log "reset | scope: <scope>"`。
6. 汇报结果与下一步：`autosci-init` / `autosci-prefill` / `autosci-ingest`。

## 约束

- 保留 `.gitkeep`、`wiki/CLAUDE.md`、`dsh/skills`。
- 不碰 `tools/`、`.git`、`.env`。
- 无 scope 不猜，直接问。

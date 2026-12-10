---
name: autosci-write
description: 在科研工作区中创建/更新实体、建立语义边或引文。Use when 用户要加论文、写想法、改状态、连边，或把结论落到 wiki。
---

# autosci-write — 写入科研记忆

> 所有写入都走工具，让 schema、xref 与审计生效。

## 步骤

1. `autosci_status` 确认工作区；必要时 `autosci_search` 查重（同 slug/同标题）。
2. 建页：`autosci_create { kind, title, fields?, body? }`。
   - 先用 `autosci_search` 查同概念/同想法，避免重复页。
   - 字段不确定时先 `dryRun: true`。
3. 改状态：`autosci_update { ref, transition }`；失败时读错误里的合法转移。
4. 连边：`autosci_link { from, to, type, evidence, confidence }`。
   - 论文→论文/概念边通常需要 `confidence` 与 `evidence`。
5. 写完 `autosci_lint { fix: false }` 自检。
6. `autosci_log` 记录动作。

## 约束

- 不手改 `wiki/graph/*.jsonl`。
- 不用 `write` 直接覆盖 wiki 页面（工具无法表达时才例外，且写后必须 lint）。
- 语义边必须给证据；不确定就加 `provisional` 说明，而不是编造。

## 依赖

- 工具：`autosci_status`、`autosci_search`、`autosci_create`、`autosci_update`、`autosci_link`、`autosci_lint`、`autosci_log`

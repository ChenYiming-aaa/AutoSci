---
name: autosci-paper-draft
description: 按大纲逐节起草论文，引用只来自科研库，结果只来自实验页。Use when 用户说写初稿、draft、把大纲展开。
---

# autosci-paper-draft — 论文起草

## 步骤

1. 读取大纲：`read <workspace>/outputs/paper-outline.md`。
2. 对每一节：
   - 从 `wiki/papers/`、`wiki/concepts/`、`wiki/experiments/` 取事实，必要时 `autosci_get`；
   - 写入 `<workspace>/outputs/draft.md`（可分段追加，保持章节顺序）；
   - 引用用 `[papers/<slug>]`，不要伪造 BibTeX。
3. 实验结果只写 `experiments` 页里有的事实；没有的写 `TODO(experiment)`。
4. 写完用 `autosci_lint` 检查 wiki 未被误改；`autosci_log "draft: <title>"`。
5. 需要评审时加载 `autosci-review`；需要 PDF 时加载 `autosci-paper-compile`。

## 约束

- 不编造引用、数字、SOTA。
- 不把草稿写进 wiki 实体页。
- 不覆盖用户已有草稿，除非用户明确要求。

## 依赖

- 工具：`autosci_get`、`autosci_search`、`autosci_lint`、`autosci_log`、`read`、`write`

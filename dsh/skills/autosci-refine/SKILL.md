---
name: autosci-refine
description: 根据评审意见修订论文/想法/实验页，保留修改依据与前后差异。Use when 用户说按评审改、refine、修一下、回应审稿。
---

# autosci-refine — 按评审修订

## 步骤

1. 读取评审：`autosci_get` 页面里的 `review_notes`，或用户贴的评审意见。
2. 逐条建立「意见 → 动作」清单：接受/部分接受/拒绝（附理由）。
3. 只改有依据的部分：
   - wiki 页面用 `autosci_update` / 正文重写；
   - 草稿用 `write` 更新 `outputs/draft.md`；
   - 新实验需求回到 `autosci-exp-design`。
4. 在页面/草稿末尾加 `## Revision log`：日期、意见、改动、未解决项。
5. `autosci_lint` 自检；`autosci_log "refine <ref>: <n> items"`.

## 约束

- 不删除评审意见原文。
- 不把「拒绝」写成「已修复」。
- 不引入评审没要求的新结论。

## 依赖

- 工具：`autosci_get`、`autosci_update`、`autosci_lint`、`autosci_log`、`write`

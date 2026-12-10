---
name: autosci-deep-read
description: 深读一篇论文：问题/方法/实验/局限/可复现性，写成结构化笔记并入库或补页。Use when 用户说精读、deep read、拆解这篇论文、读透。
---

# autosci-deep-read — 精读论文

## 步骤

1. 定位论文：`autosci_search`；未入库先 `autosci_ingest`（本地 PDF/arXiv）。
2. 通读正文（`autosci_get`，必要时读 PDF 文本）；按以下结构写：
   - 问题与动机；核心假设；方法拆解（模块/公式/关键设计）；
   - 实验：数据集、baseline、指标、消融、是否公平；
   - 局限与失败模式；可复现性（代码/超参/算力）；
   - 与库内工作的关系（`uses_concept` / `related_to`）。
3. 把结构化笔记写回论文页正文（`autosci_update` 或重写 body），保留原摘要。
4. 连边：`autosci_link`，有证据；`autosci_lint`.
5. `autosci_log "deep-read: <slug>"`.

## 约束

- 区分「论文声称」与「实验证明」。
- 不把摘要扩写成结论；缺信息写「未说明」。
- 不编造公式与数字。

## 依赖

- 工具：`autosci_search`、`autosci_ingest`、`autosci_get`、`autosci_update`、`autosci_link`、`autosci_lint`、`autosci_log`、`read`

---
name: autosci-survey
description: 围绕一个主题做小综述：分类、代表论文、方法脉络、开放问题，落成 topic 页。Use when 用户说综述、survey、梳理这个方向、写 related work。
---

# autosci-survey — 主题综述

## 步骤

1. 明确范围：主题、时间窗、必须覆盖的子方向；`autosci_search` 查已有 topics/papers。
2. `autosci_context { purpose: "writing" }` 读已有记忆；`autosci_discover` 补 10–20 篇候选。
3. 读候选摘要，做 2–4 类分类；每类选 2–3 篇代表，记录 `papers/<slug>`（未入库的先问是否入库）。
4. `autosci_create { kind: "topics", title, fields: { tags }, body }`，正文含：
   - 定义与范围；分类表；方法脉络；代表工作；开放问题；参考文献。
5. 对已入库论文连 `related_to` / `uses_concept` 边；`autosci_lint`.
6. `autosci_log "survey: <topic>"`.

## 约束

- 不把没读过的论文写成已读；未入库的候选标注 arXiv。
- 不编造引用与结论。
- 综述是活页，允许标注 `TODO`。

## 依赖

- 工具：`autosci_search`、`autosci_context`、`autosci_discover`、`autosci_create`、`autosci_link`、`autosci_lint`、`autosci_log`

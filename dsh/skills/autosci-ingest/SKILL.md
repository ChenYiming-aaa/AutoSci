---
name: autosci-ingest
description: 把一篇论文（本地 PDF/TeX/Markdown/TXT、arXiv ID 或 arXiv URL）入库：创建论文页，可选创建概念页并连 uses_concept 边。Use when 用户说入库、读这篇、加到知识库、把这个 arXiv 存下来。
---

# autosci-ingest — 论文入库

> 先抽取、再建页、再连边、最后自检。

## 输入

- `source`：本地绝对/相对路径、arXiv ID（如 `2401.12345`）或 `https://arxiv.org/abs/...`
- 可选：`title`、`tags`、`concepts`（概念标题列表）

## 步骤

1. `autosci_status` 确认工作区已初始化。
2. 查重：`autosci_search { kind: "papers", query: "<标题/关键词>" }`；已有同论文则改为补充信息，不重复建页。
3. 调用 `autosci_ingest { source, title?, tags?, concepts? }`。
   - 本地 PDF 会抽取文本；arXiv 会取标题与摘要。
   - 返回 `paper.slug`、`concepts`、`warnings`。
4. 读回论文页：`autosci_get { ref: "papers/<slug>" }`，检查标题、摘要、正文是否合理。
5. 如果用户要求更细的结构化（Problem/Method/Experiment），基于抽取文本补 `autosci_update { ref, set: { ... } }` 或在正文中补章节。
6. 用 `autosci_lint { fix: false }` 自检；有 🔴 时按建议修复。
7. `autosci_log "ingest <slug> from <source>"`。

## 约束

- 不编造论文结论；抽取不到的内容写「待补」。
- 同一篇论文只建一页；重复入库要合并。
- 不在未确认时批量入库多篇。

## 依赖

- 工具：`autosci_status`、`autosci_search`、`autosci_ingest`、`autosci_get`、`autosci_update`、`autosci_lint`、`autosci_log`

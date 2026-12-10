---
name: autosci-paper-plan
description: 从科研库生成论文大纲与贡献清单，写入项目的 outputs/ 目录。Use when 用户说写论文、搭大纲、plan paper、整理贡献。
---

# autosci-paper-plan — 论文规划

## 步骤

1. `autosci_status` 拿 `workspace`；`autosci_context { purpose: "writing", maxChars: 12000 }`。
2. 选定主线：1 个核心问题、1 个方法、2–3 个关键实验；从 `wiki/ideas/`、`wiki/experiments/`、`wiki/papers/` 找证据。
3. 用 `write` 写 `<workspace>/outputs/paper-outline.md`，包含：
   - 暂定标题、一句话主张（claim）、贡献 1–3；
   - 章节结构：Intro / Related / Method / Experiments / Analysis / Limitations / Conclusion；
   - 每节要点与要引用的 `papers/<slug>`；
   - 还缺哪些实验/引用（gaps）。
4. 用 `read` 复核文件；`autosci_log "paper plan: <title>"`。
5. 用户确认后再加载 `autosci-paper-draft`。

## 约束

- 只写 `outputs/`，不改 wiki 页面。
- 贡献必须能被已有实验/文献支撑；没有证据的写成 "to be validated"。
- 不编造引用与数字。

## 依赖

- 工具：`autosci_status`、`autosci_context`、`autosci_log`、`write`、`read`

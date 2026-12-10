---
name: autosci-ideate
description: 基于当前科研库生成可验证的研究想法，查重后写入 ideas 页并连证据边。Use when 用户说想几个方向、选题、idea、下一步做什么、有什么值得做的。
---

# autosci-ideate — 从记忆到想法

> 先读上下文，再生成，再查重，最后落库。不要凭空发明文献。

## 步骤

1. `autosci_context { purpose: "ideation", maxChars: 8000 }`，拿到 Methods / Open Gaps / Failed Ideas / Papers 等段落。
2. 基于上下文提出 2–4 个候选想法，每个写清：
   - 要解决的问题（引用 `concepts/...` 或 `topics/...`）；
   - 为什么现在可做（方法/数据/算力）；
   - 最小验证实验（一张卡/一周内）。
3. 查重：对每个想法 `autosci_search { kind: "ideas", query: "<关键词>" }`；已有则合并或放弃。
4. 用户确认后 `autosci_create { kind: "ideas", title, fields: { origin, priority, tags, origin_gaps? } }`。
5. 连边：`autosci_link { from: "ideas/<slug>", to: "concepts/<gap>", type: "addresses_gap", evidence }`。
6. `autosci_lint { fix: false }` 自检；`autosci_log`.

## 约束

- 每个想法必须有可反驳的假设与最小验证，不要写口号。
- 不编造 SOTA/数字；引用必须能在 wiki 或 arXiv 中找到。
- 不一次创建超过 4 个想法；优先质量。

## 依赖

- 工具：`autosci_context`、`autosci_search`、`autosci_create`、`autosci_link`、`autosci_lint`、`autosci_log`

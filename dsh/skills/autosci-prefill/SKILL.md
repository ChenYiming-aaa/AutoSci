---
name: autosci-prefill
description: 预填 wiki/foundations/ 的领域基础背景（经典方法、常见架构、标准实践），作为 terminal 页面供后续 ingest 去重与 wikilink。Use when 用户说 prefill、补基础概念、沉淀领域背景。
---

# autosci-prefill — 预填基础背景

> Foundations 是 terminal 页：别人可以链进来，它不写出边。

## 输入

- `domain`（可选）：`general / NLP / CV / ML Systems / Robotics`；省略时从 topics 标签推断，推断不出就问。
- `--add "<concept>"`：只补一个概念。
- 目录：`dsh/skills/autosci-prefill/foundations-catalog.yaml`。

## 步骤

1. 确定 domain；读 `wiki/topics/*.md` 的 tags 辅助判断。
2. 读 catalog：`domains.{domain}` + `domains.general`；`--add` 时只生成一条 `{slug,title,summary:""}`。
3. 对每个 seed：若 `wiki/foundations/<slug>.md` 已存在则跳过（幂等，不覆盖）。
4. 取背景：
   - `web_fetch` 维基百科 summary / sections；404 时用 LLM 知识，`source_url: ""`。
   - 有来源的内容与 LLM 分析要区分：LLM 段落末尾加 `(LLM analysis)`。
5. 用 `autosci_create { kind: "foundations", title, fields: { slug, domain, status, source_url, aliases, first_introduced }, body }` 建页。
   - frontmatter 只写 foundations 允许字段；**不写** `key_papers/related_concepts` 等出边字段。
6. `autosci_lint`；`autosci_log "prefill | N foundations for <domain>"`。
7. 汇报创建/跳过列表，提醒后续 ingest 会优先链到 foundation 而不是重复 concept。

## 约束

- 绝不覆盖已有 foundation。
- 不编造 Wikipedia URL；无来源就留空。
- 页码/标题用 slug 规则：小写、连字符。

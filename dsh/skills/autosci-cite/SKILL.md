---
name: autosci-cite
description: 从科研库论文页生成 BibTeX/引用列表，检查缺字段与重复。Use when 用户说要引用、refs.bib、参考文献、bibtex。
---

# autosci-cite — 引用管理

## 步骤

1. 确认范围：某篇/某主题/全部论文。
2. `autosci_search { kind: "papers" }` 取列表；逐页 `autosci_get` 读 frontmatter（title/authors/year/venue/doi/arxiv）。
3. 生成 BibTeX 到 `<workspace>/outputs/refs.bib`：key=`<firstauthor><year><slug>`；缺字段标 `% TODO`。
4. 去重：同 doi/arxiv/title 只保留一条；列出缺失字段。
5. `autosci_log "cite: <n> entries"`；不自动改 wiki。

## 约束

- 不编造作者、年份、venue、doi。
- 缺字段写 TODO，不猜。
- 不覆盖用户已有 refs.bib，除非确认。

## 依赖

- 工具：`autosci_search`、`autosci_get`、`autosci_log`、`write`、`read`

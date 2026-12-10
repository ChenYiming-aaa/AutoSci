---
name: autosci
description: AutoSci 科研工作站的入口技能。Use when 用户要推进科研工作、查询自己的文献库、整理论文/想法/实验，或不确定该用哪个 autosci 子技能。
---

# autosci — 科研工作站入口

> 先看当前工作区，再决定动作。不要凭空编造文献或实验结论。

## 何时使用

- 用户说「帮我推进这个研究」「我的库里有什么」「下一步做什么」
- 用户没有明确指定子技能
- 需要先判断工作区是否已初始化

## 步骤

1. 调用 `autosci_status`，确认 `initialized`、实体计数与 Git 状态。
2. 如果未初始化：加载 `autosci-init` 技能。
3. 如果用户问已有内容：用 `autosci_search` / `autosci_get` 回答，引用 `type/slug`。
4. 如果用户要建页/改状态/连边：加载 `autosci-write` 技能。
5. 如果要体检：加载 `autosci-check` 技能。
6. 每次重要动作后用 `autosci_log` 记一行。

## 约束

- 不手改 `wiki/graph/*.jsonl`；只经 `autosci_link`。
- 不把未验证的结论写成论文页；不确定时标 `provisional` 或先问用户。
- 一个工作区 = 一个科研项目；跨项目用 `project` 参数。

## 依赖

- 工具：`autosci_status`、`autosci_search`、`autosci_get`、`autosci_log`
- 子技能：`autosci-init`、`autosci-check`、`autosci-write`

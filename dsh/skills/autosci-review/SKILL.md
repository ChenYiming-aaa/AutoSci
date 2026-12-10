---
name: autosci-review
description: 对论文页、想法页、实验设计或草稿做独立评审，输出分数与分级缺陷。Use when 用户说评审、挑刺、打分、看看哪里不行、review。
---

# autosci-review — 独立评审

> 评审者先独立作答，再看作者回应；不要把主模型的分析喂给评审者。

## 步骤

1. 读取产物：`autosci_get { ref, body: true }`（论文/想法/实验页），或用户给定的草稿文件。
2. 选择评审者：
   - 若 `list_subagent_models` 有与主模型不同的 provider/model，用 `subagent` 指定该模型，只给它产物文本与评审 rubric；
   - 否则用同模型子代理，但明确标注「单模型评审，独立性有限」。
3. 评审 rubric：
   - 问题是否重要、是否已有人做过；
   - 方法是否可复现、baseline/消融是否充分；
   - 证据是否支持结论、是否有数据泄漏/不公平比较；
   - 写作与结构。
4. 输出：1–10 分、3 条以内致命缺陷、可执行修改建议、最需要补的实验。
5. 用户要求时，把结论写回页面 `autosci_update { ref, set: { review_score, review_notes } }`（字段不存在时先问用户）。
6. `autosci_log "review <ref>: <score>"`。

## 约束

- 不修改产物本体，只给评审；修改走 `autosci-refine` 或用户确认。
- 评审者不得看到主模型的预判与分数。
- 致命缺陷不得被平均分掩盖。

## 依赖

- 工具：`autosci_get`、`autosci_update`、`autosci_log`
- DSH：`subagent`、`list_subagent_models`

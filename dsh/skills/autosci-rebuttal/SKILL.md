---
name: autosci-rebuttal
description: 解析审稿意见 → 原子化 Rvx-Cy → 映射 wiki ideas/methods → 检查证据 → 独立 stress-test → 生成 formal/rich rebuttal。Use when 用户说写 rebuttal、回复审稿、response to reviewers、审稿意见怎么回。
---

# autosci-rebuttal — 审稿回复

> 先证据后措辞：没有实验支撑的承诺不写进 rebuttal。

## 输入

- `review`：文件路径（可多个逗号分隔）或直接粘贴的审稿文本。
- 可选：`paper-slug`、`venue`、`stress-test`（默认开）、`format=formal|rich`。

## 步骤

1. 读审稿：合并 Reviewer 1/2/3/Meta，提取 score/confidence/summary/Strengths/Weaknesses/Questions。
2. 原子化：每个 weakness/question 拆成独立 concern，编号 `Rv1-C1…`；分类 `evidence/method/missing/clarity/scope/novelty/minor`；标 severity `critical/major/minor`。
3. 映射 wiki：
   - 关键词搜 `wiki/ideas` / `wiki/methods`；读 `autosci_get` 与实验页。
   - 判断证据：sufficient / partial / insufficient / contradicted。
   - 输出表：Concern | Reviewer | Type | Severity | Entity | Evidence | Strategy。
4. 选策略：
   - A 证据足：直接引用实验结果/页码澄清。
   - B 证据不足：承认 + 具体补充实验计划（可链 `autosci-exp-design`），不空泛承诺。
   - C 清晰度：承诺改正文/图/符号。
   - D 无法映射：礼貌说明范围/限制。
5. **独立 stress-test**：另起一轮，以审稿人视角追问每条回复 1–5 分；低于 3 分重写。不要用写 rebuttal 的同一思路自证。
6. 生成：
   - `wiki/outputs/rebuttal-<slug>.md`（rich，带 `[[wikilink]]`、证据表、改进计划）
   - `wiki/outputs/rebuttal-<slug>.txt`（formal 纯文本，可直接粘贴）
7. 若某 concern 暴露证据缺口，只追加到 idea 的 `## Risks` / `## Lessons learned` 或 method 的 `## Limitations`；**不擅自改 idea 状态**。
8. `autosci_log "rebuttal <slug>: N concerns"`。

## 约束

- 不伪造实验数字/引用。
- 不承诺无法执行的补充实验。
- 覆盖所有 concern，不能只挑好回的。
- 不改图边。

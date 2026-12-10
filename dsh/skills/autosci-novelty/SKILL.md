---
name: autosci-novelty
description: 评估一个想法的新颖性：查库内与 arXiv 先例，给出撞车风险与差异化。Use when 用户问这个 idea 新不新、有没有人做过、novelty check。
---

# autosci-novelty — 新颖性核查

## 步骤

1. 从想法页提取 3–6 个检索词（问题、方法、场景）。
2. 库内：`autosci_search`（papers/concepts/ideas）；arXiv：`autosci_discover` 每个词 5–8 篇。
3. 对最接近的 5 篇，比较：问题、方法、假设、评测；判断是「同题同法」「同题异法」「异题同法」。
4. 输出：
   - 撞车风险（高/中/低）与依据；
   - 差异化陈述（一句话）；
   - 建议补的实验/引用。
5. 用户要求时把结论写入想法页 `novelty_notes`（字段不存在先问），并 `autosci_log`.

## 约束

- 新颖性判断是证据性判断，不是保证；明确检索范围与时间。
- 不贬低他人工作，不虚构「没人做过」。
- 不自动改想法状态。

## 依赖

- 工具：`autosci_get`、`autosci_search`、`autosci_discover`、`autosci_update`、`autosci_log`

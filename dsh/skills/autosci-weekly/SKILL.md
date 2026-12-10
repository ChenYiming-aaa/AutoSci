---
name: autosci-weekly
description: 生成周报：本周新增/变更、实验状态、卡点、下周计划。Use when 用户说周报、weekly、总结这周、规划下周。
---

# autosci-weekly — 周报

## 步骤

1. `autosci_status`、`autosci_log { tail }`、`autosci_search` 近期实体。
2. 汇总：
   - 本周新增论文/概念/想法/实验；
   - 实验 run 状态与关键结果；
   - 卡点（缺数据/算力/引用/评审）；
   - 下周 3 件事（可验证）。
3. 写 `<workspace>/outputs/weekly-<YYYY-MM-DD>.md`（`write`）。
4. 用户要求时把计划同步到 `ideas`/`experiments` 状态；`autosci_log`.

## 约束

- 只写有记录的事实；不夸大进度。
- 周报是文件，不写进 wiki 实体页。
- 卡点要具体到可行动。

## 依赖

- 工具：`autosci_status`、`autosci_log`、`autosci_search`、`autosci_update`、`write`、`read`

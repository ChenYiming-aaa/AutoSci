---
name: autosci-exp-design
description: 把一个想法设计成实验：写清假设、baseline、消融、指标与最小验证，落成 experiments 页面。Use when 用户说设计实验、怎么做实验、消融、baseline、验证这个想法。
---

# autosci-exp-design — 实验设计

> 先有可反驳的假设，再有实验；先有 baseline，再有花活。

## 步骤

1. 读取想法与相关证据：`autosci_get { ref: "ideas/<slug>" }`、`autosci_context { purpose: "experiment" }`。
2. 设计并写入 `experiments` 页：
   - `linked_idea`（必填）、`hypothesis`、`setup`（model/dataset/hardware/framework）、`metrics`；
   - 基线（至少 2 个）、主实验、消融、敏感性分析；
   - 最小验证（单卡/单日）与失败判据。
3. `autosci_create { kind: "experiments", title, fields: { linked_idea: "ideas/<slug>", hypothesis, setup, metrics } }`。
4. `autosci_link { from: "ideas/<slug>", to: "experiments/<slug>", type: "tested_by", evidence }`。
5. 需要跑实验时，加载 `autosci-exp-run`（后续）或直接用 DSH 终端/后台作业；本地先跑 toy。
6. `autosci_lint` 自检，`autosci_log`.

## 约束

- 没有 baseline 的实验设计不落库。
- 不承诺未验证的指标；写「预期」而不是「结果」。
- 实验代码与结果放 `runs/` 或 `experiments/code/<slug>/`，不要放 wiki 正文。

## 依赖

- 工具：`autosci_get`、`autosci_context`、`autosci_create`、`autosci_link`、`autosci_lint`、`autosci_log`

---
name: autosci-repro
description: 复现一篇论文/基线：环境、数据、命令、预期指标与差异记录。Use when 用户说复现、reproduce、跑 baseline、对齐数字。
---

# autosci-repro — 复现

## 步骤

1. 选目标：论文页或用户指定 repo；记录 commit/版本。
2. 写复现清单（`outputs/repro-<slug>.md`）：环境、依赖、数据、命令、超参、预期指标、算力。
3. 逐步执行，记录实际版本与偏差；每步可独立验证（数据形状、loss 下降、小样本过拟合）。
4. 结果与论文对比：一致/部分一致/不一致；差异归因（实现/数据/超参/评测）。
5. 更新论文页 `repro_status`（字段不存在先问）；`autosci_log`.

## 约束

- 不修改论文页原始摘要与作者结论。
- 不一致时如实记录，不调参到「看起来对」。
- 大文件不进 Git。

## 依赖

- 工具：`autosci_get`、`autosci_update`、`autosci_log`、`pwsh`/`bash`、`write`、`read`

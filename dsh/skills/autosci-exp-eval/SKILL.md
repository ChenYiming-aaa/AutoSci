---
name: autosci-exp-eval
description: 汇总多次 run 的指标，做均值/方差/对比与显著性判断，回写实验结论。Use when 用户说评估结果、算均值、对比 baseline、显著性。
---

# autosci-exp-eval — 结果评估

## 步骤

1. `autosci-exp-status` 找到 run 列表与指标文件。
2. 读取每个 run 的 metrics（JSON/CSV/log 解析），按 baseline / 方法 / 消融分组。
3. 计算 mean/std（样本少时同时报 n 与原始值）；不要伪造显著性。
4. 输出：对比表、结论、失败/异常 run、还缺哪些种子/消融。
5. 经用户确认后把结论写回实验页（`result` 或正文 Results）；`autosci_log`.

## 约束

- n<3 时明确说「不足以判断显著性」。
- 不挑有利 run；异常值要列出。
- 所有数字可追溯到 run 日志。

## 依赖

- 工具：`autosci_search`、`autosci_get`、`autosci_update`、`autosci_log`、`read`、`write`

---
name: autosci-exp-status
description: 汇总实验运行状态与指标，指出失败/卡住/缺日志的 run。Use when 用户问实验跑到哪了、看结果、status、对比 runs。
---

# autosci-exp-status — 实验状态

## 步骤

1. `autosci_search { kind: "experiments" }` 或读指定实验页。
2. 扫描 `runs/<slug>/*/`：读 `meta.json`、`stdout.log` 尾部、退出码/状态文件。
3. 输出表格：run id、命令、状态（running/completed/failed）、关键指标、日志路径。
4. 对失败 run：提炼首个根因（OOM/缺包/数据路径/超时），给下一步。
5. 需要时更新实验页状态与结果；`autosci_log`.

## 约束

- 只读日志，不修改历史 run。
- 没有指标就说没有，不猜测。
- 大日志只读尾部。

## 依赖

- 工具：`autosci_search`、`autosci_get`、`autosci_update`、`autosci_log`、`read`、`glob`

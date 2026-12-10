---
name: autosci-exp-run
description: 运行一个已设计的实验：本地命令/后台作业、落 runs/ 日志、回写实验状态与结果。Use when 用户说跑实验、start run、执行 baseline、把实验跑起来。
---

# autosci-exp-run — 执行实验

> 先确认实验页有假设与 baseline，再跑；结果只写真实日志。

## 步骤

1. `autosci_get { ref: "experiments/<slug>" }` 检查 `hypothesis/setup/metrics`；缺 baseline 时先回到 `autosci-exp-design`。
2. 确认代码位置：`experiments/code/<slug>/` 或用户指定目录；确认入口命令。
3. 建 run 目录：`runs/<slug>/<YYYYMMDD-HHMMSS>/`，把命令、git commit、环境写进 `meta.json`（用 `write`）。
4. 用 `pwsh`（Windows）或 `bash` 启动：
   - 短任务：同步执行，`Tee-Object`/`tee` 到 `stdout.log`；
   - 长任务：DSH 后台作业 + `job_output` 轮询，或 `terminal_open`。
5. `autosci_update { ref: "experiments/<slug>", transition: "in_progress" }`；完成后按真实结果转 `completed` 或写失败原因。
6. 把关键指标写回实验页（`set: { result: ... }` 或正文 Results），只写日志中出现的数字。
7. `autosci_log "run <slug>: <status>"`；提醒用户 commit 代码与 runs 摘要（不提交大文件）。

## 约束

- 不伪造指标；失败也是结果。
- 不把大 checkpoint/数据集提交进 Git。
- 远程 GPU 目前未接入；需要时明确让用户提供 SSH/命令。

## 依赖

- 工具：`autosci_get`、`autosci_update`、`autosci_log`、`pwsh`/`bash`、`write`、`read`、`job_output`

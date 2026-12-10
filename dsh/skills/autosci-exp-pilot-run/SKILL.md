---
name: autosci-exp-pilot-run
description: 运行一个试点实验（Pilot Spec）：读 experiments/pilot/<slug>.yaml，生成最小实验代码，人工确认后本地/远端执行，产出 seed_*.json 与 pilot.log，不改 wiki。Use when 用户说跑 pilot、试点实验、pilot run、先小规模验证。
---

# autosci-exp-pilot-run — 试点实验执行

> Pilot 只回答“会不会明显崩”，不是最终性能；代码和配置必须经用户人工确认后才能跑。

## 输入

- `idea-slug`
- `env=local|remote`（默认 local）
- 文件：`experiments/pilot/<slug>.yaml`，根键 `pilot_spec`，必须有
  `implementation / setup / metrics / baseline / success_criterion`。

## 步骤

1. 读 spec：`read` 读 YAML；缺 spec 时先按 `autosci-ideate` 的 Pilot Spec 模板创建。
2. 读实现参考：相关论文页 `autosci_get papers/<slug>`；确认 repo、entry_point、改动点。
3. 检查数据与配置：模型、数据集路径、API key、显存、seeds。缺数据时先向用户确认路径与下载来源。
4. 生成代码到 `experiments/pilot/code/<slug>/`：
   - `train.py` / `config.yaml` / `run.sh` / `requirements.txt`
   - `results/seed_{N}.json`、`pilot.log`
   - 缩小配置：batch 为论文 1/4–1/8，steps 为 10%–30%，必须带 baseline。
5. 最小 sanity：10 step / 小样本，确认不崩、loss 有限、数据可读；失败修一次，仍失败就停。
6. **人工确认门（强制）**：展示代码、配置、数据路径、命令、预计时长；用户明确同意后才执行。
7. 运行：
   - 本地：`pwsh` 同步或 DSH 后台作业；GPU 先 `nvidia-smi`；日志 tee 到 `pilot.log`。
   - 远端：`autosci_remote { action: "run", project, command }`，先 `status` 确认连通。
8. 返回：结果表、每条 seed 指标、异常（OOM/NaN/发散）、运行时间；**不判断 pass/fail**，交给 `autosci-exp-pilot-eval`。
9. `autosci_log "pilot run <slug>: <status>"`。

## 约束

- 未经用户确认不得启动训练。
- 不修改 wiki 页面；不写 idea 的 pilot_result。
- 结果只记录真实日志里的数字。

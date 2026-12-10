---
name: autosci-exp-pilot-eval
description: 评估试点实验结果：读 seed_*.json 与 Pilot Spec，按 success_criterion 判定 pass/fail/inconclusive，回写 idea 的 pilot_result/failure_reason/status，并生成 PILOT_VERDICT_REPORT。Use when 用户说评估 pilot、pilot verdict、试点结果怎么样。
---

# autosci-exp-pilot-eval — 试点结果判定

> 试点阈值刻意宽松：能发现明显失败即可；不把噪声当结论。

## 步骤

1. 读 idea：`autosci_get ideas/<slug>`，记录当前 `status / pilot_result / failure_reason`。
2. 读 `experiments/pilot/<slug>.yaml` 的 `success_criterion` 与 `baseline.expected_value`。
3. 读 `experiments/pilot/code/<slug>/results/seed_*.json`，按 metric 计算 mean ± std；读 `pilot.log` 查 OOM/NaN/发散。
4. 判定：
   - **pass**：无明显失败；略差/持平/略好都算 pass；路径 C（现有方法在新设定下确实失败）也算 pass。
   - **fail**：发散、相对 baseline 严重退化、根本不可行。
   - **inconclusive**：噪声大、结果不清晰。
5. 回写 idea：
   - pass：`autosci_update { ref, set: { pilot_result: "pass — <指标对比>" } }`，状态不变。
   - fail：set `pilot_result`、`failure_reason`（必须以 `[pilot] ` 开头）；再 `transition: "failed"`。
   - inconclusive：`pilot_result: "inconclusive — needs full experiment"`。
6. 写 `experiments/pilot/<slug>/report.md`（PILOT_VERDICT_REPORT）：Verdict、Results Summary 表、Pilot Log 信号、Wiki Changes、Next Steps。
7. `autosci_log "pilot eval <slug>: <verdict>"`。
8. 向用户汇报 verdict 与下一步：pass → 正式实验；fail → 淘汰；inconclusive → 谨慎做全量。

## 约束

- 只处理已有 results 的 pilot。
- `failure_reason` 必须具体，不能写“pilot failed”。
- 生命周期只能向前：不能把 validated 改 failed。
- 不建图边。

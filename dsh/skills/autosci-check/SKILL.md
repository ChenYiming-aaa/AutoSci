---
name: autosci-check
description: 对科研工作区做契约体检：字段、枚举、断链、边、交叉引用；可 dry-run 或修复。Use when 用户说检查/体检/lint，或入库与批量编辑之后。
---

# autosci-check — 全库体检

> 先只读，再询问是否修复。

## 步骤

1. `autosci_status` 确认已初始化。
2. `autosci_lint { fix: false }`，按 🔴/🟡/🔵 汇总。
3. 对 🔴 错误给出「文件 + 字段/边」定位与修复建议。
4. 用户同意修复时：
   - `autosci_lint { fix: true, dryRun: true }` 展示将要做的修改；
   - 再 `autosci_lint { fix: true }` 执行。
5. 把结论写成 `wiki/outputs/lint-report-<date>.md`（需要留档时）。
6. `autosci_log "lint: <errors> errors, <warnings> warnings"`。

## 约束

- 不直接编辑 `wiki/graph/*.jsonl`。
- 未确认不执行 `fix: true`。
- 报告每个问题都带文件定位。

## 依赖

- 工具：`autosci_status`、`autosci_lint`、`autosci_log`

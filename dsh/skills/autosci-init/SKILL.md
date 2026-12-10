---
name: autosci-init
description: 初始化一个科研工作区：创建 wiki 脚手架与 Git 基线。Use when 用户新建科研项目、打开空文件夹，或 autosci_status 显示未初始化。
---

# autosci-init — 初始化科研工作区

> 幂等：已有页面不会被覆盖。

## 步骤

1. 调用 `autosci_status`，记录是否已有 `wiki/` 与 Git 仓库。
2. 调用 `autosci_init`（可带 `topic`）。
3. 如果工作区不是 Git 仓库：
   - 询问用户是否 `git init`；
   - 同意后在工作区执行 `git init`，写入 `.gitattributes` / `.gitignore`，做 baseline commit；
   - 拒绝则说明「无 worktree/无回滚」的能力差异。
4. 再次 `autosci_status`，把计数与路径报告给用户。
5. `autosci_log "初始化工作区 <topic>"`。

## 约束

- 不覆盖已有 wiki 页面。
- 不在用户未同意时 `git init`。
- 不在未确认时提交用户已有文件。

## 依赖

- 工具：`autosci_status`、`autosci_init`、`autosci_log`

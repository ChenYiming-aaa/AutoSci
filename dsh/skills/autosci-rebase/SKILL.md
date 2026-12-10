---
name: autosci-rebase
description: 把科研项目与远端/上游同步：fetch、比较、合并或变基，冲突时给可执行方案。Use when 用户说同步、rebase、拉上游、跟 origin 对齐。
---

# autosci-rebase — 同步与变基

## 步骤

1. `autosci_git { action: "status" }`：必须干净；脏工作区先 commit 或 stash（提示用户）。
2. `autosci_git { action: "remote" }` 确认 remote；`git fetch`（用 `pwsh`/`bash`）。
3. 比较：`git log --oneline HEAD..origin/<branch>` 与反向；决定 merge 还是 rebase。
4. 科研项目默认 **merge**（保留历史）；用户明确要线性历史才 rebase。
5. 冲突：列出文件与语义冲突；wiki 的 `index.md/log.md` 用 union 合并策略，正文冲突人工解决。
6. 解决后跑 `autosci_lint`，再 commit；`autosci_log "sync <remote>/<branch>"`.

## 约束

- 不 force push；不改写已推送历史。
- 不自动丢弃用户改动。
- 冲突未解决不提交。

## 依赖

- 工具：`autosci_git`、`autosci_lint`、`autosci_log`、`pwsh`/`bash`

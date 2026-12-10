# AutoSci 科研工作区

本目录是一个科研项目。`wiki/` 是长期记忆；`raw/` 是用户输入；`runs/` 是实验；`paper/`、`poster/` 是产出。

## 硬规则

1. `raw/papers/`、`raw/notes/`、`raw/web/` 属于用户，只读；外部抓取只能写 `raw/discovered/`，中间产物只能写 `raw/tmp/`。
2. `wiki/graph/` 是派生数据，只能通过 `autosci_link` / `autosci_lint` 维护，禁止手改 JSONL。
3. `wiki/log.md` 只追加，不重写。
4. 前向链接必须同时写反向（工具会自动处理；手写页面时必须自己补）。
5. 所有写操作优先用 `autosci_create/update/link`，不要直接 `write` 一个 wiki 页面（除非工具无法表达，且写后必须 `autosci_lint`）。
6. 并行任务使用分支 + worktree；子代理先 commit 再结束。
7. 合并只经 `autosci_merge`；不要手动 `git merge` 或手改 `wiki/graph/*.jsonl`。
8. 推送只经 `autosci_publish`：默认不 force、不直推 main。
9. 重要里程碑用 `autosci_archive` 打 tag + manifest + bundle。

## 工作流

- 建库：`autosci-init`
- 入库：`autosci` / 后续 `autosci-ingest`
- 查新/想法/实验/论文：加载对应 `autosci-*` 技能
- 自检：`autosci-check`
- 写入：`autosci-write`

## 引用

- 实体字段/枚举/生命周期：`runtime/schema/entities.yaml`
- 边类型/属性：`runtime/schema/edges.yaml`
- 正反链规则：`runtime/schema/xref.yaml`
- 页面骨架：`runtime/templates/*.md.tmpl`

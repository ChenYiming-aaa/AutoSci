# AutoSci 科研工作站

把 AutoSci 的科研记忆、方法学与工具带进 DeepSeek Harness：文献/概念/想法/实验/论文都在一个 Git 仓库里，对话驱动、可视化浏览、可回滚可留档。

## 能力

- 科研记忆：9 类实体、16 类边、生命周期、lint 校验。
- 入库：本地 PDF/TeX/Markdown/TXT、arXiv ID/URL；可选概念页与 `uses_concept` 边。
- 发现：arXiv 关键词检索候选（不写库）。
- Git 工作流：worktree 并行、顺序 merge、push/PR、tag + manifest + bundle 留档。
- UI：「科研」视图（概览/阅读）、设置页、`autosci_*` 工具卡。
- 技能（26 个）：`autosci`、`autosci-init`、`autosci-check`、`autosci-write`、`autosci-discover`、`autosci-ingest`、`autosci-ideate`、`autosci-review`、`autosci-exp-design`、`autosci-exp-run`、`autosci-exp-status`、`autosci-exp-eval`、`autosci-daily`、`autosci-paper-plan`、`autosci-paper-draft`、`autosci-paper-compile`、`autosci-refine`、`autosci-survey`、`autosci-novelty`、`autosci-rebase`、`autosci-migrate`、`autosci-cite`、`autosci-deep-read`、`autosci-weekly`、`autosci-repro`、`autosci-poster`。

## 安装

1. 仓库：`<AutoSci>/dsh`（本 bundle）。
2. 首次准备 Python：`python dsh/engine/bootstrap.py`（创建 `.venv` 并安装依赖）。
3. 安装 bundle：`plugin_manager install_bundle target=<AutoSci>/dsh`。
4. 新会话选择「科研工作站」预设；或在 View 里打开「科研」。

## 使用

- 初始化：对空文件夹说「建库，主题 X」。
- 入库：`autosci_ingest` 或说「把 2302.04542 入库，概念 Control Variates」。
- 体检：`autosci_lint` 或加载 `autosci-check`。
- 并行：`autosci_worktree create` → 在 worktree 内写入/提交 → `autosci_merge`。
- 留档：`autosci_archive tag=autosci/release-v0.1`。

## 限制

- `ctx.worktrees` 当前 profile 不可见，worktree 由引擎 `git worktree` 实现。
- `gh` 未登录时只能 push，不能自动开 PR。
- 26 个技能目前只实现了 6 个；实验/论文/海报为后续阶段。
- 未在浏览器端逐像素验证；若 View 空白，请查看会话控制台错误并反馈。

## 数据

- wiki 是 Markdown + JSONL，兼容上游 AutoSci。
- 引擎写前备份到 `.autosci/backup/`；`.autosci/` 与 `archive/` 默认被忽略。
- 不在本插件内上传任何文献或数据。

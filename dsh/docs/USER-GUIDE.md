# AutoSci 科研工作站 · 使用指南

## 1. 第一次使用

1. 在 AutoSci fork 根目录执行：
   - `python dsh/engine/bootstrap.py`
   - 确认 `<repo>/.venv` 已创建，且 `pymupdf/requests/feedparser/ruamel.yaml` 可导入。
2. 安装 bundle：
   - `plugin_manager install_bundle target=<AutoSci>/dsh`
3. 新建会话，Agent 预设选「科研工作站」。
4. 打开一个科研项目文件夹（本地目录或 Git 仓库）。

### 项目管理（多个项目统筹）

- 顶部「项目」下拉：直接切换已登记项目。
- 路径输入框右侧「打开」：打开任意绝对路径；「加入项目」把它登记到项目清单。
- 「项目管理」：查看所有项目的论文/概念/想法/方法/实验/边计数、Git 分支与脏状态；可切换、设为默认、移除。
- 登记表保存在 `%USERPROFILE%\.dsh\autosci-projects.json`；默认项目取其中的 `default`。
- 当前对话目录如果还没初始化，顶部会出现「初始化此目录」。
5. 说：「建库，主题 X」。

## 2. 日常流程

### 找论文
```
autosci_discover { query: "efficient attention", limit: 10 }
```
返回候选；不写库。选定后：
```
autosci_ingest { source: "2302.04542", tags: ["attention"], concepts: ["Control Variates"] }
```

### 读与改
- `autosci_search { kind: "papers", query: "..." }`
- `autosci_get { ref: "papers/xxx" }`
- `autosci_update { ref: "ideas/xxx", transition: "in_progress" }`
- `autosci_link { from, to, type, evidence, confidence }`
- `autosci_lint { fix: false }`

### 并行入库
```
autosci_worktree { action: "create", name: "ingest/paper-a" }   # 默认进入
# 在 worktree 内 create/link/lint
autosci_git { action: "commit", message: "autosci(ingest): paper-a" }
# 回到主 checkout 后
autosci_merge { branches: ["autosci/ingest/paper-a"] }
```

### 推送与留档
```
autosci_git { action: "commit", message: "..." }
autosci_publish { branch: "autosci/ingest/paper-a", push: true, pr: true }
autosci_archive { tag: "autosci/release-v0.1" }
```

## 3. 配置

- `dsh/cordis.patch.yml` 的 `autosci-host` 行可加 `config`：
  - `defaultProject`: 默认科研项目绝对路径（没有项目登记表时使用）
- 项目登记表：`%USERPROFILE%\.dsh\autosci-projects.json`，面板顶部「项目管理」维护
  - `python`: 自定义解释器
  - `engineLog`: true 时把引擎 stderr 打到 Host 日志
- 设置页「AutoSci」可保存浏览器侧的默认项目路径。

## 4. 故障排查

| 现象 | 处理 |
|---|---|
| 工具报 `engine exited before ready` | 运行 `dsh/engine/bootstrap.py`；确认 `.venv` 存在 |
| `no Python interpreter found` | 设置 `config.python` 或创建 `.venv` |
| 工具报 `E_NOT_GIT` | 工作区不是 Git 仓库：`git init && git add -A && git commit` |
| `autosci_publish` 报 `E_NO_REMOTE` | `git remote add origin <url>` |
| PR 报 `E_NO_GH` / `E_PR` | `gh auth login`，或手动在 GitHub 开 PR |
| View 空白 | 查看浏览器控制台；确认 bundle 已启用且页面已刷新 |
| 中文路径 rebuild 报错 | 已由 `[dsh-core]` 补丁修复；确认使用最新 `dsh/main` |

## 5. 开发

- 引擎：`dsh/engine`，可直接 `python -m dsh.engine.tests.smoke`。
- 测试：`python -m pytest dsh/engine/tests -q`。
- 打包：`python dsh/scripts/pack.py`（生成 `dsh/engine/core`，分发时使用）。
- 上游同步：`git fetch upstream && git merge upstream/main`；跑测试后再发布。

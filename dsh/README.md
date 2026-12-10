# dsh/ — DSH 集成层

> 把 AutoSci 接入 DeepSeek Harness 的 bundle、Host 插件、Python 引擎适配、26 个中文技能与 Research 视图。
>
> 状态：**scaffold**（分支 `dsh/main` 已建；按 P0→P5 实现）。

## 结构

```text
dsh/
├── package.json              # @local/dsh-autosci（bundle）
├── cordis.patch.yml          # host 插件 + autosci 预设
├── index.js                  # Host 入口（apply）
├── client.js                 # Client 构建产物
├── host/                     # 工具 / 路由 / 技能 / 命令 / 引擎守护 / Git
├── engine/                   # Python 引擎适配（linked 或 packed）
├── skills/                   # 26 个 DSH 技能
├── src/                      # Research 视图 / 右栏 / 工具卡 / 设置
├── workspace-template/       # 一键建库模板
└── scripts/pack.py           # linked → packed
```

## 运行模式

- **linked（开发）**：`install_bundle target=<AutoSci>/dsh`；引擎直接 `import` 上游 `../tools`，不复制。
- **packed（分发）**：`python dsh/scripts/pack.py` 复制 `tools/ runtime/ templates/` 到 `dsh/engine/core/` + `UPSTREAM.json`。

## 已验证的硬约束

1. 所有注册（工具、技能、路由、命令、prompt section）必须 `ctx.effect` 包裹；否则卸载后泄漏、无法重载。
2. 会话 cwd 用 `ctx.workingDirectory.ensure(exec.agent)`；`process.cwd()` 是 profile 目录。
3. `ctx.worktrees` 在当前 desktop profile 不可见 → worktree 默认走引擎 `git worktree`；服务可用时优先。
4. Host 路由必须校验 owner peer；PoC 未校验时会匿名 200。
5. 工具可用原生 JSON Schema 注册；不强制依赖 `defineTool`。

## 安装（P1 完成后）

```text
plugin_manager install_bundle target=<AutoSci>/dsh
```

在新会话选择「科研工作站」预设，打开本地科研项目或 GitHub 仓库。

## 上游

见根目录 `UPSTREAM.md`。`dsh/` 只增不改；核心补丁单独 commit 并记录。

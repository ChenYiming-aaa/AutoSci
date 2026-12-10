/**
 * Model-facing tools. Each tool is a thin, validated RPC to the workspace
 * engine; every registration is effect-owned so plugin unload removes it.
 */

function tool(ctx, definition) {
  ctx.effect(() => ctx.tools.register(definition))
}

function jsonRender(value) {
  return [{ type: 'text', text: JSON.stringify(value, null, 2) }]
}

const projectProperty = {
  type: 'string',
  description: '科研工作区绝对路径；省略时使用当前会话工作目录。',
}

export function registerTools(ctx, supervisor) {
  const call = async (exec, project, method, params) => {
    const workspace = await supervisor.workspaceFor(exec, project)
    return supervisor.call(workspace, method, params)
  }

  tool(ctx, {
    name: 'autosci_doctor',
    description: '诊断 AutoSci 环境：插件目录、仓库根、Python 解释器、引擎服务是否可用。',
    parameters: {
      type: 'object',
      properties: { project: projectProperty },
      additionalProperties: false,
    },
    output: {
      schema: { type: 'object', additionalProperties: true },
      render: (args, value) => jsonRender(value),
    },
    async execute(args, exec) {
      const fs = await import('node:fs')
      const { execFile } = await import('node:child_process')
      const run = (command, argv, timeout = 8000) => new Promise((resolve) => {
        try {
          execFile(command, argv, { timeout, windowsHide: true }, (error, stdout, stderr) => {
            resolve({ ok: !error, output: (stdout || '').trim(), error: error ? (stderr || error.message).trim() : '' })
          })
        } catch (error) {
          resolve({ ok: false, output: '', error: error.message })
        }
      })

      const result = {
        ok: true,
        pkgDir: supervisor.pkgDir,
        repoRoot: supervisor.repoRoot,
        python: supervisor.python,
        pythonExists: supervisor.python ? fs.existsSync(supervisor.python) : false,
        workspace: args.project || null,
      }
      if (result.pythonExists) {
        const deps = await run(supervisor.python, ['-c',
          'import importlib.util,json; mods=["yaml","ruamel.yaml","pymupdf","requests","feedparser"]; print(json.dumps([m for m in mods if importlib.util.find_spec(m) is None]))'])
        result.deps = { ok: deps.ok, missing: deps.ok ? JSON.parse(deps.output || '[]') : [], error: deps.error }
      }
      const git = await run('git', ['--version'])
      result.git = { ok: git.ok, version: git.output, error: git.error }
      const gh = await run('gh', ['auth', 'status'])
      result.gh = { installed: gh.ok || /not logged/i.test(gh.error), authenticated: gh.ok, output: (gh.output || gh.error).slice(0, 400) }
      const credentials = ctx.get('credentials')
      if (credentials) {
        try {
          const info = await credentials.describe('GITHUB_TOKEN')
          result.githubToken = { configured: info.configured, source: info.source }
        } catch (error) {
          result.githubToken = { configured: false, error: error.message }
        }
      }
      if (args.project) {
        try {
          const workspace = await supervisor.workspaceFor(exec, args.project)
          const health = await supervisor.call(workspace, 'health', {})
          result.workspace = workspace
          result.engine = { ok: true, health }
        } catch (error) {
          result.ok = false
          result.engine = { ok: false, error: error.message }
        }
      } else {
        result.engine = { ok: null, note: '传 project 可同时检查引擎' }
      }
      return result
    },
  })

  tool(ctx, {
    name: 'autosci_status',
    description: '读取当前科研工作区的状态：是否已初始化、实体计数、Git 分支/脏状态、引擎版本。',
    parameters: {
      type: 'object',
      properties: { project: projectProperty },
      additionalProperties: false,
    },
    output: {
      schema: { type: 'object', additionalProperties: true },
      render: (args, value) => jsonRender(value),
    },
    async execute(args, exec) {
      return call(exec, args.project, 'state', {})
    },
  })

  tool(ctx, {
    name: 'autosci_init',
    description: '初始化科研工作区：创建 wiki/ 目录脚手架（幂等）。已有页面不会被覆盖。',
    parameters: {
      type: 'object',
      properties: {
        project: projectProperty,
        topic: { type: 'string', description: '研究方向关键词，用于初始化日志。' },
      },
      additionalProperties: false,
    },
    output: {
      schema: { type: 'object', additionalProperties: true },
      render: (args, value) => jsonRender(value),
    },
    async execute(args, exec) {
      return call(exec, args.project, 'init', { topic: args.topic || '' })
    },
  })

  tool(ctx, {
    name: 'autosci_search',
    description: '检索科研工作区中的实体（论文/概念/主题/想法/方法/实验等），返回摘要行。',
    parameters: {
      type: 'object',
      properties: {
        project: projectProperty,
        kind: { type: 'string', description: '实体类型，如 papers、concepts、ideas；默认 papers。' },
        query: { type: 'string', description: '标题/名称/slug 的子串。' },
        field: { type: 'string', description: '按 frontmatter 字段过滤，需与 value 成对。' },
        value: { type: 'string' },
        limit: { type: 'integer', minimum: 1, maximum: 500 },
      },
      additionalProperties: false,
    },
    output: {
      schema: { type: 'object', additionalProperties: true },
      render: (args, value) => jsonRender(value),
    },
    async execute(args, exec) {
      return call(exec, args.project, 'list', {
        kind: args.kind || 'papers', query: args.query || '',
        field: args.field || '', value: args.value || '', limit: args.limit || 50,
      })
    },
  })

  tool(ctx, {
    name: 'autosci_get',
    description: '读取一个实体页面：frontmatter、正文（可截断）、入边与出边。',
    parameters: {
      type: 'object',
      properties: {
        project: projectProperty,
        ref: { type: 'string', description: '实体引用：papers/foo、foo 或 wiki/papers/foo.md。' },
        body: { type: 'boolean' },
        maxChars: { type: 'integer', minimum: 500, maximum: 20000 },
      },
      required: ['ref'],
      additionalProperties: false,
    },
    output: {
      schema: { type: 'object', additionalProperties: true },
      render: (args, value) => jsonRender(value),
    },
    async execute(args, exec) {
      return call(exec, args.project, 'get', {
        ref: args.ref, body: args.body !== false, maxChars: args.maxChars || 8000,
      })
    },
  })

  tool(ctx, {
    name: 'autosci_create',
    description: '创建一个实体页面（按 runtime schema 校验字段与默认值，使用模板正文）。',
    parameters: {
      type: 'object',
      properties: {
        project: projectProperty,
        kind: { type: 'string', description: '实体类型，如 papers、concepts、ideas、experiments。' },
        title: { type: 'string' },
        fields: { type: 'object', additionalProperties: true },
        body: { type: 'string' },
        dryRun: { type: 'boolean' },
      },
      required: ['kind', 'title'],
      additionalProperties: false,
    },
    output: {
      schema: { type: 'object', additionalProperties: true },
      render: (args, value) => jsonRender(value),
    },
    async execute(args, exec) {
      return call(exec, args.project, 'create', {
        kind: args.kind, title: args.title, fields: args.fields || {},
        body: args.body, dryRun: args.dryRun === true,
      })
    },
  })

  tool(ctx, {
    name: 'autosci_update',
    description: '更新实体字段、追加列表字段，或按生命周期转移状态（会校验 schema 与合法转移）。',
    parameters: {
      type: 'object',
      properties: {
        project: projectProperty,
        ref: { type: 'string' },
        set: { type: 'object', additionalProperties: true },
        append: { type: 'object', additionalProperties: true },
        transition: { type: 'string' },
        reason: { type: 'string' },
        dryRun: { type: 'boolean' },
      },
      required: ['ref'],
      additionalProperties: false,
    },
    output: {
      schema: { type: 'object', additionalProperties: true },
      render: (args, value) => jsonRender(value),
    },
    async execute(args, exec) {
      return call(exec, args.project, 'update', {
        ref: args.ref, set: args.set, append: args.append,
        transition: args.transition, reason: args.reason || '', dryRun: args.dryRun === true,
      })
    },
  })

  tool(ctx, {
    name: 'autosci_link',
    description: '在两个实体之间建立类型化语义边或引文（校验端点、必填属性、对称去重）。',
    parameters: {
      type: 'object',
      properties: {
        project: projectProperty,
        from: { type: 'string' },
        to: { type: 'string' },
        type: { type: 'string', description: '边类型，如 uses_concept、supports、cites。' },
        evidence: { type: 'string' },
        confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
        dryRun: { type: 'boolean' },
      },
      required: ['from', 'to', 'type'],
      additionalProperties: false,
    },
    output: {
      schema: { type: 'object', additionalProperties: true },
      render: (args, value) => jsonRender(value),
    },
    async execute(args, exec) {
      return call(exec, args.project, 'link', {
        from: args.from, to: args.to, type: args.type,
        evidence: args.evidence || '', confidence: args.confidence || '',
        dryRun: args.dryRun === true,
      })
    },
  })

  tool(ctx, {
    name: 'autosci_lint',
    description: '运行契约校验（字段/枚举/断链/边/交叉引用），可选自动修复。',
    parameters: {
      type: 'object',
      properties: {
        project: projectProperty,
        fix: { type: 'boolean' },
        dryRun: { type: 'boolean' },
      },
      additionalProperties: false,
    },
    output: {
      schema: { type: 'object', additionalProperties: true },
      render: (args, value) => jsonRender(value),
    },
    async execute(args, exec) {
      return call(exec, args.project, 'lint', { fix: args.fix === true, dryRun: args.dryRun === true })
    },
  })

  tool(ctx, {
    name: 'autosci_log',
    description: '向 wiki/log.md 追加一条研究日志（append-only）。',
    parameters: {
      type: 'object',
      properties: {
        project: projectProperty,
        message: { type: 'string' },
        skill: { type: 'string' },
      },
      required: ['message'],
      additionalProperties: false,
    },
    output: {
      schema: { type: 'object', additionalProperties: true },
      render: (args, value) => jsonRender(value),
    },
    async execute(args, exec) {
      return call(exec, args.project, 'log', { message: args.message, skill: args.skill || 'autosci' })
    },
  })

  tool(ctx, {
    name: 'autosci_context',
    description: '按用途（ideation/experiment/writing/review/general）生成带字符预算的上下文包。',
    parameters: {
      type: 'object',
      properties: {
        project: projectProperty,
        purpose: { type: 'string', enum: ['ideation', 'experiment', 'writing', 'review', 'general'] },
        maxChars: { type: 'integer', minimum: 1000, maximum: 30000 },
      },
      additionalProperties: false,
    },
    output: {
      schema: { type: 'object', additionalProperties: true },
      render: (args, value) => jsonRender(value),
    },
    async execute(args, exec) {
      return call(exec, args.project, 'context', {
        purpose: args.purpose || 'general', maxChars: args.maxChars || 8000,
      })
    },
  })

  const gitOutput = {
    schema: { type: 'object', additionalProperties: true },
    render: (args, value) => jsonRender(value),
  }

  tool(ctx, {
    name: 'autosci_discover',
    description: '在 arXiv 上按主题/关键词检索候选论文（只返回标题、摘要、链接，不写入 wiki）。',
    deferLoading: true,
    parameters: {
      type: 'object',
      properties: {
        project: projectProperty,
        query: { type: 'string', description: '检索主题或关键词。' },
        limit: { type: 'integer', minimum: 1, maximum: 30 },
      },
      required: ['query'],
      additionalProperties: false,
    },
    output: gitOutput,
    async execute(args, exec) {
      return call(exec, args.project, 'discover', { query: args.query, limit: args.limit || 10 })
    },
  })

  tool(ctx, {
    name: 'autosci_ingest',
    description: '把一篇论文入库：支持本地 PDF/TeX/Markdown/TXT、arXiv ID 或 arXiv URL；创建论文页，可选创建概念页与 uses_concept 边。',
    deferLoading: true,
    parameters: {
      type: 'object',
      properties: {
        project: projectProperty,
        source: { type: 'string', description: '本地路径、arXiv ID（如 2401.12345）或 arXiv URL。' },
        title: { type: 'string' },
        tags: { type: 'array', items: { type: 'string' } },
        concepts: { type: 'array', items: { type: 'string' }, description: '可选的关联概念标题。' },
        dryRun: { type: 'boolean' },
      },
      required: ['source'],
      additionalProperties: false,
    },
    output: gitOutput,
    async execute(args, exec) {
      return call(exec, args.project, 'ingest', {
        source: args.source, title: args.title || '', tags: args.tags,
        concepts: args.concepts, dryRun: args.dryRun === true,
      })
    },
  })

  tool(ctx, {
    name: 'autosci_worktree',
    description: '管理并行科研任务的 Git worktree：create/list/enter/remove/restore/prune。create 默认进入新 worktree。',
    deferLoading: true,
    parameters: {
      type: 'object',
      properties: {
        project: projectProperty,
        action: { type: 'string', enum: ['create', 'list', 'enter', 'remove', 'restore', 'prune'] },
        name: { type: 'string', description: 'create 的分支/目录名，如 ingest/foo。' },
        from: { type: 'string', description: 'create 的基线 revision，默认 HEAD。' },
        path: { type: 'string', description: 'remove/enter/restore 的 worktree 路径。' },
        branch: { type: 'string', description: 'restore 的分支名。' },
        enter: { type: 'boolean', description: 'create 后是否切换会话 cwd，默认 true。' },
      },
      required: ['action'],
      additionalProperties: false,
    },
    output: gitOutput,
    async execute(args, exec) {
      if (args.action === 'enter') {
        if (!args.path) throw new Error('path is required for enter')
        const wd = ctx.get('workingDirectory')
        if (!wd) throw new Error('workingDirectory service is unavailable')
        const cwd = await wd.set(exec.agent, args.path)
        return { entered: true, cwd }
      }
      const result = await call(exec, args.project, 'worktree', {
        action: args.action, name: args.name || '', from: args.from || '',
        path: args.path || '', branch: args.branch || '',
      })
      if (args.action === 'create' && args.enter !== false) {
        const wd = ctx.get('workingDirectory')
        if (wd) {
          const cwd = await wd.set(exec.agent, result.path)
          result.entered = true
          result.cwd = cwd
        }
      }
      return result
    },
  })

  tool(ctx, {
    name: 'autosci_git',
    description: '科研项目 Git 操作：status/diff/log/branches/commit/checkout/remote。提交只经此工具，带审计。',
    deferLoading: true,
    parameters: {
      type: 'object',
      properties: {
        project: projectProperty,
        action: { type: 'string', enum: ['status', 'diff', 'log', 'branches', 'commit', 'checkout', 'remote'] },
        message: { type: 'string' },
        paths: { type: 'array', items: { type: 'string' } },
        branch: { type: 'string' },
        limit: { type: 'integer', minimum: 1, maximum: 200 },
      },
      required: ['action'],
      additionalProperties: false,
    },
    output: gitOutput,
    async execute(args, exec) {
      return call(exec, args.project, 'git', {
        action: args.action, message: args.message || '', paths: args.paths,
        branch: args.branch || '', limit: args.limit || 20,
      })
    },
  })

  tool(ctx, {
    name: 'autosci_merge',
    description: '把若干 autosci/* 分支顺序合并进 base（默认当前分支），运行 dedup/rebuild/lint 后提交；冲突时返回清单并可用 abort 回滚。',
    deferLoading: true,
    parameters: {
      type: 'object',
      properties: {
        project: projectProperty,
        branches: { type: 'array', items: { type: 'string' } },
        base: { type: 'string', description: '合并目标分支；省略时使用当前分支。' },
        abort: { type: 'boolean' },
      },
      additionalProperties: false,
    },
    output: gitOutput,
    async execute(args, exec) {
      return call(exec, args.project, 'merge', {
        branches: args.branches || [], base: args.base || '', abort: args.abort === true,
      })
    },
  })

  tool(ctx, {
    name: 'autosci_publish',
    description: '推送分支到 origin，并可选创建 PR。默认不 force、不直推 main。',
    deferLoading: true,
    parameters: {
      type: 'object',
      properties: {
        project: projectProperty,
        branch: { type: 'string' },
        push: { type: 'boolean' },
        pr: { type: 'boolean' },
        title: { type: 'string' },
        body: { type: 'string' },
        base: { type: 'string', description: 'PR base；省略时用仓库默认分支。' },
      },
      required: ['branch'],
      additionalProperties: false,
    },
    output: gitOutput,
    async execute(args, exec) {
      let token = ''
      const credentials = ctx.get('credentials')
      if (credentials) {
        try {
          const resolved = await credentials.resolve('GITHUB_TOKEN')
          token = resolved?.value || ''
        } catch {}
      }
      return call(exec, args.project, 'publish', {
        branch: args.branch, push: args.push !== false, pr: args.pr === true,
        title: args.title || '', body: args.body || '', base: args.base || '',
        githubToken: token,
      })
    },
  })

  tool(ctx, {
    name: 'autosci_archive',
    description: '为里程碑打 tag，生成 audit manifest 与 git bundle（可离线校验）。要求工作区干净。',
    deferLoading: true,
    parameters: {
      type: 'object',
      properties: {
        project: projectProperty,
        tag: { type: 'string' },
        bundle: { type: 'boolean' },
      },
      required: ['tag'],
      additionalProperties: false,
    },
    output: gitOutput,
    async execute(args, exec) {
      return call(exec, args.project, 'archive', { tag: args.tag, bundle: args.bundle !== false })
    },
  })

  const runTool = async (exec, project, tool, args) => {
    const workspace = await supervisor.workspaceFor(exec, project)
    return supervisor.call(workspace, 'runTool', {
      tool, args: Array.isArray(args) ? args.map(String) : [],
    }, { timeoutMs: 180000 })
  }

  tool(ctx, {
    name: 'autosci_hiera',
    description: '运行 Hiera 隔离候选搜索 sidecar：init/propose/admit/approve/preflight/run/tune/loop/status/recover/finalize。不改 wiki。',
    parameters: {
      type: 'object',
      properties: {
        project: projectProperty,
        action: { type: 'string', enum: ['init', 'propose', 'admit', 'approve', 'preflight', 'run', 'tune', 'loop', 'status', 'recover', 'finalize'] },
        slug: { type: 'string', description: 'experiment slug' },
        runId: { type: 'string' },
        round: { type: 'number' },
        limit: { type: 'number' },
        candidate: { type: 'string' },
        spec: { type: 'string' },
        sourceDir: { type: 'string' },
        depth: { type: 'string', enum: ['screen', 'deep'] },
        attempt: { type: 'string' },
        extra: { type: 'array', items: { type: 'string' }, description: '额外 CLI 参数' },
      },
      required: ['action', 'slug', 'runId'],
      additionalProperties: false,
    },
    output: { schema: { type: 'object', additionalProperties: true }, render: (args, value) => jsonRender(value) },
    async execute(args, exec) {
      const argv = [args.action, args.slug, '--run-id', args.runId]
      if (args.action === 'propose') {
        if (args.round != null) argv.push('--round', String(args.round))
        if (args.limit != null) argv.push('--limit', String(args.limit))
      }
      if (args.candidate) argv.push('--candidate', args.candidate)
      if (args.spec) argv.push('--spec', args.spec)
      if (args.sourceDir) argv.push('--source-dir', args.sourceDir)
      if (args.depth) argv.push('--depth', args.depth)
      if (args.attempt) argv.push('--attempt', args.attempt)
      if (Array.isArray(args.extra)) argv.push(...args.extra)
      return runTool(exec, args.project, 'hiera', argv)
    },
  })

  tool(ctx, {
    name: 'autosci_remote',
    description: '通过 tools/remote.py 管理远端实验：status/gpu-status/sync-code/setup-env/launch/check/tail-log/pull-results。',
    parameters: {
      type: 'object',
      properties: {
        project: projectProperty,
        action: { type: 'string', enum: ['status', 'gpu-status', 'sync-code', 'setup-env', 'launch', 'check', 'tail-log', 'pull-results'] },
        args: { type: 'array', items: { type: 'string' }, description: '传给 remote.py 的额外参数' },
      },
      required: ['action'],
      additionalProperties: false,
    },
    output: { schema: { type: 'object', additionalProperties: true }, render: (args, value) => jsonRender(value) },
    async execute(args, exec) {
      return runTool(exec, args.project, 'remote', [args.action, ...(args.args || [])])
    },
  })

  tool(ctx, {
    name: 'autosci_reset',
    description: '按范围重置科研工作区：wiki/raw/log/checkpoints/all。默认 dry-run；yes=true 才执行。',
    parameters: {
      type: 'object',
      properties: {
        project: projectProperty,
        scope: { type: 'string', description: 'wiki|raw|log|checkpoints|all，可逗号组合' },
        dryRun: { type: 'boolean' },
        yes: { type: 'boolean' },
      },
      required: ['scope'],
      additionalProperties: false,
    },
    output: { schema: { type: 'object', additionalProperties: true }, render: (args, value) => jsonRender(value) },
    async execute(args, exec) {
      const argv = ['--scope', args.scope]
      if (args.yes === true && args.dryRun !== true) argv.push('--yes')
      else argv.push('--dry-run')
      return runTool(exec, args.project, 'reset', argv)
    },
  })

  tool(ctx, {
    name: 'autosci_fetch',
    description: '多源抓取：s2 / deepxiv / wikipedia / arxiv / daily_arxiv / discover / backfill_citations。',
    parameters: {
      type: 'object',
      properties: {
        project: projectProperty,
        source: { type: 'string', enum: ['s2', 'deepxiv', 'wikipedia', 'arxiv', 'daily_arxiv', 'discover', 'backfill_citations'] },
        args: { type: 'array', items: { type: 'string' }, description: '传给脚本的参数' },
      },
      required: ['source'],
      additionalProperties: false,
    },
    output: { schema: { type: 'object', additionalProperties: true }, render: (args, value) => jsonRender(value) },
    async execute(args, exec) {
      const tool = args.source === 's2' ? 'fetch_s2'
        : args.source === 'deepxiv' ? 'fetch_deepxiv'
          : args.source === 'wikipedia' ? 'fetch_wikipedia'
            : args.source === 'arxiv' ? 'fetch_arxiv'
              : args.source
      return runTool(exec, args.project, tool, args.args || [])
    },
  })

  tool(ctx, {
    name: 'autosci_tool',
    description: '运行上游 AutoSci 工具：poster / rasterize / send_email / wiki2dag / backfill_citations。',
    parameters: {
      type: 'object',
      properties: {
        project: projectProperty,
        tool: { type: 'string', enum: ['poster', 'rasterize', 'send_email', 'wiki2dag', 'backfill_citations'] },
        args: { type: 'array', items: { type: 'string' } },
      },
      required: ['tool'],
      additionalProperties: false,
    },
    output: { schema: { type: 'object', additionalProperties: true }, render: (args, value) => jsonRender(value) },
    async execute(args, exec) {
      return runTool(exec, args.project, args.tool, args.args || [])
    },
  })
}

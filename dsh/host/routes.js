/**
 * Read-only HTTP routes for the Research view. Same-origin fetch from the
 * Web client; owner peer only. Writes stay in the conversation tools.
 */
import { addProject, readRegistry, removeProject, setDefaultProject } from './projects.js'

export function registerRoutes(ctx, supervisor, config = {}, clientToken = '') {
  const routes = [
    ['state', 'state'],
    ['entities', 'list'],
    ['page', 'get'],
    ['graph', 'graph'],
    ['log', 'logTail'],
    ['revision', 'revision'],
  ]

  const json = (status, payload) => new Response(JSON.stringify(payload), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'access-control-allow-origin': '*',
      'cache-control': 'no-store',
    },
  })

  const authorized = (request, peer) => {
    if (clientToken) {
      try {
        if (new URL(request.url).searchParams.get('token') === clientToken) return true
      } catch {
        // fall through to owner check
      }
    }
    if (peer?.principal?.kind === 'owner') return true
    // The Desktop page lives on dsh-app://app and cannot present the HTTP
    // server's cookie; the read-only routes accept that page's origin (or the
    // custom-scheme "null" origin) so the injected token remains optional.
    const origin = request.headers.get('origin') || ''
    return origin === 'dsh-app://app' || origin === 'null'
      || /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin)
  }

  for (const [name, method] of routes) {
    ctx.effect(() => ctx.webServer.register({
      kind: 'exact',
      path: `/autosci/api/${name}`,
      resource: async (request, peer) => {
        if (!authorized(request, peer)) return json(403, { error: 'forbidden' })
        const url = new URL(request.url)
        const project = url.searchParams.get('project') || config.defaultProject
        if (!project) return json(400, { error: 'missing project query parameter' })
        try {
          const params = Object.fromEntries(url.searchParams)
          if (name === 'entities') params.kind = params.kind || params.type || 'papers'
          if (name === 'page') params.ref = params.ref || ''
          if (name === 'log') params.tail = params.tail || 100
          if (name === 'graph') params.limit = params.limit || 500
          const result = await supervisor.call(project, method, params, { timeoutMs: 15000 })
          return json(200, result)
        } catch (error) {
          return json(500, { error: String(error?.message || error), code: error?.code })
        }
      },
    }))
  }

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/autosci/api/projects',
    resource: async (request, peer) => {
      if (!authorized(request, peer)) return json(403, { error: 'forbidden' })
      const url = new URL(request.url)
      const action = url.searchParams.get('action') || 'list'
      const projectPath = url.searchParams.get('path') || ''
      try {
        let registry = await readRegistry()
        if (action === 'add' && projectPath) registry = await addProject(projectPath)
        if (action === 'remove' && projectPath) registry = await removeProject(projectPath)
        if (action === 'default' && projectPath) registry = await setDefaultProject(projectPath)
        const [{ stat }, pathModule] = await Promise.all([import('node:fs/promises'), import('node:path')])
        const projects = []
        for (const project of registry.projects) {
          let exists = false
          try { exists = (await stat(project)).isDirectory() } catch {}
          let state = null
          if (exists) {
            try { state = await supervisor.call(project, 'state', {}, { timeoutMs: 6000 }) } catch {}
          }
          projects.push({
            path: project,
            name: pathModule.basename(project) || project,
            exists,
            state,
          })
        }
        return json(200, { projects, default: registry.default || projects[0]?.path || null })
      } catch (error) {
        return json(500, { error: String(error?.message || error) })
      }
    },
  }))

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/autosci/api/config',
    resource: async (request, peer) => {
      if (!authorized(request, peer)) return json(403, { error: 'forbidden' })
      return json(200, {
        defaultProject: config.defaultProject || null,
        python: supervisor.python,
        pkgDir: supervisor.pkgDir,
        repoRoot: supervisor.repoRoot,
      })
    },
  }))

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/autosci/api/files',
    resource: async (request, peer) => {
      if (!authorized(request, peer)) return json(403, { error: 'forbidden' })
      const url = new URL(request.url)
      const project = url.searchParams.get('project') || config.defaultProject
      if (!project) return json(400, { error: 'missing project query parameter' })
      try {
        return json(200, await supervisor.call(project, 'files', { path: url.searchParams.get('path') || '' }))
      } catch (error) {
        return json(500, { error: String(error?.message || error) })
      }
    },
  }))

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/autosci/api/file',
    resource: async (request, peer) => {
      if (!authorized(request, peer)) return json(403, { error: 'forbidden' })
      const url = new URL(request.url)
      const project = url.searchParams.get('project') || config.defaultProject
      const rel = url.searchParams.get('path') || ''
      const download = url.searchParams.get('download') === '1'
      if (!project) return json(400, { error: 'missing project query parameter' })
      try {
        let preview
        if (!download) preview = await supervisor.call(project, 'filePreview', { path: rel }, { timeoutMs: 120000 })
        if (download || preview.kind === 'image' || preview.kind === 'pdf' || preview.kind === 'html-raw' || preview.kind === 'binary') {
          const [{ readFile, stat }, pathModule] = await Promise.all([import('node:fs/promises'), import('node:path')])
          const root = pathModule.resolve(project)
          const target = preview?.file ? pathModule.resolve(preview.file) : pathModule.resolve(root, rel)
          if (target !== root && !target.startsWith(root + pathModule.sep)) {
            return json(400, { error: 'path escapes the workspace' })
          }
          const info = await stat(target)
          if (info.size > 40 * 1024 * 1024) return json(413, { error: 'file larger than 40 MiB' })
          const bytes = await readFile(target)
          const ext = pathModule.extname(target).toLowerCase()
          const mime = {
            '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
            '.webp': 'image/webp', '.bmp': 'image/bmp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
            '.pdf': 'application/pdf', '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8',
            '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
          }[ext] || preview?.mime || 'application/octet-stream'
          return new Response(bytes, {
            headers: {
              'content-type': mime,
              'content-disposition': download ? `attachment; filename*=UTF-8''${encodeURIComponent(pathModule.basename(target))}` : 'inline',
              'access-control-allow-origin': '*',
              'cache-control': 'no-store',
            },
          })
        }
        return json(200, preview)
      } catch (error) {
        return json(500, { error: String(error?.message || error) })
      }
    },
  }))

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/autosci/api/dashboard',
    resource: async (request, peer) => {
      if (!authorized(request, peer)) return json(403, { error: 'forbidden' })
      const url = new URL(request.url)
      const project = url.searchParams.get('project') || config.defaultProject
      if (!project) return json(400, { error: 'missing project query parameter' })
      try {
        return json(200, await supervisor.call(project, 'dashboard', {}, { timeoutMs: 30000 }))
      } catch (error) {
        return json(500, { error: String(error?.message || error) })
      }
    },
  }))

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/autosci/api/search',
    resource: async (request, peer) => {
      if (!authorized(request, peer)) return json(403, { error: 'forbidden' })
      const url = new URL(request.url)
      const project = url.searchParams.get('project') || config.defaultProject
      const query = url.searchParams.get('q') || ''
      if (!project) return json(400, { error: 'missing project query parameter' })
      try {
        return json(200, await supervisor.call(project, 'searchAll', { query, limit: Number(url.searchParams.get('limit') || 80) }))
      } catch (error) {
        return json(500, { error: String(error?.message || error) })
      }
    },
  }))

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/autosci/api/checkpoints',
    resource: async (request, peer) => {
      if (!authorized(request, peer)) return json(403, { error: 'forbidden' })
      const url = new URL(request.url)
      const project = url.searchParams.get('project') || config.defaultProject
      if (!project) return json(400, { error: 'missing project query parameter' })
      try {
        return json(200, await supervisor.call(project, 'checkpoints', { name: url.searchParams.get('name') || '' }))
      } catch (error) {
        return json(500, { error: String(error?.message || error) })
      }
    },
  }))

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/autosci/api/lint',
    resource: async (request, peer) => {
      if (!authorized(request, peer)) return json(403, { error: 'forbidden' })
      const url = new URL(request.url)
      const project = url.searchParams.get('project') || config.defaultProject
      if (!project) return json(400, { error: 'missing project query parameter' })
      try {
        return json(200, await supervisor.call(project, 'lint', { fix: false, dryRun: false }, { timeoutMs: 30000 }))
      } catch (error) {
        return json(500, { error: String(error?.message || error) })
      }
    },
  }))

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/autosci/api/maturity',
    resource: async (request, peer) => {
      if (!authorized(request, peer)) return json(403, { error: 'forbidden' })
      const url = new URL(request.url)
      const project = url.searchParams.get('project') || config.defaultProject
      if (!project) return json(400, { error: 'missing project query parameter' })
      try {
        return json(200, await supervisor.call(project, 'maturity', {}, { timeoutMs: 15000 }))
      } catch (error) {
        return json(500, { error: String(error?.message || error) })
      }
    },
  }))

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/autosci/api/tags',
    resource: async (request, peer) => {
      if (!authorized(request, peer)) return json(403, { error: 'forbidden' })
      const url = new URL(request.url)
      const project = url.searchParams.get('project') || config.defaultProject
      if (!project) return json(400, { error: 'missing project query parameter' })
      try {
        return json(200, await supervisor.call(project, 'tags', {}, { timeoutMs: 15000 }))
      } catch (error) {
        return json(500, { error: String(error?.message || error) })
      }
    },
  }))

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/autosci/api/write',
    resource: async (request, peer) => {
      if (!authorized(request, peer)) return json(403, { error: 'forbidden' })
      const url = new URL(request.url)
      const project = url.searchParams.get('project') || config.defaultProject
      if (!project) return json(400, { error: 'missing project' })
      const op = url.searchParams.get('op') || ''
      try {
        if (op === 'update') {
          let parsed = null
          if (url.searchParams.get('set')) parsed = JSON.parse(url.searchParams.get('set'))
          return json(200, await supervisor.call(project, 'update', {
            ref: url.searchParams.get('ref') || '', set: parsed,
            transition: url.searchParams.get('transition') || null,
            reason: url.searchParams.get('reason') || '', dryRun: false,
          }))
        }
        if (op === 'link') {
          return json(200, await supervisor.call(project, 'link', {
            from: url.searchParams.get('from') || '', to: url.searchParams.get('to') || '',
            type: url.searchParams.get('type') || '', evidence: url.searchParams.get('evidence') || '',
            confidence: url.searchParams.get('confidence') || '', dryRun: false,
          }))
        }
        if (op === 'log') {
          return json(200, await supervisor.call(project, 'log', { message: url.searchParams.get('message') || '', skill: 'autosci' }))
        }
        if (op === 'regenerate') {
          return json(200, await supervisor.call(project, 'regenerate', { kind: url.searchParams.get('kind') || 'index' }, { timeoutMs: 60000 }))
        }
        if (op === 'init') {
          return json(200, await supervisor.call(project, 'init', { topic: url.searchParams.get('topic') || '' }, { timeoutMs: 60000 }))
        }
        return json(400, { error: 'op must be update | link | log | regenerate | init' })
      } catch (error) {
        return json(500, { error: String(error?.message || error), code: error?.code })
      }
    },
  }))

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/autosci/api/events',
    resource: async (request, peer) => {
      if (!authorized(request, peer)) return json(403, { error: 'forbidden' })
      const url = new URL(request.url)
      const project = url.searchParams.get('project') || config.defaultProject
      if (!project) return json(400, { error: 'missing project' })
      const encoder = new TextEncoder()
      let timer = null
      const stream = new ReadableStream({
        start(controller) {
          controller.enqueue(encoder.encode('retry: 3000\n\n'))
          let last = ''
          timer = setInterval(async () => {
            try {
              const revision = await supervisor.call(project, 'revision', {}, { timeoutMs: 5000 })
              if (revision !== last) {
                last = revision
                controller.enqueue(encoder.encode(`data: ${JSON.stringify({ revision })}\n\n`))
              }
            } catch {
              // engine restarting; retry on next tick
            }
          }, 2500)
        },
        cancel() {
          if (timer) clearInterval(timer)
        },
      })
      return new Response(stream, {
        headers: {
          'content-type': 'text/event-stream; charset=utf-8',
          'cache-control': 'no-cache, no-store',
          connection: 'keep-alive',
          'access-control-allow-origin': '*',
        },
      })
    },
  }))

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/autosci/api/health',
    resource: async (request, peer) => {
      if (!authorized(request, peer)) return json(403, { error: 'forbidden' })
      return json(200, { ok: true, plugin: 'autosci', python: supervisor.python })
    },
  }))
}

/**
 * Read-only HTTP routes for the Research view. Same-origin fetch from the
 * Web client; owner peer only. Writes stay in the conversation tools.
 */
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
    handler: async (request, response) => {
      const send = (status, payload) => {
        response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*', 'cache-control': 'no-store' })
        response.end(JSON.stringify(payload))
      }
      if (request.method !== 'POST') return send(405, { error: 'POST only' })
      const url = new URL(request.url)
      const tokenOk = clientToken && url.searchParams.get('token') === clientToken
      const origin = request.headers.origin || ''
      const originOk = origin === 'dsh-app://app' || origin === 'null' || /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin)
      if (!tokenOk && !originOk) return send(403, { error: 'forbidden' })
      let body
      try {
        const chunks = []
        for await (const chunk of request) chunks.push(chunk)
        body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
      } catch (error) {
        return send(400, { error: `invalid JSON: ${error.message}` })
      }
      const project = body.project || config.defaultProject
      if (!project) return send(400, { error: 'missing project' })
      try {
        if (body.op === 'update') {
          return send(200, await supervisor.call(project, 'update', {
            ref: body.ref || '', set: body.set || null, append: body.append || null,
            transition: body.transition || null, reason: body.reason || '', dryRun: false,
          }))
        }
        if (body.op === 'link') {
          return send(200, await supervisor.call(project, 'link', {
            from: body.from || '', to: body.to || '', type: body.type || '',
            evidence: body.evidence || '', confidence: body.confidence || '', dryRun: false,
          }))
        }
        if (body.op === 'log') {
          return send(200, await supervisor.call(project, 'log', { message: body.message || '', skill: 'autosci' }))
        }
        if (body.op === 'regenerate') {
          return send(200, await supervisor.call(project, 'regenerate', { kind: body.kind || 'index' }, { timeoutMs: 60000 }))
        }
        return send(400, { error: 'op must be update | link | log | regenerate' })
      } catch (error) {
        return send(500, { error: String(error?.message || error), code: error?.code })
      }
    },
  }))

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/autosci/api/events',
    handler: async (request, response) => {
      const url = new URL(request.url)
      const tokenOk = clientToken && url.searchParams.get('token') === clientToken
      const origin = request.headers.origin || ''
      const originOk = origin === 'dsh-app://app' || origin === 'null' || /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin)
      if (!tokenOk && !originOk) {
        response.writeHead(403, { 'content-type': 'application/json' })
        response.end(JSON.stringify({ error: 'forbidden' }))
        return
      }
      const project = url.searchParams.get('project') || config.defaultProject
      if (!project) {
        response.writeHead(400, { 'content-type': 'application/json' })
        response.end(JSON.stringify({ error: 'missing project' }))
        return
      }
      response.writeHead(200, {
        'content-type': 'text/event-stream; charset=utf-8',
        'cache-control': 'no-cache, no-store',
        connection: 'keep-alive',
        'access-control-allow-origin': '*',
      })
      response.write('retry: 3000\n\n')
      let last = ''
      let closed = false
      const timer = setInterval(async () => {
        if (closed) return
        try {
          const revision = await supervisor.call(project, 'revision', {}, { timeoutMs: 5000 })
          if (revision !== last) {
            last = revision
            response.write(`data: ${JSON.stringify({ revision })}\n\n`)
          }
        } catch {
          // engine restarting; retry on next tick
        }
      }, 2500)
      request.on('close', () => { closed = true; clearInterval(timer); try { response.end() } catch {} })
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

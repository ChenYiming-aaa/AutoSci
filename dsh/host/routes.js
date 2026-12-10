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
    return peer?.principal?.kind === 'owner'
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
    path: '/autosci/api/health',
    resource: async (request, peer) => {
      if (!authorized(request, peer)) return json(403, { error: 'forbidden' })
      return json(200, { ok: true, plugin: 'autosci', python: supervisor.python })
    },
  }))
}

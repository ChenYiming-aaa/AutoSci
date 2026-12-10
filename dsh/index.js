import { randomBytes } from 'node:crypto'
import { EngineSupervisor } from './host/supervisor.js'
import { registerTools } from './host/tools.js'
import { registerSkills } from './host/skills.js'
import { registerRoutes } from './host/routes.js'

export const inject = ['tools', 'skills', 'webServer']

export function apply(ctx, config = {}) {
  const supervisor = new EngineSupervisor(ctx, config)
  ctx.effect(() => () => supervisor.dispose())

  // Desktop pages live on dsh-app://app, so relative /autosci/api fetch would hit
  // the app shell. Inject the loopback origin + a per-activation token instead.
  const clientToken = randomBytes(24).toString('hex')
  ctx.effect(() => ctx.on('webserver/index-inject', (table, peer) => {
    if (peer?.principal?.kind !== 'owner') return
    let origin
    try {
      origin = ctx.webServer.getOrigin()
    } catch {
      return
    }
    table.push({ kind: 'global', name: '__AUTOSCI__', value: { origin, token: clientToken } })
  }))

  registerTools(ctx, supervisor, config)
  registerSkills(ctx, config)
  registerRoutes(ctx, supervisor, config, clientToken)
}

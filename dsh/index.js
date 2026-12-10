import { EngineSupervisor } from './host/supervisor.js'
import { registerTools } from './host/tools.js'
import { registerSkills } from './host/skills.js'
import { registerRoutes } from './host/routes.js'

export const inject = ['tools', 'skills', 'webServer']

export function apply(ctx, config = {}) {
  const supervisor = new EngineSupervisor(ctx, config)
  ctx.effect(() => () => supervisor.dispose())

  registerTools(ctx, supervisor, config)
  registerSkills(ctx, config)
  registerRoutes(ctx, supervisor, config)
}

/**
 * Skill provider: exposes dsh/skills/*\/SKILL.md to the DSH skill registry.
 * Effect-owned; bodies are re-read on every get().
 */
import { readName, readSkill } from './skill-files.js'

export function registerSkills(ctx, config = {}) {
  const skills = ctx.get('skills')
  if (!skills) return
  const root = new URL('../skills/', import.meta.url)
  ctx.effect(() => skills.registerProvider(() => ({
    name: 'autosci',
    async list() {
      const { readdir } = await import('node:fs/promises')
      const entries = await readdir(root, { withFileTypes: true })
      const out = []
      for (const entry of entries) {
        if (!entry.isDirectory()) continue
        const skill = await readSkill(root, entry.name)
        if (!skill) continue
        out.push({
          name: skill.name,
          description: skill.description,
          whenToUse: skill.whenToUse,
          source: 'custom',
          provider: 'autosci',
          rank: 0,
          locator: entry.name,
          invocation: { modelInvocable: true, userInvocable: true },
        })
      }
      return out
    },
    async get(candidate) {
      const skill = await readSkill(root, candidate.locator)
      if (!skill) return undefined
      return {
        ...candidate,
        content: skill.content,
        resourceBase: { kind: 'directory', path: skill.dir },
      }
    },
  })))
}

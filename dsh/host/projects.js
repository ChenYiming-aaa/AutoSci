/**
 * Local project registry for the AutoSci panel. Kept outside the plugin so one
 * registry follows the user across sessions and profiles.
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'

export function registryPath() {
  return process.env.DSH_AUTOSCI_PROJECTS
    || path.join(homedir(), '.dsh', 'autosci-projects.json')
}

export async function readRegistry() {
  try {
    const text = await readFile(registryPath(), 'utf8')
    const data = JSON.parse(text)
    const projects = Array.isArray(data.projects)
      ? data.projects.filter((item) => typeof item === 'string' && item.trim())
      : []
    return { projects: [...new Set(projects.map((item) => path.resolve(item)))], default: data.default || '' }
  } catch {
    return { projects: [], default: '' }
  }
}

export async function writeRegistry(data) {
  const target = registryPath()
  await mkdir(path.dirname(target), { recursive: true })
  const projects = [...new Set((data.projects || []).filter((item) => typeof item === 'string' && item.trim()).map((item) => path.resolve(item)))]
  const payload = { projects, default: data.default && projects.includes(path.resolve(data.default)) ? path.resolve(data.default) : (projects[0] || '') }
  await writeFile(target, JSON.stringify(payload, null, 2) + '\n', 'utf8')
  return payload
}

export async function addProject(project) {
  const current = await readRegistry()
  const resolved = path.resolve(String(project || ''))
  if (!current.projects.includes(resolved)) current.projects.push(resolved)
  if (!current.default) current.default = resolved
  return writeRegistry(current)
}

export async function removeProject(project) {
  const current = await readRegistry()
  const resolved = path.resolve(String(project || ''))
  const projects = current.projects.filter((item) => item !== resolved)
  const fallback = current.default === resolved ? (projects[0] || '') : current.default
  return writeRegistry({ projects, default: fallback })
}

export async function setDefaultProject(project) {
  const current = await readRegistry()
  const resolved = path.resolve(String(project || ''))
  if (!current.projects.includes(resolved)) current.projects.push(resolved)
  return writeRegistry({ ...current, default: resolved })
}

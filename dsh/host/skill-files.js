import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const SKILL_RE = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/

function parseScalar(text) {
  const value = text.trim()
  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
    return value.slice(1, -1)
  }
  return value
}

export async function readSkill(rootUrl, dirName) {
  const dir = fileURLToPath(new URL(`${dirName}/`, rootUrl))
  const file = join(dir, 'SKILL.md')
  let raw
  try {
    raw = await readFile(file, 'utf8')
  } catch {
    return null
  }
  const match = raw.match(SKILL_RE)
  const meta = {}
  if (match) {
    for (const line of match[1].split(/\r?\n/)) {
      const kv = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/)
      if (kv) meta[kv[1]] = parseScalar(kv[2])
    }
  }
  const content = raw
  return {
    name: meta.name || dirName,
    description: meta.description || `AutoSci skill: ${dirName}`,
    whenToUse: meta.whenToUse,
    content,
    dir,
  }
}

export const readName = (rootUrl, dirName) => readSkill(rootUrl, dirName).then((s) => s?.name)

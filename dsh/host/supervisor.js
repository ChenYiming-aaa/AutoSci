/**
 * EngineSupervisor spawns one Python engine per workspace and speaks loopback
 * JSON-RPC to it. All spawned processes are effect-owned by the plugin.
 */
import { spawn, execFileSync } from 'node:child_process'
import { existsSync, realpathSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomBytes } from 'node:crypto'
import { createInterface } from 'node:readline'

function commandPath(command) {
  try {
    const locator = process.platform === 'win32' ? 'where' : 'which'
    const output = execFileSync(locator, [command], { encoding: 'utf8', windowsHide: true })
    const first = output.split(/\r?\n/).map((line) => line.trim()).find(Boolean)
    return first || null
  } catch {
    return null
  }
}

function packageDir() {
  let dir
  try {
    const require = createRequire(import.meta.url)
    dir = dirname(require.resolve('@local/dsh-autosci/package.json'))
  } catch {
    // supervisor.js lives in <pkg>/host, so the package root is one level up.
    dir = dirname(dirname(fileURLToPath(import.meta.url)))
  }
  try {
    return realpathSync(dir)
  } catch {
    return dir
  }
}

function resolvePython(repoRoot, config) {
  const absolute = []
  if (config.python) absolute.push(config.python)
  if (process.platform === 'win32') absolute.push(join(repoRoot, '.venv', 'Scripts', 'python.exe'))
  else absolute.push(join(repoRoot, '.venv', 'bin', 'python'))
  if (process.env.DSH_HOME) {
    absolute.push(join(process.env.DSH_HOME, 'dsh-runtimes', 'dsh-primary-runtime', 'dependencies', 'python', 'python.exe'))
  }
  for (const candidate of absolute) {
    if (candidate && existsSync(candidate)) return candidate
  }
  for (const command of process.platform === 'win32' ? ['python', 'python3'] : ['python3', 'python']) {
    const found = commandPath(command)
    if (found && !found.toLowerCase().includes('windowsapps')) return found
  }
  throw new Error(
    `no Python interpreter found. Expected ${join(repoRoot, '.venv', 'Scripts', 'python.exe')} ` +
    'or an interpreter on PATH. Run P0 bootstrap first.',
  )
}

export class EngineSupervisor {
  constructor(ctx, config = {}) {
    this.ctx = ctx
    this.config = config
    this.pkgDir = packageDir()
    this.repoRoot = dirname(this.pkgDir)
    this.python = resolvePython(this.repoRoot, config)
    this.engines = new Map()
    this.disposed = false
  }

  async workspaceFor(exec, project) {
    const wd = this.ctx.get('workingDirectory')
    const cwd = wd ? await wd.ensure(exec.agent) : process.cwd()
    const target = project ? (isAbsolute(project) ? project : resolve(cwd, project)) : cwd
    try {
      return realpathSync(target)
    } catch {
      throw new Error(`workspace does not exist: ${target}`)
    }
  }

  privateKey(workspace) {
    return workspace
  }

  async ensure(workspace) {
    if (this.disposed) throw new Error('AutoSci engine supervisor is disposed')
    const key = this.privateKey(workspace)
    const current = this.engines.get(key)
    if (current) {
      if (current.status === 'ready' && !current.child.killed) return current
      if (current.promise) return current.promise
    }
    if (current) this.stop(key)

    const token = randomBytes(32).toString('hex')
    const child = spawn(this.python, ['-m', 'engine.server', '--workspace', workspace, '--port', '0', '--token', token], {
      cwd: this.pkgDir,
      env: { ...process.env, PYTHONPATH: this.repoRoot },
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    })

    const instance = { child, token, url: null, status: 'starting', stderr: '', promise: null }
    this.engines.set(key, instance)

    if (child.stderr) {
      child.stderr.setEncoding('utf8')
      child.stderr.on('data', (chunk) => {
        instance.stderr = (instance.stderr + chunk).slice(-8000)
        if (this.config.engineLog === true) console.error('[autosci]', chunk.trim())
      })
    }

    const ready = new Promise((resolveReady, rejectReady) => {
      const timer = setTimeout(() => rejectReady(new Error(`engine handshake timed out\n${instance.stderr}`)), 20000)
      const rl = createInterface({ input: child.stdout })
      rl.on('line', (line) => {
        const text = line.trim()
        if (!text) return
        try {
          const message = JSON.parse(text)
          if (message.event === 'ready') {
            clearTimeout(timer)
            instance.url = `http://127.0.0.1:${message.port}`
            instance.status = 'ready'
            resolveReady(instance)
          }
        } catch {
          // Non-protocol stdout is engine log noise.
        }
      })
      child.once('error', (error) => {
        clearTimeout(timer)
        rejectReady(new Error(`cannot start engine (${this.python}): ${error.message}`))
      })
      child.once('exit', (code) => {
        clearTimeout(timer)
        rejectReady(new Error(`engine exited before ready (code ${code})\n${instance.stderr}`))
      })
    })
    instance.promise = ready

    try {
      return await ready
    } catch (error) {
      this.stop(key)
      throw error
    }
  }

  stop(key) {
    const instance = this.engines.get(key)
    if (!instance) return
    this.engines.delete(key)
    instance.status = 'stopped'
    try {
      instance.child.kill('SIGKILL')
    } catch {
      try {
        instance.child.kill()
      } catch {
        // ignore
      }
    }
  }

  async call(workspace, method, params = {}, { timeoutMs = 30000 } = {}) {
    const engine = await this.ensure(workspace)
    const response = await fetch(`${engine.url}/rpc`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${engine.token}` },
      body: JSON.stringify({ id: randomBytes(8).toString('hex'), method, params }),
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (!response.ok) throw new Error(`engine HTTP ${response.status}`)
    const payload = await response.json()
    if (payload.error) {
      const error = new Error(payload.error.message || 'engine error')
      error.code = payload.error.code
      error.data = payload.error.data
      throw error
    }
    return payload.result
  }

  dispose() {
    this.disposed = true
    for (const key of [...this.engines.keys()]) this.stop(key)
  }
}

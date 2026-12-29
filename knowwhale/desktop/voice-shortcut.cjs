const path = require('node:path')
const fs = require('node:fs/promises')
const { createHash } = require('node:crypto')
const { spawn, execFile } = require('node:child_process')
const { createInterface } = require('node:readline')
const run = require('node:util').promisify(execFile)

// Use one canonical order for the panel, persisted setting and Electron.
function validShortcut(value) {
  if (value === 'Fn' || value === 'off') return true
  if (typeof value !== 'string' || value.length > 48) return false
  return /^(?:F(?:[1-9]|1[0-9])|(?=Command|Control|Alt)(?:Command\+)?(?:Control\+)?(?:Alt\+)?(?:Shift\+)?(?:[A-Z0-9]|Space|F[1-9]|F1[0-9]))$/.test(value)
}

async function startFn(cache) {
  const source = path.join(__dirname, 'fn-key.c')
  const version = createHash('sha256').update(await fs.readFile(source)).digest('hex').slice(0, 16)
  const file = path.join(cache, 'fn-key-' + process.arch + '-' + version)
  try {
    await fs.access(file, fs.constants.X_OK)
  } catch {
    await run('/usr/bin/xcode-select', ['-p'])
    const tmp = await fs.mkdtemp(path.join(cache, 'fn-build-'))
    try {
      const binary = path.join(tmp, 'fn-key')
      await run('/usr/bin/clang', ['-O2', source, '-framework', 'CoreGraphics', '-o', binary], { timeout: 30000 })
      await fs.rename(binary, file)
    } finally {
      await fs.rm(tmp, { recursive: true, force: true })
    }
  }
  return spawn(file, [], { stdio: ['ignore', 'pipe', 'ignore'] })
}

class VoiceShortcut {
  constructor(registry, activate, report, launch) {
    Object.assign(this, { registry, activate, report, launch })
  }

  configure(key, blocked = '') {
    if (!validShortcut(key)) key = 'off'
    if (this.binding?.key === key && this.binding.blocked === blocked) return
    this.close()
    const binding = this.binding = { key, blocked }
    if (key === 'off') return this.report(key, 'off')
    if (blocked) return this.report(key, blocked)
    const trigger = () => {
      if (this.binding === binding) this.activate()
    }
    if (key === 'Fn') {
      void this.watch(binding, trigger)
      return
    }
    try {
      binding.registered = this.registry.register(key, trigger)
    } catch {
      binding.registered = false
    }
    this.report(key, binding.registered ? 'ready' : 'conflict')
  }

  async watch(binding, trigger) {
    const failed = () => {
      if (this.binding === binding) this.report('Fn', 'unavailable')
    }
    try {
      const child = await this.launch()
      child.once('error', failed)
      if (this.binding !== binding) return child.kill()
      binding.child = child
      child.once('exit', failed)
      createInterface({ input: child.stdout }).on('line', line => {
        if (this.binding !== binding) return
        if (line === 'ready') this.report('Fn', 'ready')
        if (line === 'tap') trigger()
      })
    } catch {
      failed()
    }
  }

  close() {
    const old = this.binding
    this.binding = null
    old?.child?.kill()
    if (old?.registered) this.registry.unregister(old.key)
  }
}

module.exports = { validShortcut, VoiceShortcut, startFn }

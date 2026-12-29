import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { legacyDesktop, migrateDirectory } from './migration.mjs'
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { randomBytes } from 'node:crypto'

function expandHome(input) {
  const text = String(input ?? '').trim()
  if (text === '~') return os.homedir()
  if (text.startsWith('~/')) return path.join(os.homedir(), text.slice(2))
  return text
}

function isFile(file) {
  try {
    return fs.statSync(file).isFile()
  } catch {
    return false
  }
}

function binaryInside(candidate) {
  const resolved = path.resolve(expandHome(candidate))
  if (isFile(resolved)) return resolved
  let isDirectory = false
  try {
    isDirectory = fs.statSync(resolved).isDirectory()
  } catch {
    return null
  }
  if (!isDirectory) return null
  const options = process.platform === 'darwin'
    ? [
        path.join(resolved, 'Contents', 'MacOS', 'Electron'),
        path.join(resolved, 'Electron.app', 'Contents', 'MacOS', 'Electron'),
      ]
    : process.platform === 'win32'
      ? [path.join(resolved, 'electron.exe')]
      : [path.join(resolved, 'electron')]
  for (const option of options) if (isFile(option)) return option
  return null
}

/**
 * Find an Electron runtime that can run the desktop companion app.
 * DSH Desktop installs one under $DSH_HOME/electron (used by dsh-pet as well).
 */
export function resolveElectronBinary(explicitPath) {
  if (explicitPath) return binaryInside(explicitPath)
  const candidates = []
  if (process.env.KNOWWHALE_ELECTRON_PATH) candidates.push(process.env.KNOWWHALE_ELECTRON_PATH)
  const dshHome = process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
  const runtime = path.join(dshHome, 'electron')
  if (process.platform === 'darwin') candidates.push(path.join(runtime, 'Electron.app', 'Contents', 'MacOS', 'Electron'), runtime)
  else if (process.platform === 'win32') candidates.push(path.join(runtime, 'electron.exe'), runtime)
  else candidates.push(path.join(runtime, 'electron'), runtime)
  for (const candidate of candidates) {
    const binary = binaryInside(candidate)
    if (binary) return binary
  }
  return null
}

const MISSING_RUNTIME = '未找到可用的 Electron 运行时（通常位于 ~/.dsh/electron）。请先安装 dsh-pet 的 Electron 运行时，或设置 KNOWWHALE_ELECTRON_PATH 后重试。'

export class DesktopPetManager {
  /**
   * @param {{pluginRoot: string, desktopAppDir?: string, getEndpoint: () => string, electronPath?: string, userDataDir?: string, logger?: any}} options
   */
  constructor(options = {}) {
    this.pluginRoot = options.pluginRoot
    this.desktopAppDir = options.desktopAppDir || path.join(this.pluginRoot, 'desktop')
    this.getEndpoint = options.getEndpoint
    this.explicitElectronPath = options.electronPath || ''
    const home = process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
    const previous = path.join(home, legacyDesktop)
    this.userDataDir = options.userDataDir && options.userDataDir !== previous
      ? options.userDataDir : path.join(home, 'knowwhale-desktop-pet')
    this.previousDir = this.userDataDir === path.join(home, 'knowwhale-desktop-pet') ? previous : null
    this.logger = options.logger ?? null
    this.token = randomBytes(24).toString('hex')
    this.child = null
    this.enabled = false
    this.running = false
    this.stopping = false
    this.error = ''
    this.startedAt = 0
    this.tail = ''
    this.binary = undefined
  }

  _resolveBinary() {
    if (this.binary === undefined) this.binary = resolveElectronBinary(this.explicitElectronPath)
    return this.binary
  }

  getStatus() {
    const supported = Boolean(this._resolveBinary())
    return {
      enabled: Boolean(this.enabled),
      running: Boolean(this.running && this.child),
      ...(this.child && this.shortcut ? { shortcut: this.shortcut } : {}),
      supported,
      error: this.error || (this.enabled && !supported ? MISSING_RUNTIME : ''),
    }
  }

  async setEnabled(enabled) {
    this.enabled = Boolean(enabled)
    if (this.enabled) {
      if (this.previousDir) {
        await migrateDirectory(this.previousDir, this.userDataDir)
        this.previousDir = null
      }
      if (this.enabled && !this.child) this._start()
    } else {
      await this._stopChild()
      this.error = ''
    }
    return this.getStatus()
  }

  async stop() {
    this.enabled = false
    await this._stopChild()
  }

  _start() {
    const binary = this._resolveBinary()
    if (!binary) {
      this.running = false
      this.error = MISSING_RUNTIME
      this.logger?.warn?.(`[knowwhale] ${MISSING_RUNTIME}`)
      return
    }
    let origin = ''
    try {
      origin = String(this.getEndpoint?.() || '')
    } catch (error) {
      this.running = false
      this.error = `桌面浮窗拿不到本机地址：${error?.message || error}`
      return
    }
    let stateUrl
    try {
      const url = new URL('/api/knowwhale-desktop/state', origin)
      url.searchParams.set('token', this.token)
      stateUrl = url.toString()
    } catch {
      this.running = false
      this.error = '桌面浮窗拿不到有效的本机地址。'
      return
    }
    const env = { ...process.env }
    delete env.ELECTRON_RUN_AS_NODE
    env.KNOWWHALE_DESKTOP_STATE_URL = stateUrl
    env.KNOWWHALE_DESKTOP_PARENT_PID = String(process.pid)
    env.KNOWWHALE_DESKTOP_USER_DATA = this.userDataDir
    env.KNOWWHALE_DESKTOP_APP_DIR = this.desktopAppDir
    this.tail = ''
    this.error = ''
    this.stopping = false
    let child
    try {
      child = spawn(binary, [this.desktopAppDir], {
        cwd: this.desktopAppDir,
        env,
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
      })
    } catch (error) {
      this.running = false
      this.child = null
      this.error = `桌面浮窗启动失败：${error?.message || error}`
      this.logger?.warn?.(`[knowwhale] ${this.error}`)
      return
    }
    this.child = child
    this.shortcut = null
    this.running = true
    this.startedAt = Date.now()
    const capture = (chunk) => {
      this.tail = `${this.tail}${String(chunk)}`.slice(-1800)
    }
    child.stdout?.on('data', capture)
    if (child.stdout) createInterface({ input: child.stdout }).on('line', line => {
      if (this.child !== child) return
      const match = /^kw-shortcut ([A-Za-z0-9+]{1,48}) (ready|off|conflict|unavailable|speaker|model|paused)$/.exec(line)
      if (match) this.shortcut = { key: match[1], status: match[2] }
    })
    child.stderr?.on('data', capture)
    child.on('error', (error) => {
      if (this.child !== child) return
      this.child = null
      this.running = false
      this.error = `桌面浮窗启动失败：${error?.message || error}`
      this.logger?.warn?.(`[knowwhale] ${this.error}`)
    })
    child.on('exit', (code, signal) => {
      if (this.child !== child) return
      this.child = null
      this.running = false
      if (this.stopping || !this.enabled) return
      const reason = code ?? signal ?? '未知'
      const tail = this.tail.trim().split(/\r?\n/).slice(-2).join(' ').slice(0, 240)
      this.error = `桌面浮窗已退出（${reason}）${tail ? `：${tail}` : ''}`
      this.logger?.warn?.(`[knowwhale] ${this.error}`)
    })
  }

  async _stopChild() {
    const child = this.child
    if (!child) {
      this.running = false
      return
    }
    this.stopping = true
    await new Promise((resolve) => {
      let settled = false
      const done = () => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        resolve()
      }
      const timer = setTimeout(() => {
        try { child.kill('SIGKILL') } catch {}
        done()
      }, 2500)
      timer.unref?.()
      child.once('exit', done)
      try {
        child.kill('SIGTERM')
      } catch {
        done()
      }
    })
    if (this.child === child) this.child = null
    this.running = false
    this.stopping = false
  }
}

export const desktopInternals = { binaryInside, MISSING_RUNTIME }

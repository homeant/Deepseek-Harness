import os from 'node:os'
import path from 'node:path'
import fsp from 'node:fs/promises'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)
const HISTORY_LENGTH = 36
const MIB = 1024 * 1024

function clampPercent(value) {
  const number = Number(value)
  if (!Number.isFinite(number)) return null
  return Math.max(0, Math.min(100, Math.round(number * 10) / 10))
}

function cpuTimes() {
  const cores = os.cpus()
  let idle = 0
  let total = 0
  for (const core of cores) {
    idle += core.times.idle
    total += core.times.user + core.times.nice + core.times.sys + core.times.idle + core.times.irq
  }
  return { idle, total }
}

/** Parse the PerformanceStatistics dictionary that Apple's IOAccelerator exposes. */
export function parseIoregGpu(text) {
  const source = String(text || '')
  const readNumber = (key) => {
    const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const match = source.match(new RegExp(`"${escaped}"\\s*=\\s*(\\d+)`))
    return match ? Number(match[1]) : null
  }
  const device = readNumber('Device Utilization %')
  const tiler = readNumber('Tiler Utilization %')
  const renderer = readNumber('Renderer Utilization %')
  const used = readNumber('In use system memory')
  const allocated = readNumber('Alloc system memory')
  const inferred = device
    ?? (tiler !== null && renderer !== null ? Math.round((tiler + renderer) / 2) : tiler ?? renderer)
  if (inferred === null) return { available: false, reason: '可用加速器里没有利用率字段' }
  return {
    available: true,
    percent: clampPercent(inferred),
    memoryUsedBytes: used ?? allocated,
    memoryAllocatedBytes: allocated,
    tilerPercent: tiler,
    rendererPercent: renderer,
  }
}

async function sampleNvidia() {
  const { stdout } = await execFileAsync('nvidia-smi', [
    '--query-gpu=name,utilization.gpu,memory.used,memory.total,temperature.gpu',
    '--format=csv,noheader,nounits',
  ], { timeout: 2200, maxBuffer: 1024 * 1024 })
  const rows = String(stdout).trim().split(/\r?\n/).map(line => line.split(',').map(part => part.trim())).filter(row => row.length >= 5)
  if (!rows.length) return { available: false, reason: 'nvidia-smi 没有返回显卡' }
  let util = 0
  let used = 0
  let total = 0
  let maxTemp = null
  let temperature = 0
  let temperatures = 0
  const names = []
  for (const [name, utilization, memoryUsed, memoryTotal, temp] of rows) {
    if (name) names.push(name)
    util += Number(utilization) || 0
    used += (Number(memoryUsed) || 0) * MIB
    total += (Number(memoryTotal) || 0) * MIB
    const parsedTemp = Number(temp)
    if (Number.isFinite(parsedTemp)) {
      maxTemp = maxTemp === null ? parsedTemp : Math.max(maxTemp, parsedTemp)
      temperature += parsedTemp
      temperatures += 1
    }
  }
  return {
    available: true,
    name: Array.from(new Set(names)).join(' / ') || 'NVIDIA GPU',
    percent: clampPercent(util / rows.length),
    memoryUsedBytes: used,
    memoryTotalBytes: total || null,
    memoryPercent: total ? clampPercent((used / total) * 100) : null,
    temperatureC: maxTemp ?? (temperatures ? Math.round(temperature / temperatures) : null),
    memoryLabel: '显存',
    detail: `NVIDIA · ${rows.length} 张` ,
  }
}

async function readNumberFile(file) {
  try {
    const value = Number((await fsp.readFile(file, 'utf8')).trim())
    return Number.isFinite(value) ? value : null
  } catch {
    return null
  }
}

async function sampleLinuxAmd() {
  let cards = []
  try {
    cards = (await fsp.readdir('/sys/class/drm')).filter(name => /^card\d+$/.test(name)).sort()
  } catch {
    return { available: false, reason: '没有可用的 NVIDIA 或 AMD 监控后端' }
  }
  const samples = []
  for (const card of cards) {
    const device = path.join('/sys/class/drm', card, 'device')
    const busy = await readNumberFile(path.join(device, 'gpu_busy_percent'))
    if (busy === null) continue
    const used = await readNumberFile(path.join(device, 'mem_info_vram_used'))
    const total = await readNumberFile(path.join(device, 'mem_info_vram_total'))
    samples.push({ util: busy, used, total })
  }
  if (!samples.length) return { available: false, reason: '没有找到可读的 GPU 利用率节点' }
  const used = samples.reduce((sum, item) => sum + (item.used ?? 0), 0)
  const total = samples.reduce((sum, item) => sum + (item.total ?? 0), 0)
  return {
    available: true,
    name: `AMD GPU${samples.length > 1 ? ` ×${samples.length}` : ''}`,
    percent: clampPercent(samples.reduce((sum, item) => sum + item.util, 0) / samples.length),
    memoryUsedBytes: used || null,
    memoryTotalBytes: total || null,
    memoryPercent: total ? clampPercent((used / total) * 100) : null,
    temperatureC: null,
    memoryLabel: '显存',
    detail: 'Linux DRM · sysfs',
  }
}

export class SystemMonitor {
  /**
   * @param {{clock?: () => number}} options
   */
  constructor(options = {}) {
    this.clock = options.clock ?? Date.now
    this.cpuModel = (os.cpus()[0]?.model || os.arch() || 'CPU').replace(/\s+/g, ' ').trim()
    this.prevCpu = cpuTimes()
    this.cpuPrimed = false
    this.lastCpuPercent = 0
    this.lastSample = null
    this.lastSampleAt = 0
    this.inflight = null
    this.gpuCache = null
    this.gpuCacheAt = 0
    this.gpuInflight = null
    this.cpuHistory = []
    this.gpuHistory = []
  }

  get memoryTotalBytes() {
    return os.totalmem()
  }

  /** Sample CPU on every call (throttled to 700 ms) and GPU at a slightly lower cadence. */
  async sample(options = {}) {
    const now = this.clock()
    if (this.inflight) return this.inflight
    if (!options.force && this.lastSample && now - this.lastSampleAt < 700) return this.lastSample
    const pending = (async () => {
      let at = now
      if (!this.cpuPrimed) {
        // The first os.cpus() delta needs a real interval; otherwise a first
        // status call would always report 0% CPU.
        this.cpuPrimed = true
        await new Promise(resolve => setTimeout(resolve, 120))
        at = this.clock()
      }
      return this._sample(at)
    })().finally(() => { this.inflight = null })
    this.inflight = pending
    return pending
  }

  async _sample(now) {
    const cpu = this._sampleCpu(now)
    const gpu = await this._cachedGpu(now)
    this.cpuHistory.push(cpu.percent)
    if (this.cpuHistory.length > HISTORY_LENGTH) this.cpuHistory.shift()
    if (gpu.available) {
      this.gpuHistory.push(gpu.percent)
      if (this.gpuHistory.length > HISTORY_LENGTH) this.gpuHistory.shift()
    }
    const sample = {
      sampledAt: now,
      cpu,
      gpu,
      history: {
        cpu: [...this.cpuHistory],
        gpu: [...this.gpuHistory],
        gpuAvailable: gpu.available,
      },
    }
    this.lastSample = sample
    this.lastSampleAt = now
    return sample
  }

  _sampleCpu(now) {
    const current = cpuTimes()
    const deltaTotal = current.total - this.prevCpu.total
    const deltaIdle = current.idle - this.prevCpu.idle
    let percent = this.lastCpuPercent
    if (deltaTotal > 0) {
      percent = clampPercent((1 - deltaIdle / deltaTotal) * 100) ?? 0
      this.lastCpuPercent = percent
    }
    this.prevCpu = current
    const totalMemory = os.totalmem()
    const freeMemory = os.freemem()
    const usedMemory = Math.max(0, totalMemory - freeMemory)
    const loads = os.loadavg()
    return {
      percent,
      model: this.cpuModel,
      cores: os.cpus().length,
      load1: Math.round((loads[0] || 0) * 100) / 100,
      load5: Math.round((loads[1] || 0) * 100) / 100,
      load15: Math.round((loads[2] || 0) * 100) / 100,
      memoryUsedBytes: usedMemory,
      memoryTotalBytes: totalMemory,
      memoryPercent: totalMemory ? clampPercent((usedMemory / totalMemory) * 100) : null,
      uptimeSec: Math.floor(os.uptime()),
      sampledAt: now,
    }
  }

  async _cachedGpu(now) {
    const ttl = this.gpuCache?.available ? 1500 : 15000
    if (this.gpuCache && now - this.gpuCacheAt < ttl) return this.gpuCache
    if (this.gpuInflight) return this.gpuInflight
    const pending = this._sampleGpu().catch((error) => ({
      available: false,
      reason: `读取 GPU 状态失败：${error?.message || '未知错误'}`,
    })).then((result) => {
      const percent = result.available ? clampPercent(result.percent) : null
      const normalized = { ...result, percent }
      if (normalized.available && normalized.memoryTotalBytes && normalized.memoryUsedBytes !== null) {
        normalized.memoryPercent = clampPercent((normalized.memoryUsedBytes / normalized.memoryTotalBytes) * 100)
      }
      this.gpuCache = normalized
      this.gpuCacheAt = this.clock()
      return normalized
    }).finally(() => { this.gpuInflight = null })
    this.gpuInflight = pending
    return pending
  }

  async _sampleGpu() {
    if (process.platform === 'darwin') {
      const { stdout } = await execFileAsync('ioreg', ['-l', '-w', '0', '-r', '-c', 'IOAccelerator'], {
        timeout: 1800,
        maxBuffer: 16 * MIB,
      })
      const parsed = parseIoregGpu(stdout)
      if (!parsed.available) return parsed
      const totalMemory = os.totalmem()
      const used = parsed.memoryUsedBytes
      return {
        available: true,
        name: /Apple/i.test(this.cpuModel) ? `${this.cpuModel} GPU` : 'Apple GPU',
        percent: parsed.percent,
        memoryUsedBytes: used,
        memoryTotalBytes: totalMemory,
        memoryPercent: used !== null ? clampPercent((used / totalMemory) * 100) : null,
        temperatureC: null,
        memoryLabel: '统一内存',
        detail: 'Apple Metal · ioreg',
      }
    }

    try {
      return await sampleNvidia()
    } catch (error) {
      if (error?.code !== 'ENOENT') {
        const fallback = process.platform === 'linux' ? await sampleLinuxAmd() : null
        if (fallback?.available) return fallback
        return { available: false, reason: `nvidia-smi 读取失败：${error?.message || '未知错误'}` }
      }
    }
    if (process.platform === 'linux') return sampleLinuxAmd()
    return { available: false, reason: '当前系统没有可用的 GPU 监控后端' }
  }
}

export const monitorInternals = { clampPercent, HISTORY_LENGTH }

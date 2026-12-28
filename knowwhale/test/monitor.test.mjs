import test from 'node:test'
import assert from 'node:assert/strict'
import { SystemMonitor, parseIoregGpu } from '../lib/monitor.mjs'

const SAMPLE = '"PerformanceStatistics" = {"In use system memory (driver)"=0,"Alloc system memory"=28702998528,"Tiler Utilization %"=14,"Renderer Utilization %"=32,"Device Utilization %"=32,"In use system memory"=23048142848}'

test('parseIoregGpu reads Apple accelerator utilization and memory', () => {
  const parsed = parseIoregGpu(SAMPLE)
  assert.equal(parsed.available, true)
  assert.equal(parsed.percent, 32)
  assert.equal(parsed.tilerPercent, 14)
  assert.equal(parsed.rendererPercent, 32)
  assert.equal(parsed.memoryUsedBytes, 23048142848)
})

test('parseIoregGpu fails closed when no utilization field exists', () => {
  const parsed = parseIoregGpu('"PerformanceStatistics" = {"Alloc system memory"=123}')
  assert.equal(parsed.available, false)
  assert.match(parsed.reason, /利用率/)
})

test('SystemMonitor sample shape includes CPU, GPU and bounded history', async () => {
  let now = 1000
  const monitor = new SystemMonitor({ clock: () => now })
  monitor._sampleGpu = async () => ({
    available: true,
    name: 'Test GPU',
    percent: 42,
    memoryUsedBytes: 1024,
    memoryTotalBytes: 4096,
    memoryLabel: '显存',
    detail: 'test',
  })
  const first = await monitor.sample({ force: true })
  assert.equal(typeof first.cpu.percent, 'number')
  assert.ok(first.cpu.percent >= 0 && first.cpu.percent <= 100)
  assert.equal(first.cpu.cores >= 1, true)
  assert.equal(first.gpu.available, true)
  assert.equal(first.gpu.percent, 42)
  assert.equal(first.gpu.memoryPercent, 25)
  assert.equal(first.history.cpu.length, 1)
  assert.equal(first.history.gpu[0], 42)
  now += 5000
  for (let i = 0; i < 40; i += 1) {
    now += 2000
    await monitor.sample({ force: true })
  }
  const last = await monitor.sample({ force: true })
  assert.equal(last.history.cpu.length, 36)
  assert.equal(last.history.gpu.length, 36)
  assert.equal(last.gpu.memoryLabel, '显存')
})

test('SystemMonitor survives an unavailable GPU backend', async () => {
  let now = 1000
  const monitor = new SystemMonitor({ clock: () => now })
  monitor._sampleGpu = async () => ({ available: false, reason: 'no backend' })
  const sample = await monitor.sample({ force: true })
  assert.equal(sample.gpu.available, false)
  assert.equal(sample.gpu.percent, null)
  assert.equal(sample.history.gpuAvailable, false)
})

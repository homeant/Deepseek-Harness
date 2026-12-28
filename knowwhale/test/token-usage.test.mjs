import test from 'node:test'
import assert from 'node:assert/strict'
import { loadUsage, recordUsage, usageSnapshot } from '../lib/token-usage.mjs'

test('usage periods use local midnight and roll older dates into the lifetime count', () => {
  const date = offset => new Date(2026, 2, 12 + offset, 0, 0, 1).getTime()
  const saved = loadUsage(null, date(-90))
  const sample = { provider: 'local', model: 'a/b', usage: { inputTokens: 2, outputTokens: 3 } }
  for (const offset of [-90, -30, -29, -7, -6, -1, 0]) recordUsage(saved, date(offset), 'voice', [sample])
  const reopened = loadUsage(JSON.parse(JSON.stringify(saved)), date(0))
  assert.equal(reopened.rows.length, 6)
  const { since, all, today, week, month } = usageSnapshot(reopened, date(0))
  assert.equal(since, date(-90))
  assert.deepEqual([all, today, week, month].map(rows => rows[0].total), [35, 5, 15, 25])
  assert.deepEqual(usageSnapshot(reopened, date(1)).today, [])
})

test('malformed records are ignored and invalid samples never subtract tokens', () => {
  const saved = loadUsage({ rows: [null, {}, { purpose: '__proto__' }] }, 0)
  assert.deepEqual(saved.rows, [])
  const route = { model: 'm', provider: 'p' }
  recordUsage(saved, 0, 'story', [
    { ...route, usage: { inputTokens: -1, outputTokens: 10 } },
    { ...route, usage: { inputTokens: 0, outputTokens: 0 } },
  ])
  assert.deepEqual(usageSnapshot(saved, 0).today[0].byPurpose.story,
    { input: 0, uncached: 0, cacheRead: 0, cacheWrite: 0, output: 0, total: 0, calls: 2, missing: 1 })
})

test('legacy input stays unclassified when mixed with cache samples and rolled up', () => {
  const now = new Date(2026, 0, 10, 12).getTime()
  const day = Date.UTC(2026, 0, 10) / 86400000
  const route = { provider: 'cloud', model: 'chat' }
  const saved = loadUsage({ since: now, rows: [
    { ...route, day, purpose: 'voice', input: 100, output: 12, total: 112, calls: 1, missing: 0 },
  ] }, now)
  const sample = { ...route, usage: { inputTokens: 7, cacheReadTokens: 6, cacheWriteTokens: 3, outputTokens: 4 } }
  recordUsage(saved, now, 'voice', [sample])
  const mixed = { input: 116, uncached: 7, cacheRead: 6, cacheWrite: 3, output: 16, total: 132, calls: 2, missing: 0 }
  assert.deepEqual(usageSnapshot(saved, now).today[0].byPurpose.voice, mixed)
  const later = now + 40 * 86400000
  const reopened = loadUsage(JSON.parse(JSON.stringify(saved)), later)
  recordUsage(reopened, later, 'story', [sample])
  const { all, month } = usageSnapshot(reopened, later)
  assert.deepEqual(all[0].byPurpose.voice, mixed)
  assert.equal(all[0].input - all[0].uncached - all[0].cacheRead - all[0].cacheWrite, 100)
  assert.equal(all[0].total, 152)
  assert.equal(month[0].input, 16)
  assert.equal(month[0].total, 20)
})

// Use local calendar days, including across daylight saving changes.
function dayNumber(now) {
  const d = new Date(now)
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000
}

const purposes = ['voice', 'distill', 'story', 'chatter']
const count = n => Number.isSafeInteger(n) && n >= 0
const empty = () => ({ input: 0, uncached: 0, cacheRead: 0, cacheWrite: 0, output: 0, total: 0, calls: 0, missing: 0 })
const fields = Object.keys(empty())

function add(target, values) {
  for (const key of fields) target[key] += values[key]
}

function counters(usage) {
  // DSH excludes cache reads and writes from input, and includes reasoning in output.
  const { inputTokens, outputTokens, cacheReadTokens = 0, cacheWriteTokens = 0, totalTokens } = usage ?? {}
  if (![inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens].every(count)) {
    return { ...empty(), calls: 1, missing: 1 }
  }
  const input = inputTokens + cacheReadTokens + cacheWriteTokens
  const total = count(totalTokens) && totalTokens > 0 ? totalTokens : input + outputTokens
  return {
    input, uncached: inputTokens, cacheRead: cacheReadTokens, cacheWrite: cacheWriteTokens,
    output: outputTokens, total, calls: 1, missing: 0,
  }
}

function merge(rows, day, { provider, model, purpose }, values) {
  const key = JSON.stringify([day, provider, model, purpose])
  if (!rows.has(key)) rows.set(key, { day, provider, model, purpose, ...empty() })
  add(rows.get(key), values)
}

// Keep daily detail for 30 days, folding older rows into lifetime totals.
function compact(saved, today) {
  const rows = new Map()
  for (const stored of Array.isArray(saved?.rows) ? saved.rows : []) {
    if (!stored || typeof stored.provider !== 'string' || typeof stored.model !== 'string'
        || !purposes.includes(stored.purpose) || !(stored.day === null || Number.isInteger(stored.day))) continue
    // Older rows only stored total input. The gap between input and its
    // known components stays unclassified, even after merging new calls.
    const row = { uncached: 0, cacheRead: 0, cacheWrite: 0, ...stored }
    if (!fields.every(key => count(row[key])) || row.missing > row.calls
        || row.uncached + row.cacheRead + row.cacheWrite > row.input) continue
    merge(rows, row.day < today - 29 ? null : row.day, row, row)
  }
  return rows
}

export function loadUsage(saved, now) {
  return { since: count(saved?.since) ? saved.since : now, rows: [...compact(saved, dayNumber(now)).values()] }
}

export function recordUsage(saved, now, purpose, samples) {
  const day = dayNumber(now)
  const rows = compact(saved, day)
  for (const { provider, model, usage } of samples) {
    merge(rows, day, { provider, model, purpose }, counters(usage))
  }
  saved.rows = [...rows.values()]
}

function byModel(rows) {
  const models = new Map()
  for (const row of rows) {
    const { provider, model, purpose } = row
    const key = JSON.stringify([provider, model])
    if (!models.has(key)) models.set(key, { provider, model, ...empty(), byPurpose: {} })
    const entry = models.get(key)
    add(entry, row)
    add(entry.byPurpose[purpose] ??= empty(), row)
  }
  return [...models.values()].sort((a, b) => b.total - a.total)
}

export function usageSnapshot({ since, rows }, now) {
  const today = dayNumber(now)
  const recent = days => byModel(rows.filter(r => r.day !== null && r.day <= today && r.day > today - days))
  return { since, all: byModel(rows), today: recent(1), week: recent(7), month: recent(30) }
}

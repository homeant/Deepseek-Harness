import { oneLine, truncate } from './text.mjs'

export const SEARCH_MIN_RESULTS = 1
export const SEARCH_MAX_RESULTS = 10
export const SEARCH_DEFAULT_RESULTS = 5
export const SEARCH_CONTENT_CHARS = 4000
export const SNIPPET_CHARS = 500
export const SUMMARY_CHARS = 800
export const FETCH_MIN_CHARS = 500
export const FETCH_DEFAULT_CHARS = 12_000
export const FETCH_MAX_CHARS = 30_000

export function clampSearchMaxResults(value) {
  const number = Math.round(Number(value))
  if (!Number.isFinite(number)) return SEARCH_DEFAULT_RESULTS
  return Math.max(SEARCH_MIN_RESULTS, Math.min(SEARCH_MAX_RESULTS, number))
}

export function clampFetchChars(value) {
  const number = Math.round(Number(value))
  if (!Number.isFinite(number)) return FETCH_DEFAULT_CHARS
  return Math.max(FETCH_MIN_CHARS, Math.min(FETCH_MAX_CHARS, number))
}

function isPrivateIpv4(host) {
  const match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/)
  if (!match) return false
  const parts = match.slice(1).map(Number)
  if (parts.some(part => part > 255)) return true
  const [a, b] = parts
  if (a === 0 || a === 10 || a === 127) return true
  if (a === 169 && b === 254) return true
  if (a === 172 && b >= 16 && b <= 31) return true
  if (a === 192 && b === 168) return true
  if (a === 100 && b >= 64 && b <= 127) return true
  return a >= 224
}

function isPrivateHost(host) {
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) return true
  if (isPrivateIpv4(host)) return true
  if (host.includes(':')) {
    if (host === '::1' || host === '::') return true
    if (/^f[cd]/i.test(host)) return true
    if (/^fe[89ab]/i.test(host)) return true
    if (host.startsWith('::ffff:')) return isPrivateIpv4(host.slice(7))
  }
  return false
}

export function checkFetchUrl(input) {
  const raw = String(input ?? '').trim()
  if (!raw) return { ok: false, reason: '要抓取的网址是空的。' }
  let url
  try {
    url = new URL(raw)
  } catch {
    return { ok: false, reason: '网址格式不对，需要 http:// 或 https:// 开头的完整网址。' }
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return { ok: false, reason: '知鲸只能读取 http/https 网页。' }
  }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '')
  if (!host) return { ok: false, reason: '网址里没有主机名。' }
  if (isPrivateHost(host)) return { ok: false, reason: '知鲸不读取本机或局域网地址。' }
  return { ok: true, url: url.href }
}

export function htmlToText(html) {
  return String(html ?? '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|section|article|li|tr|h[1-6]|pre|blockquote|title)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n\s*\n+/g, '\n\n')
    .trim()
}

function extractHtmlTitle(html) {
  const match = String(html ?? '').match(/<title[^>]*>([\s\S]*?)<\/title>/i)
  return match ? htmlToText(match[1]) : ''
}

export function formatSearchResult(result, maxResults = SEARCH_DEFAULT_RESULTS) {
  const list = Array.isArray(result?.sources) ? result.sources : []
  const sources = []
  const seen = new Set()
  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue
    const url = String(raw.url ?? '').trim()
    if (!url || seen.has(url)) continue
    seen.add(url)
    const source = {
      url,
      title: oneLine(raw.title || '', 160),
      snippet: truncate(oneLine(raw.snippet || '', SNIPPET_CHARS), SNIPPET_CHARS),
    }
    if (raw.summary) source.summary = truncate(oneLine(raw.summary, SUMMARY_CHARS), SUMMARY_CHARS)
    if (raw.publishedAt) source.publishedAt = String(raw.publishedAt).slice(0, 40)
    sources.push(source)
    if (sources.length >= maxResults) break
  }
  return {
    sources,
    content: truncate(String(result?.content ?? '').trim(), SEARCH_CONTENT_CHARS),
    truncated: Boolean(result?.truncated) || sources.length < list.length,
  }
}

export function formatFetchResult(result, requestedUrl, maxChars = FETCH_DEFAULT_CHARS) {
  const kind = result?.body?.kind === 'html' ? 'html' : 'text'
  const raw = String(result?.body?.content ?? '')
  let text = kind === 'html' ? htmlToText(raw) : raw.trim()
  const length = text.length
  const clipped = length > maxChars
  if (clipped) text = truncate(text, maxChars)
  return {
    url: String(result?.url || requestedUrl),
    title: kind === 'html' ? oneLine(extractHtmlTitle(raw), 160) : '',
    statusCode: Number(result?.statusCode) || 0,
    kind,
    text,
    length,
    truncated: Boolean(result?.truncated) || clipped,
    maxChars,
  }
}

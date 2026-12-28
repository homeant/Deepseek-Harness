import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import recognition from '../desktop/recognition.cjs'

const senseId = 'sensevoice-local'
const isLocal = info => info?.id === senseId && info.location === 'host-local'
  && info.name === 'SenseVoiceSmall (INT8)' && info.languages.includes('zh')

const ready = info => ['ready', 'standby', 'waking'].includes(info?.preparation?.phase)
const isCloud = info => info?.location === 'cloud' && typeof info.id === 'string'
  && recognition.isRemote('cloud:' + info.id) && (info.languages.includes('auto') || info.languages.includes('zh'))

export function normalizeHints(values) {
  if (!Array.isArray(values)) return null
  const hints = new Map()
  for (const value of values) {
    if (typeof value !== 'string') return null
    const hint = value.trim().replace(/\s+/gu, ' ')
    if (hint.length > 64 || /[\x00-\x1f\x7f]/u.test(hint)) return null
    const key = hint.toLowerCase()
    if (hint && !hints.has(key)) hints.set(key, hint)
  }
  return hints.size <= 50 ? [...hints.values()] : null
}

export function availableRecognizers(registry) {
  let whisper = false
  try { recognition.whisperPaths(); whisper = true } catch {}
  const providers = registry?.snapshot().providers ?? []
  return {
    apple: recognition.appleSupported(),
    sensevoice: ready(providers.find(isLocal)),
    remote: providers.filter(isCloud).map(info => ({
      key: 'cloud:' + info.id, name: info.name || info.id, ready: ready(info),
      needsLogin: info.preparation?.reason === 'sign-in-required',
    })),
    whisper,
  }
}

export async function verifyApple(cache, signal) {
  try {
    const binary = await recognition.appleHelper(cache, signal)
    await promisify(execFile)(binary, ['--check'], { timeout: 10000, signal })
  } catch {
    throw new Error('Apple 听写需要 macOS 26、Swift 编译工具和已下载的普通话听写模型。')
  }
}

// Recheck identity and location before handing any samples to a provider.
// Both local and cloud routes must fail closed if the registration changes.
export async function transcribeSpeech(registry, engine, audio, signal) {
  const remote = recognition.isRemote(engine)
  if (!registry || (!remote && engine !== 'sensevoice')) throw new Error('Unknown speech route')
  const providerId = remote ? engine.slice(6) : senseId
  const provider = registry.snapshot().providers.find(item => item.id === providerId)
  const matches = remote ? isCloud : isLocal
  if (!matches(provider) || !ready(provider)) throw new Error('Speech provider unavailable')
  const language = provider.languages.includes('zh') ? 'zh' : 'auto'
  const spec = registry.resolve({ providerId, language, audio })
  const info = spec.provider.info
  if (!matches(info) || info.id !== providerId || spec.language !== language) throw new Error('Speech route changed')
  return (await registry.transcribe(spec, signal)).text
}

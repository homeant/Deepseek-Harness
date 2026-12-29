import { createHash } from 'node:crypto'
import http from 'node:http'
import https from 'node:https'
import { addAbortSignal, Readable } from 'node:stream'
import { providerModelId, providerUrl } from './tts-providers.mjs'
import qwen from '../desktop/qwen-tts.cjs'

export const previewLine = '我在，你说。今天想和我聊点什么呀？'
const validId = value => typeof value === 'string' && /^[\w.-]{1,96}$/.test(value)
export const validOutput = id => typeof id === 'string' && (
  id === '' || /^(?:local|provider):[a-f0-9]{24}:[\w.-]{0,96}$/.test(id)
  || /^dsh:(cloud|host-local):[\w.-]{1,96}:[\w.-]{1,96}$/.test(id)
)

export function localUrl(address) {
  const url = new URL(address)
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
      || url.username || url.password || url.search || url.hash) throw new Error('Invalid local service')
  if (url.hostname === 'localhost') url.hostname = '127.0.0.1'
  const path = url.pathname.replace(/\/+$/, '').replace(/\/audio\/speech$/, '')
  if (path && !path.endsWith('/v1')) throw new Error('Expected API root')
  return url.origin + (path || '/v1')
}

const names = { knowwhale: '知鲸 · 淘气小女孩', serena: 'Serena · 温柔女声', vivian: 'Vivian · 明亮女声' }
function speechModel(address, item, remote = false, provider = '') {
  const name = item.id
  if (typeof name !== 'string' || !name.trim() || name.length > 160) return null
  const id = remote ? providerModelId(address, name, provider) : 'local:' + createHash('sha256').update(address + '\n' + name).digest('hex').slice(0, 24)
  const values = Array.isArray(item.voices) ? item.voices.filter(value => remote
    ? typeof value === 'string' && /^[^\s\x00-\x1f\x7f]{1,160}$/u.test(value) : validId(value)) : []
  const voices = [...new Set(values)].map(value => {
    const label = item.voice_labels?.[value] || (Object.hasOwn(names, value) && names[value])
    const suffix = remote ? createHash('sha256').update(value).digest('hex').slice(0, 24) : value
    return { id: id + ':' + suffix, ...(remote && { value }),
      label: typeof label === 'string' ? label.slice(0, 80) : value.replaceAll('_', ' ') }
  })
  return { id, address, name, voices, upload: item.voice_upload === true, ...(remote && { remote, provider }) }
}

async function speechRequest(address, path, body, signal, key) {
  const remote = key !== undefined
  const root = remote ? providerUrl(address) : localUrl(address)
  const response = await fetch(root + path, {
    method: body ? 'POST' : 'GET', redirect: 'error', signal,
    headers: { ...(key && { Authorization: 'Bearer ' + key }), ...(body && { 'content-type': 'application/json' }) },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!response.ok) {
    await response.body?.cancel()
    throw new Error('TTS service unavailable')
  }
  return response
}

export async function discoverOutputs(input, key, provider = '') {
  const remote = key !== undefined
  const address = remote ? providerUrl(input) : localUrl(input)
  const response = await speechRequest(address, '/models', null, AbortSignal.timeout(10000), key)
  const { data } = await response.json()
  return data.slice(0, 2000).map(item => speechModel(address, item, remote, provider))
    .filter(model => model && (remote || model.voices.length || model.upload))
}

export async function prepareProvider(body, store) {
  const { provider = '', apiKey = '', model: name, voiceIds = '' } = body
  if (typeof provider !== 'string' || typeof apiKey !== 'string' || !/^[!-~]{0,4096}$/.test(apiKey)
      || typeof voiceIds !== 'string' || voiceIds.length > 2048 || (provider && apiKey)) throw new Error('Invalid configuration')
  const address = providerUrl(body.address)
  const key = provider ? await store.resolve({ address, provider }) : apiKey
  if (body.action === 'listOutputs') {
    const models = await discoverOutputs(address, key, provider)
    return { models: models.map(item => item.name), uploads: models.map(item => item.upload), voices: models.map(item => item.voices.map(v => v.value)) }
  }
  if (body.action !== 'addOutput' || body.confirmedAddress !== body.address || typeof name !== 'string'
      || !name.trim() || name.length > 160) throw new Error('Confirmation required')
  const voices = voiceIds.split(/[,，、]/u).map(v => v.trim()).filter(Boolean)
  // Providers without /models can be configured by typing both IDs manually.
  const listed = !voices.length || body.checkUpload === true
    ? (await discoverOutputs(address, key, provider)).find(item => item.name === name) : null
  const model = voices.length ? speechModel(address, { id: name, voices }, true, provider) : listed
  if (!model || (!model.voices.length && !model.upload)) throw new Error('No voices')
  if (voices.length && listed?.upload) {
    model.upload = true
    model.manualVoices = model.voices.map(v => v.value)
  }
  model.hasKey = Boolean(apiKey)
  return { model }
}

export async function uploadVoice(profile, { name, transcript, audio }, key) {
  if (!profile?.upload || typeof audio !== 'string' || audio.length > 2000000 ||
      typeof name !== 'string' || !name.trim() || name.length > 40 ||
      typeof transcript !== 'string' || !transcript.trim() || transcript.length > 500) throw new Error('Invalid upload')
  // Only the API the user saved may receive a reference, and only if it still offers upload.
  const lookup = async () => (await discoverOutputs(profile.address, key, profile.provider)).find(item => item.id === profile.id)
  if (!(await lookup())?.upload) throw new Error('Provider changed')
  const result = await speechRequest(profile.address, '/audio/voices',
    { model: profile.name, name, transcript, audio }, AbortSignal.timeout(15000), key)
  const { id } = await result.json()
  const updated = await lookup()
  const selected = updated?.voices.find(voice => profile.remote ? voice.value === id : voice.id === profile.id + ':' + id)
  if (!selected) throw new Error('Voice unavailable')
  if (profile.manualVoices) {
    updated.manualVoices = profile.manualVoices
    const manual = profile.voices.filter(v => profile.manualVoices.includes(v.value))
    updated.voices = [...manual, ...updated.voices.filter(v => !profile.manualVoices.includes(v.value))]
  }
  return { updated: { ...updated, hasKey: profile.hasKey }, selected }
}

export async function openAudio(model, id, text, signal, key) {
  const voice = model.voices.find(item => item.id === id)
  if (!voice || Boolean(model.remote) !== (key !== undefined)) throw new Error('Invalid speech route')
  const root = model.remote ? providerUrl(model.address) : localUrl(model.address)
  const body = JSON.stringify({
    model: model.name, voice: voice.value || id.split(':').at(-1), input: text, response_format: 'pcm',
  })
  // A close-delimited PCM stream can end while ffplay is backpressured.
  // Use IncomingMessage directly to avoid nodejs/undici#5360 in the desktop host.
  const transport = model.remote ? https : http
  return new Promise((resolve, reject) => {
    const request = transport.request(root + '/audio/speech', {
      method: 'POST', signal,
      headers: {
        'content-type': 'application/json', 'content-length': Buffer.byteLength(body),
        'accept-encoding': 'identity', ...(key && { Authorization: 'Bearer ' + key }),
      },
    }, source => {
      const rate = Number(source.headers['x-sample-rate'] ?? 24000)
      const type = source.headers['content-type'] || ''
      const encoding = source.headers['content-encoding'] || 'identity'
      if (source.statusCode < 200 || source.statusCode >= 300) {
        source.destroy()
        return reject(new Error('TTS service unavailable'))
      }
      if (!/^(?:audio\/(?:pcm|raw)|application\/octet-stream)\b/i.test(type) || encoding !== 'identity'
          || !Number.isInteger(rate) || rate < 8000 || rate > 96000) {
        source.destroy()
        return reject(new Error('Unexpected audio format'))
      }
      // Cancelling the request alone can look like a normal EOF for this framing.
      if (signal) addAbortSignal(signal, source)
      resolve({ source, rate })
    })
    request.on('error', reject)
    request.end(body)
  })
}

function supported(info) {
  return validId(info?.id) && ['cloud', 'host-local'].includes(info.location)
    && info.audio?.encoding === 'pcm-s16le' && Number.isInteger(info.audio.sampleRate)
    && info.audio.sampleRate >= 8000 && info.audio.sampleRate <= 96000
}

// DSH resolves only its currently selected provider. Pin its identity and location
// in the saved selection so a later DSH change never silently redirects speech.
export function outputModels(registry, local = [], hasPlayer = qwen.hasPlayer) {
  const models = local.map(item => ({ ...item, ready: hasPlayer }))
  let snapshot
  try { snapshot = registry?.snapshot() } catch { return models }
  const provider = snapshot?.providers.find(item => item.id === snapshot.selected)
  if (!supported(provider)) return models
  const id = 'dsh:' + provider.location + ':' + provider.id
  const voices = provider.voices.filter(validId).map(voice => ({
    id: id + ':' + voice,
    label: provider.name === 'DeepSeek' ? ({ stella: 'Stella · 女声', tide: 'Tide · 男声' }[voice] || voice) : voice,
  }))
  if (voices.length) models.push({
    id, name: provider.name || provider.id, remote: provider.location === 'cloud',
    ready: hasPlayer && provider.availability?.phase === 'ready',
    needsLogin: provider.availability?.reason === 'sign-in-required',
    voices, preferred: voices.find(item => item.id === id + ':' + provider.voice)?.id,
  })
  return models
}

export function selectedOutput(models, id) {
  return models.find(model => model.ready && (model.voices.some(item => item.id === id)
    || (model.upload && !model.voices.length && id === model.id + ':')))
}

export async function playOutput(registry, id, text, signal, model, player = qwen, key, onLevel, aligner, cues) {
  signal.throwIfAborted()
  if (id.startsWith('local:') || id.startsWith('provider:')) {
    const { source, rate } = await openAudio(model, id, text, signal, key)
    try {
      return await player.playPcm(source, signal, rate, onLevel, text, aligner, cues)
    } finally {
      source.destroy()
    }
  }
  const [, location, providerId, voice] = id.split(':')
  const spec = registry.resolve({ text, voice })
  const info = spec.provider.info
  if (!supported(info) || info.id !== providerId || info.location !== location || spec.voice !== voice) {
    throw new Error('Speech provider changed')
  }
  const stream = Readable.from(registry.synthesize(spec, signal), { objectMode: false })
  await player.playPcm(stream, signal, info.audio.sampleRate, onLevel, text, aligner, cues)
}

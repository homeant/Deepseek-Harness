const fs = require('node:fs')
const { createHash, randomUUID } = require('node:crypto')
const os = require('node:os')
const path = require('node:path')
const { spawn } = require('node:child_process')
const { promisify } = require('node:util')
const execFile = promisify(require('node:child_process').execFile)

function whisperPaths(env = process.env) {
  const cli = env.KNOWWHALE_WHISPER_CLI || ['/opt/homebrew/bin/whisper-cli', '/usr/local/bin/whisper-cli'].find(fs.existsSync)
  const model = env.KNOWWHALE_WHISPER_MODEL || [
    'Models/ggml-small.bin', '.cache/whisper/ggml-small.bin',
    'Library/Caches/suisui-production/ggml-small.bin',
  ].map(file => path.join(os.homedir(), file)).find(fs.existsSync)
  if (!cli || !fs.existsSync(cli)) throw new Error('请先安装 whisper-cpp')
  if (!model || !fs.existsSync(model)) throw new Error('请把 ggml-small.bin 放到 ~/Models')
  return { cli, model }
}

// Pass microphone audio to Whisper via stdin. No temporary recording or shell.
function run(file, args, input, signal, timeout) {
  return new Promise((resolve, reject) => {
    const child = spawn(file, args, { signal, timeout, stdio: ['pipe', 'pipe', 'ignore'] })
    let result = ''
    child.stdout.setEncoding('utf8').on('data', data => { result += data })
    child.once('error', reject)
    child.once('close', code => code === 0 ? resolve(result.trim()) : reject(new Error('voice process failed')))
    child.stdin.on('error', reject)
    child.stdin.end(input)
  })
}

function wav(samples) {
  const data = Buffer.alloc(44 + samples.byteLength)
  data.write('RIFF')
  data.writeUInt32LE(data.length - 8, 4)
  data.write('WAVEfmt ', 8)
  data.writeUInt32LE(16, 16)
  data.writeUInt16LE(1, 20)
  data.writeUInt16LE(1, 22)
  data.writeUInt32LE(16000, 24)
  data.writeUInt32LE(32000, 28)
  data.writeUInt16LE(2, 32)
  data.writeUInt16LE(16, 34)
  data.write('data', 36)
  data.writeUInt32LE(samples.byteLength, 40)
  Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength).copy(data, 44)
  return data
}

function normalizeWakeWord(value) {
  if (typeof value !== 'string') return ''
  const word = value.normalize('NFKC').trim().replace(/ +/gu, ' ')
  return word.length <= 24 && /^[\p{L}\p{N}]+(?:[ -][\p{L}\p{N}]+)*$/u.test(word) ? word : ''
}

function transcribe(samples, signal, { cli, model }, waiting = true, wakeWord = 'DeepSeek') {
  const short = samples.length < 6 * 16000 && path.basename(model) === 'ggml-small.bin'
  return run(cli, ['-m', model, '-l', 'zh', '-np', '-nt', '-nf', '-bs', '1', '-bo', '1',
    ...(short ? ['-ac', '384'] : []), ...(waiting ? ['--prompt', '你好，' + wakeWord + '。'] : []),
    '-otxt', '-of', '-', '-f', '-'], wav(samples), signal, 20000)
}

const engines = new Map([
  ['apple', 'Apple 听写'],
  ['sensevoice', 'SenseVoiceSmall (INT8)'],
  ['whisper', 'Whisper'],
])
// A speech registration is never interchangeable with a DSH chat model.
const isRemote = id => typeof id === 'string' && /^cloud:[a-zA-Z0-9._:-]{1,128}$/.test(id)
const validEngine = id => engines.has(id) || isRemote(id)
const engineName = id => isRemote(id) ? '远程 · ' + id.slice(6) : engines.get(id) || '识别服务'

function appleSupported() {
  return process.platform === 'darwin' && Number(os.release().split('.')[0]) >= 25 && fs.existsSync('/usr/bin/xcrun')
}

// Compile once per source revision outside the plugin. Audio never goes to the compiler.
async function appleHelper(cache, signal) {
  if (!appleSupported()) throw new Error('Apple 听写需要 macOS 26')
  const source = path.join(__dirname, 'AppleDictation.swift')
  const hash = createHash('sha256').update(fs.readFileSync(source)).digest('hex').slice(0, 16)
  const dir = path.join(cache, 'speech')
  const binary = path.join(dir, 'dictation-' + process.arch + '-' + hash)
  if (!fs.existsSync(binary)) {
    await fs.promises.mkdir(dir, { recursive: true, mode: 0o700 })
    const temp = binary + '.' + randomUUID()
    try {
      const arch = process.arch === 'arm64' ? 'arm64' : 'x86_64'
      await execFile('/usr/bin/xcrun', ['swiftc', '-parse-as-library', '-target', arch + '-apple-macosx26.0',
        source, '-o', temp], { signal, timeout: 60000 })
      await fs.promises.rename(temp, binary)
    } finally {
      await fs.promises.rm(temp, { force: true })
    }
  }
  return binary
}

// Frame the hints and audio together so neither appears in the process list.
function appleInput(samples, config, waiting) {
  const hints = waiting ? [config.wakeWord || 'DeepSeek', ...(config.wakeAppleHints || [])] : config.followupAppleHints || []
  const unique = new Map()
  for (const hint of hints) {
    if (!unique.has(hint.toLowerCase())) unique.set(hint.toLowerCase(), hint)
  }
  return Buffer.concat([Buffer.from(JSON.stringify([...unique.values()]) + '\n'),
    Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength)])
}

// Mandarin is authoritative for the question. An optional on-device English
// pass may confirm a standalone call, never supply text for chat or tools.
async function checkAppleWake(text, wakeWord, samples, signal, binary, invoke = run) {
  const compact = value => value.toLowerCase().replace(/[\s\p{P}]/gu, '')
  if (compact(wakeWord) !== 'deepseek' || samples.length > 4 * 16000 ||
      compact(text).includes('deepseek')) return text
  const input = appleInput(samples, { wakeWord: 'DeepSeek', wakeAppleHints: ['Deep Seek', 'DeepSeek DeepSeek'] }, true)
  try {
    const english = await invoke(binary, ['--english-wake'], input, signal, 3000)
    if (/^(?:hey|hi)?(?:deepseek)+$/.test(compact(english))) return wakeWord
  } catch {
    signal.throwIfAborted()
  }
  return text
}

async function recognize(samples, signal, config, waiting) {
  const engine = waiting ? config.wakeRecognizer : config.followupRecognizer
  if (engine === 'apple') {
    const input = appleInput(samples, config, waiting)
    const binary = await appleHelper(config.cache, signal)
    const text = await run(binary, waiting ? ['--wake'] : [], input, signal, 20000)
    return waiting ? checkAppleWake(text, config.wakeWord || 'DeepSeek', samples, signal, binary) : text
  }
  if (engine === 'sensevoice' || isRemote(engine)) {
    const url = new URL(config.stateUrl)
    if (url.protocol !== 'http:' || !['127.0.0.1', '[::1]', 'localhost'].includes(url.hostname)) {
      throw new Error('Local DSH required')
    }
    const response = await fetch(url, {
      method: 'POST', redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
      headers: { 'Content-Type': 'audio/wav', 'X-Pet-Stage': waiting ? 'wake' : 'followup', 'X-Pet-Recognizer': engine },
      body: wav(samples),
    })
    if (!response.ok) throw new Error('DSH speech recognition unavailable')
    const { result } = await response.json()
    if (typeof result !== 'string') throw new Error('Invalid transcript')
    return result
  }
  if (engine === 'whisper') return transcribe(samples, signal, whisperPaths(), waiting, config.wakeWord)
  throw new Error('Invalid recognizer')
}

module.exports = { normalizeWakeWord, appleInput, checkAppleWake, recognize, engineName, isRemote, validEngine, appleHelper, appleSupported, whisperPaths, transcribe, wav }

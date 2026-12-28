// Only the installed local service may receive spoken replies. No browser,
// proxy, remote redirects, or temporary audio files are involved.
const { request } = require('node:http')
const { spawn } = require('node:child_process')
const { pipeline } = require('node:stream/promises')
const { once } = require('node:events')
const { existsSync } = require('node:fs')
const { homedir } = require('node:os')
const { join } = require('node:path')

const MODEL = 'Qwen3-TTS-12Hz-1.7B-CustomVoice-4bit'
const BASE = 'Qwen3-TTS-12Hz-1.7B-Base-4bit'
const clone = { id: 'qwen:dafeiyu', label: '大肥鱼 · 淘气小女孩' }
const speakers = [
  clone,
  { id: 'qwen:serena', label: 'Qwen · Serena 温柔女声' },
  { id: 'qwen:vivian', label: 'Qwen · Vivian 明亮女声' },
]
const player = ['/opt/homebrew/bin/ffplay', '/usr/local/bin/ffplay'].find(existsSync)

function installedSpeakers() {
  const service = join(homedir(), '.local/share/knowwhale-tts')
  if (!player || !existsSync(join(service, 'server.py'))) return []
  const ready = ['reference.wav', 'reference.txt'].every(file => existsSync(join(service, 'dafeiyu', file)))
    && ['model.safetensors', 'speech_tokenizer/model.safetensors'].every(file => existsSync(join(homedir(), 'Models', BASE, file)))
  return speakers.filter(option => option !== clone || ready)
}

function openAudio(text, id, signal, send = request) {
  if (!speakers.some(option => option.id === id)) throw new Error('Invalid Qwen voice')
  const body = Buffer.from(JSON.stringify({
    model: id === clone.id ? BASE : MODEL, voice: id.slice(5), input: text, response_format: 'pcm',
  }))
  return new Promise((resolve, reject) => {
    const req = send({
      hostname: '127.0.0.1', port: 8083, path: '/v1/audio/speech', method: 'POST',
      agent: false, signal,
      headers: { 'Content-Type': 'application/json', 'Content-Length': body.length },
    }, res => {
      if (res.statusCode !== 200 || res.headers['content-type'] !== 'audio/pcm'
          || res.headers['x-sample-rate'] !== '24000') {
        res.destroy()
        reject(new Error('Local speech service unavailable'))
        return
      }
      resolve(res)
    })
    req.once('error', reject)
    req.end(body)
  })
}

async function playQwen(text, id, signal) {
  if (!player) throw new Error('ffplay not installed')
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(90000)])
  const source = await openAudio(text, id, deadline)
  const child = spawn(player, [
    '-nodisp', '-autoexit', '-loglevel', 'error', '-probesize', '32', '-analyzeduration', '0',
    '-f', 's16le', '-ar', '24000', '-ch_layout', 'mono', '-i', 'pipe:0',
  ], { stdio: ['pipe', 'ignore', 'ignore'], signal: deadline })
  try {
    const [[code]] = await Promise.all([
      once(child, 'close'), pipeline(source, child.stdin, { signal: deadline }),
    ])
    if (code !== 0 || !source.readableDidRead) throw new Error('No audio played')
  } finally {
    source.destroy()
    if (child.exitCode === null && !child.killed) child.kill()
  }
}

module.exports = { installedSpeakers, openAudio, playQwen }

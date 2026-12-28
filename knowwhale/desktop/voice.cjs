const fs = require('node:fs')
const { randomUUID } = require('node:crypto')
const os = require('node:os')
const path = require('node:path')
const { spawn } = require('node:child_process')
const { setTimeout: delay } = require('node:timers/promises')
const { playQwen } = require('./qwen-tts.cjs')

function whisperPaths(env = process.env) {
  const cli = env.DAFEIYU_WHISPER_CLI || ['/opt/homebrew/bin/whisper-cli', '/usr/local/bin/whisper-cli'].find(fs.existsSync)
  const model = env.DAFEIYU_WHISPER_MODEL || [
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

function transcribe(samples, signal, { cli, model }, waiting = true) {
  const short = samples.length < 6 * 16000 && path.basename(model) === 'ggml-small.bin'
  return run(cli, ['-m', model, '-l', 'zh', '-np', '-nt', '-nf', '-bs', '1', '-bo', '1',
    ...(short ? ['-ac', '384'] : []), ...(waiting ? ['--prompt', '你好，DeepSeek。'] : []),
    '-otxt', '-of', '-', '-f', '-'], wav(samples), signal, 20000)
}

function interpret(text, awake) {
  const line = text.trim().replace(/^[\s\p{P}]+/u, '')
  // Whisper sometimes joins "HeyDeepSeek" or splits "Deep Seek".
  // In an active conversation keep questions such as “你了解 DeepSeek 吗？”
  const match = /(?<![a-z])(?:hey|hi)?deep[\s\p{Pd}]*seek(?:[\s\p{P}]*deep[\s\p{Pd}]*seek)*(?![a-z])[\s\p{P}]*/iu.exec(line)
  const wake = match && (!awake || /^(?:你好|嗨|嘿|喂|hi|hey)?[\s\p{P}]*$/iu.test(line.slice(0, match.index)))
  if (!wake && !awake) return null
  const question = wake ? line.slice(match.index + match[0].length).trim() : line
  const words = question.replace(/[\s\p{P}]/gu, '')
  if (!words) return wake ? { type: 'wake' } : null
  if (/^[关關][闭閉](?:[语語]音[唤喚]醒|麦克风|麥克風)$/.test(words)) return { type: 'off' }
  if (/^(休息吧|再[见見]|拜拜|[结結]束[对對][话話]|不用了|退下吧)$/.test(words)) return { type: 'sleep' }
  return { type: 'ask', question: question.slice(0, 500) }
}

function chat(question, conversation, config, signal) {
  return config.request('voice', config.key, { question, conversation }, signal)
}

function selectedVoice(options, saved) {
  return options.find(v => v.id === saved) || options.find(v => v.id === 'qwen:serena') || options[0]
}

async function speak(line, signal, speaker) {
  await playQwen(line, speaker, signal)
  await delay(350, undefined, { signal })
}

// A fresh instance per explicit opt-in. Only one utterance can own the mic.
class VoiceSession {
  constructor(config, paths, notify, io = { transcribe, chat, speak }) {
    this.config = config
    this.paths = paths
    this.notify = notify
    this.io = io
    this.controller = new AbortController()
    this.conversation = null
    this.phase = 'starting'
  }

  show(phase, line = '') {
    if (this.controller.signal.aborted) return
    this.phase = phase
    this.notify({ phase, line })
  }

  standby(line = '') {
    clearTimeout(this.timer)
    this.conversation = null
    this.show('standby', line)
  }

  approval(pending) {
    if (pending && this.phase === 'thinking') this.show('approval', '请到 DSH 的「大肥鱼语音」会话确认工具请求')
    else if (!pending && this.phase === 'approval') this.show('thinking', '我在处理啦…')
  }

  started() {
    // A follow-up can start just before the 15 s deadline. Let it finish.
    if (this.phase !== 'listening') return
    clearTimeout(this.timer)
    this.timer = setTimeout(() => this.standby(), 21000)
  }

  stop(line = '') {
    if (this.controller.signal.aborted) return
    clearTimeout(this.timer)
    this.controller.abort()
    this.phase = 'off'
    this.conversation = null
    this.notify({ phase: 'off', line })
  }

  async receive(samples) {
    const awake = this.phase === 'listening'
    if (!awake && this.phase !== 'standby') return
    if (!(samples instanceof Int16Array) || !samples.length || samples.length > 16000 * 20) return
    const { signal } = this.controller
    clearTimeout(this.timer)
    this.show('recognizing', awake ? '听到啦…' : '')
    let failure = '语音识别失败，请检查 Whisper'
    try {
      const text = await this.io.transcribe(samples, signal, this.paths, !awake)
      if (signal.aborted) return
      const intent = interpret(text, awake)
      if (!intent || intent.type === 'sleep') return this.standby()
      if (intent.type === 'off') return this.stop()
      let reply = '我在，你说。'
      if (intent.type === 'ask') {
        failure = '对话未完成，请查看 DSH 的大肥鱼语音会话'
        this.show('thinking', intent.question)
        const deadline = AbortSignal.any([signal, AbortSignal.timeout(125000)])
        this.conversation ??= randomUUID()
        reply = await this.io.chat(intent.question, this.conversation, this.config, deadline)
        if (signal.aborted) return
      }
      failure = '播报失败，请检查本机 8083 语音服务和 ffplay'
      this.show('speaking', reply)
      await this.io.speak(reply, signal, this.speaker)
      if (signal.aborted) return
      this.show('listening', '我在听，继续说吧…')
      this.timer = setTimeout(() => this.standby(), 15000)
    } catch {
      // A failed turn ends the conversation, not the user's wake-word opt-in.
      // Never retry a tool request or restart a microphone that was closed.
      if (!signal.aborted) this.standby(failure)
    }
  }
}

module.exports = { VoiceSession, whisperPaths, transcribe, interpret, chat, wav, selectedVoice, speak }

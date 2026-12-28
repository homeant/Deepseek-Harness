const { randomUUID } = require('node:crypto')
const { normalizeWakeWord, recognize, wav, whisperPaths, transcribe, engineName } = require('./recognition.cjs')
const { setTimeout: delay } = require('node:timers/promises')
const { playQwen } = require('./qwen-tts.cjs')

function interpret(text, awake, wakeWord = 'DeepSeek') {
  const line = text.trim().replace(/^[\s\p{P}]+/u, '')
  // Only letters and numbers enter the pattern. Recognizers can split a name
  // across spaces or dashes, and sometimes join an English greeting to it.
  const word = normalizeWakeWord(wakeWord).replace(/[ -]/g, '')
  if (!word) return null
  const name = Array.from(word).join(String.raw`[\s\p{Pd}]*`)
  const start = /^[a-z0-9]/i.test(word) ? '(?<![a-z0-9])(?:hey|hi)?' : ''
  const end = /[a-z0-9]$/i.test(word) ? '(?![a-z0-9])' : ''
  const match = new RegExp(String.raw`${start}${name}(?:[\s\p{P}]*${name})*${end}[\s\p{P}]*`, 'iu').exec(line)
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
  constructor(config, notify, io = { transcribe: recognize, chat, speak }) {
    this.config = config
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
    const wakeWord = this.config.wakeWord
    const engine = awake ? this.config.followupRecognizer : this.config.wakeRecognizer
    let failure = '语音识别失败，请检查' + engineName(engine) + '和知鲸的识别设置'
    try {
      const text = await this.io.transcribe(samples, signal, this.config, !awake)
      if (signal.aborted) return
      const intent = interpret(text, awake, wakeWord)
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

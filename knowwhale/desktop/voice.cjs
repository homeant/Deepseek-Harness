const { randomUUID } = require('node:crypto')
const { normalizeWakeWord, recognize, wav, whisperPaths, transcribe, engineName } = require('./recognition.cjs')
const { setTimeout: delay } = require('node:timers/promises')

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

async function speak(line, signal, speaker, config) {
  if (!/^(?:local|provider|dsh):/.test(speaker)) throw new Error('Invalid speech output')
  await config.request('synthesize', speaker, { text: line }, signal)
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
    if (pending && this.phase === 'thinking') this.show('approval', '请到 DSH 的「知鲸语音」会话确认工具请求')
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

  // Only a local, standalone wake may interrupt a long stretch of sound.
  // Never submit partial questions, react to stop commands or use a cloud route.
  async checkWake(samples) {
    if (this.phase !== 'standby' || this.config.wakeRecognizer !== 'apple' || this.check ||
        !(samples instanceof Int16Array) || !samples.length || samples.length > 3.5 * 16000) return
    const check = this.check = new AbortController()
    const signal = AbortSignal.any([this.controller.signal, check.signal, AbortSignal.timeout(3000)])
    const word = this.config.wakeWord
    try {
      const text = await this.io.transcribe(samples, signal, this.config, true)
      if (signal.aborted || this.phase !== 'standby' || this.config.wakeRecognizer !== 'apple' ||
          this.config.wakeWord !== word || interpret(text, false, word)?.type !== 'wake') return
      await this.respond({ type: 'wake' }, this.controller.signal)
    } catch {
      // The full utterance still owns normal recognition and error reporting.
    } finally {
      if (this.check === check) this.check = null
    }
  }

  async receive(samples) {
    const awake = this.phase === 'listening'
    if (!awake && this.phase !== 'standby') return
    if (!(samples instanceof Int16Array) || !samples.length || samples.length > 16000 * 20) return
    this.check?.abort()
    this.check = null
    const { signal } = this.controller
    clearTimeout(this.timer)
    this.show('recognizing', awake ? '听到啦…' : '')
    const wakeWord = this.config.wakeWord
    const engine = awake ? this.config.followupRecognizer : this.config.wakeRecognizer
    try {
      const text = await this.io.transcribe(samples, signal, this.config, !awake)
      if (signal.aborted) return
      const intent = interpret(text, awake, wakeWord)
      if (!intent || intent.type === 'sleep') return this.standby()
      if (intent.type === 'off') return this.stop()
      return this.respond(intent, signal)
    } catch {
      if (!signal.aborted) this.standby('语音识别失败，请检查' + engineName(engine) + '和知鲸的识别设置')
    }
  }

  async respond(intent, signal) {
    let failure
    try {
      let reply = '我在，你说。'
      if (intent.type === 'ask') {
        failure = '对话未完成，请查看 DSH 的知鲸语音会话'
        this.show('thinking', intent.question)
        const deadline = AbortSignal.any([signal, AbortSignal.timeout(125000)])
        this.conversation ??= randomUUID()
        reply = await this.io.chat(intent.question, this.conversation, this.config, deadline)
        if (signal.aborted) return
      }
      failure = this.speaker?.startsWith('dsh:') ? '播报失败，请检查 DSH 语音朗读和 ffplay'
        : this.speaker?.startsWith('provider:') ? '播报失败，请检查供应商、模型和音色 ID'
        : '播报失败，请检查本机语音服务地址和 ffplay'
      this.show('speaking', reply)
      await this.io.speak(reply, signal, this.speaker, this.config)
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

module.exports = { VoiceSession, whisperPaths, transcribe, interpret, chat, wav, speak }

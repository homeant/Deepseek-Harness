const { randomUUID } = require('node:crypto')
const { normalizeWakeWord, recognize, wav, whisperPaths, transcribe, engineName } = require('./recognition.cjs')
const { REACTIONS } = require('./reactions.js')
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

function approvalAnswer(text) {
  const words = text.trim().replace(/[\s，。！？、,.!?]/gu, '')
  if (/^(?:确认|確認|同意|允许|允許|确认执行|確認執行)$/.test(words)) return 'allow'
  if (/^(?:取消|拒绝|拒絕|不同意|不允许|不允許|不确认|不要|不用了|别执行)$/.test(words)) return 'reject'
  if (/^(?:手动确认|手動確認|转手动|轉手動)$/.test(words)) return 'manual'
}

const manualLine = '请到 DSH 的「知鲸语音」会话确认工具请求'

async function readSpeechResponse(response, onLevel) {
  let pending = ''
  for await (const chunk of response.body.pipeThrough(new TextDecoderStream())) {
    const lines = (pending + chunk).split('\n')
    pending = lines.pop()
    for (const line of lines) {
      const event = JSON.parse(line)
      if (event.ok === true) return event.result
      if (!Number.isFinite(event.level) || event.level < 0 || event.level > 1) throw new Error('Speech failed')
      const { open, form } = event.mouth || {}
      if (Number.isFinite(open) && open >= 0 && open <= 1 && Number.isFinite(form) && Math.abs(form) <= 1) {
        const cue = event.mouth.cue
        const motion = { energy: event.level }
        if (cue && typeof cue.name === 'string' && Object.hasOwn(REACTIONS, cue.name)
            && Number.isSafeInteger(cue.id) && cue.id >= 0) {
          motion.cue = { id: cue.id, name: cue.name }
        }
        onLevel(open, form, motion)
      } else onLevel(event.level)
    }
  }
  throw new Error('Incomplete speech response')
}

async function speak(line, signal, speaker, config, cues) {
  if (!/^(?:local|provider|dsh):/.test(speaker)) throw new Error('Invalid speech output')
  await config.request('synthesize', speaker, cues ? { text: line, cues } : { text: line }, signal)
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

  show(phase, line = '', feedback, afterSpeech) {
    if (this.controller.signal.aborted) return
    this.hearing = false
    this.phase = phase
    this.notify({ phase, line, feedback, afterSpeech })
  }

  ready() {
    if (this.phase !== 'starting') return
    if (this.temporary) this.listen('我在听，请说…')
    else this.standby()
  }

  shortcut() {
    if (this.phase !== 'standby') return
    this.check?.abort()
    this.check = null
    this.listen('我在听，请说…')
  }

  listen(line, afterSpeech) {
    clearTimeout(this.timer)
    this.show('listening', line, undefined, afterSpeech)
    this.timer = setTimeout(() => this.standby(), 15000)
  }

  standby(line = '', feedback) {
    if (this.temporary) return this.stop(line)
    this.clearApproval()
    clearTimeout(this.timer)
    this.conversation = null
    this.show('standby', line, feedback)
  }

  propose(idea) {
    if (this.phase !== 'standby' || !this.speaker || this.hearing || this.check) return Promise.resolve(false)
    return new Promise(resolve => {
      const controller = new AbortController()
      const task = this.confirmation = {
        ...idea, controller, decide: resolve,
        signal: AbortSignal.any([controller.signal, this.controller.signal]),
      }
      void this.askApproval(task)
    })
  }

  cancelProposal() {
    if (this.confirmation?.decide) this.standby()
  }

  approval(pending) {
    // An empty DSH tool poll is unrelated to a local motion question.
    if (this.confirmation?.decide) {
      if (pending) this.cancelProposal()
      return
    }
    if (!pending) {
      if (this.confirmation || this.phase === 'approval') {
        this.clearApproval()
        this.show('thinking', '我在处理啦…')
      }
      return
    }
    if (!this.confirmation && !['thinking', 'approval'].includes(this.phase)) return
    if (pending === true) {
      if (this.phase === 'approval' && !this.confirmation) return
      this.clearApproval()
      this.show('approval', manualLine)
      if (this.speaker && this.conversation) {
        this.manualNotice = new AbortController()
        void this.io.speak(manualLine, this.manualNotice.signal, this.speaker, this.config).catch(() => {})
      }
      return
    }
    if (!pending.id || pending.conversation !== this.conversation || !this.conversation
        || this.confirmation?.id === pending.id) return
    this.clearApproval()
    const controller = new AbortController()
    const task = this.confirmation = {
      id: pending.id, conversation: pending.conversation, controller,
      line: pending.line, signal: AbortSignal.any([controller.signal, this.controller.signal]),
    }
    void this.askApproval(task)
  }

  clearApproval() {
    this.manualNotice?.abort()
    this.manualNotice = null
    const task = this.confirmation
    this.confirmation = null
    if (!task) return
    clearTimeout(task.timer)
    task.controller.abort()
    task.decide?.(false)
  }

  async askApproval(task) {
    const line = task.line + '请说确认或取消。'
    this.show('asking', line)
    try {
      await this.io.speak(line, task.signal, this.speaker, this.config)
      if (task.signal.aborted) return
      this.show('confirming', line)
      task.timer = setTimeout(() => void this.answerApproval(task, 'manual'), 15000)
    } catch {
      await this.answerApproval(task, 'manual')
    }
  }

  async hearApproval(samples, task) {
    this.show('recognizing', '正在听你的答复…')
    try {
      const text = await this.io.transcribe(samples, task.signal, this.config, false)
      if (task.signal.aborted || task.sent) return
      if (interpret(text, true, this.config.wakeWord)?.type === 'off') return this.stop()
      const answer = task.decide && /[?？]/u.test(text) ? undefined
        : task.decide && /^可以[。！!，,\s]*$/u.test(text.trim()) ? 'allow' : approvalAnswer(text)
      if (!answer && !task.retried) {
        task.retried = true
        this.show('confirming', '没听清，请只说「确认」或「取消」。')
        return
      }
      await this.answerApproval(task, answer || 'manual')
    } catch {
      await this.answerApproval(task, 'manual')
    }
  }

  async answerApproval(task, answer) {
    if (task.signal.aborted || task.sent) return
    task.sent = true
    clearTimeout(task.timer)
    if (task.decide) {
      task.decide(answer === 'allow')
      this.standby(answer === 'allow' ? '好，我去画这一次！' : '这次不画啦。', answer === 'allow' ? 'thinking' : 'idle')
      return
    }
    if (answer === 'manual') this.show('approval', manualLine)
    else this.show('thinking', answer === 'allow' ? '正在确认这一次请求…' : '正在取消这一次请求…')
    try {
      await this.config.request('voiceApproval', this.config.key, {
        id: task.id, conversation: task.conversation, answer,
      }, task.signal)
    } catch {
      if (!task.signal.aborted) this.show('approval', manualLine)
    }
  }

  started() {
    if (this.phase === 'standby') this.hearing = true
    // A follow-up can start just before the 15 s deadline. Let it finish.
    if (this.phase !== 'listening') return
    clearTimeout(this.timer)
    this.timer = setTimeout(() => this.standby(), 21000)
  }

  stop(line = '') {
    if (this.controller.signal.aborted) return
    this.clearApproval()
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
    if (!(samples instanceof Int16Array) || !samples.length || samples.length > 16000 * 20) return
    if (this.phase === 'confirming' && this.confirmation) return this.hearApproval(samples, this.confirmation)
    if (!awake && this.phase !== 'standby') return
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
        this.clearApproval()
        if (signal.aborted) return
      }
      failure = this.speaker?.startsWith('dsh:') ? '播报失败，请检查 DSH 语音朗读和 ffplay'
        : this.speaker?.startsWith('provider:') ? '播报失败，请检查供应商、模型和音色 ID'
        : '播报失败，请检查本机语音服务地址和 ffplay'
      const { text, cues, afterSpeech } = typeof reply === 'string' ? { text: reply } : reply
      if (typeof text !== 'string' || !text.trim()) throw new Error('Empty voice reply')
      this.show('speaking', text)
      await this.io.speak(text, signal, this.speaker, this.config, cues)
      if (signal.aborted) return
      this.listen('我在听，继续说吧…', afterSpeech)
    } catch {
      // A failed turn ends the conversation, not the user's wake-word opt-in.
      // Never retry a tool request or restart a microphone that was closed.
      if (!signal.aborted) this.standby(failure)
    }
  }
}

module.exports = { VoiceSession, whisperPaths, transcribe, interpret, approvalAnswer, chat, wav, speak, readSpeechResponse }

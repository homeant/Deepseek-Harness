// Only the main process requests an offer or sends the result of recognition.
// The renderer can report a rest between acts and reduced motion, never consent.
class CreationDirector {
  constructor(request, now = Date.now) {
    this.request = request
    this.now = now
    this.idleSince = null
    this.automatic = true
    this.retryAt = 0
    this.reduced = true
  }

  stage(rest, reduced) {
    this.rest = rest
    this.reduced = reduced
    if (reduced) this.interrupt()
  }

  interrupt() {
    this.idleSince = null
    this.voice?.cancelProposal()
  }

  poll(data, voice, blocked) {
    if (this.voice !== voice) this.interrupt()
    this.voice = voice
    if (!voice?.speaker || blocked || this.reduced || data?.state !== 'idle' ||
        data.desktopActivity === 'quiet' || data.speech === 'silent' ||
        data.voiceApprovalPending || data.voiceApproval || voice.conversation) {
      this.interrupt()
      return
    }
    this.idleSince ??= this.now()
    if (!this.automatic || this.now() < (data.nextMotionAsk || 0) || this.now() < this.retryAt ||
        this.now() - this.idleSince < 300000 || !this.rest) return
    return this.ask(false)
  }

  get ready() {
    return !this.busy && this.idleSince !== null && this.voice?.phase === 'standby' &&
      !this.voice.hearing && !this.voice.check
  }

  async ask(manual) {
    if (!this.ready) return
    this.busy = true
    this.retryAt = this.now() + 1800000
    const session = this.voice
    const key = session.config.key
    const available = () => this.voice === session && this.idleSince !== null &&
      session.phase === 'standby' && !session.hearing && !session.check
    try {
      const idea = await this.request('motionOffer', key, { manual }, AbortSignal.timeout(12000))
      if (!idea) {
        if (manual && available()) session.standby('暂时没有新的动作提议。')
        return
      }
      const allow = available() && (manual || (this.automatic && this.rest)) && await session.propose(idea)
      const answer = allow && available() ? 'allow' : 'reject'
      const result = await this.request('motionAnswer', key, { id: idea.id, answer }, AbortSignal.timeout(340000))
      if (result?.line && available()) session.standby(result.line, result.saved ? 'celebrating' : 'oops')
    } catch {
      if (available()) session.standby('动作创作暂不可用，请检查知鲸和 FFmpeg。')
    } finally {
      this.busy = false
    }
  }
}

module.exports = { CreationDirector }

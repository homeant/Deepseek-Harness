// Mono 16 kHz. Keep a short lead-in so the first syllable survives the gate.
class PetMicrophone extends AudioWorkletProcessor {
  constructor() {
    super()
    this.buffer = new Int16Array(16000 * 20)
    this.paused = true
    this.levels = new Float32Array(12)
    this.levels.fill(0.002)
    this.cursor = 0
    this.port.onmessage = ({ data }) => {
      const mode = data.mode ?? data
      if (data.phase) this.port.postMessage({ phase: data.phase })
      this.appleWake = mode === 'apple-wake'
      this.paused = !this.appleWake && mode !== 'listen'
      this.used = this.voiced = this.silence = this.burst = 0
      this.peak = 0
      this.started = false
      this.buffer.fill(0)
    }
  }

  process(inputs) {
    const block = inputs[0]?.[0]
    if (this.paused || !block?.length) return true
    let energy = 0
    for (const sample of block) energy += sample * sample
    // The quietest 8 ms block in a rolling 96 ms window tracks steady
    // room noise without raising the threshold after every speech peak.
    const rms = Math.sqrt(energy / block.length)
    let threshold = 0.012
    if (this.appleWake) {
      this.levels[this.cursor] = rms
      this.cursor = (this.cursor + 1) % this.levels.length
      let floor = this.levels[0]
      for (let i = 1; i < this.levels.length; i++) floor = Math.min(floor, this.levels[i])
      this.peak = Math.max(rms, this.peak * 0.985)
      threshold = Math.max(0.0025, floor * 1.7, this.started ? this.peak * 0.1 : 0)
    }
    const loud = rms > threshold
    if (loud) {
      this.voiced += block.length
      this.burst += block.length
      // Brief taps during a pause should not restart the entire end timer.
      // Sustained speech always resets it, even in a long question.
      this.silence = this.appleWake && this.started && this.burst < 0.064 * 16000
        ? Math.max(0, this.silence - 2 * block.length) : 0
    } else {
      this.burst = 0
      this.silence += block.length
    }
    for (let i = 0; i < block.length && this.used < this.buffer.length; i++) {
      this.buffer[this.used++] = Math.min(32767, Math.max(-32768, block[i] * 32768))
    }
    if (this.voiced < 16000 * (this.appleWake ? 0.1 : 0.14)) {
      if (this.silence > 16000 * 0.12) this.voiced = 0
      const lead = this.appleWake ? 12800 : 4800
      if (this.used >= lead + 3200) {
        this.buffer.copyWithin(0, this.used - lead, this.used)
        this.used = lead
      }
    } else if (!this.started) {
      this.started = true
      this.nextWakeCheck = this.used + 2 * 16000
      this.port.postMessage('started')
    } else if (this.silence >= 16000 * (this.appleWake ? 0.56 : 0.72) || this.used === this.buffer.length) {
      this.paused = true
      const audio = this.buffer.slice(0, this.used)
      this.buffer.fill(0)
      this.port.postMessage(audio, [audio.buffer])
    } else if (this.appleWake && this.used >= this.nextWakeCheck) {
      // Overlap windows so a name straddling two checks is still audible.
      // Keep collecting the original utterance until a pause or a confirmed wake.
      this.nextWakeCheck = this.used + 2 * 16000
      const wakeCheck = this.buffer.slice(Math.max(0, this.used - 3.5 * 16000), this.used)
      this.port.postMessage({ wakeCheck }, [wakeCheck.buffer])
    }
    return true // No output samples. Never monitor the mic over speakers.
  }
}

registerProcessor('pet-microphone', PetMicrophone)

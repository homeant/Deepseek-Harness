// Mono 16 kHz. Keep a short lead-in so the first syllable survives the gate.
class PetMicrophone extends AudioWorkletProcessor {
  constructor() {
    super()
    this.buffer = new Int16Array(16000 * 20)
    this.paused = true
    this.port.onmessage = ({ data }) => {
      this.paused = data !== 'listen'
      this.used = this.voiced = this.silence = 0
      this.started = false
      this.buffer.fill(0)
    }
  }

  process(inputs) {
    const block = inputs[0]?.[0]
    if (this.paused || !block?.length) return true
    let energy = 0
    for (const sample of block) energy += sample * sample
    const loud = energy / block.length > 0.012 ** 2
    if (loud) {
      this.voiced += block.length
      this.silence = 0
    } else {
      this.silence += block.length
    }
    for (let i = 0; i < block.length && this.used < this.buffer.length; i++) {
      this.buffer[this.used++] = Math.min(32767, Math.max(-32768, block[i] * 32768))
    }
    if (this.voiced < 16000 * 0.14) {
      if (this.silence > 16000 * 0.12) this.voiced = 0
      if (this.used >= 8000) {
        this.buffer.copyWithin(0, this.used - 4800, this.used)
        this.used = 4800
      }
    } else if (!this.started) {
      this.started = true
      this.port.postMessage('started')
    } else if (this.silence >= 16000 * 0.72 || this.used === this.buffer.length) {
      this.paused = true
      const audio = this.buffer.slice(0, this.used)
      this.buffer.fill(0)
      this.port.postMessage(audio, [audio.buffer])
    }
    return true // No output samples. Never monitor the mic over speakers.
  }
}

registerProcessor('pet-microphone', PetMicrophone)

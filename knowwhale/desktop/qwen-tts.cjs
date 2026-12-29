const { spawn } = require('node:child_process')
const { pipeline } = require('node:stream/promises')
const { once } = require('node:events')
const { Transform } = require('node:stream')
const { createInterface } = require('node:readline')
const { speechTrack } = require('./visemes.cjs')
const { existsSync } = require('node:fs')
const player = ['/opt/homebrew/bin/ffplay', '/usr/local/bin/ffplay'].find(existsSync)

// Animation is optional. A broken phonetic lookup, aligner or motion cue
// must not close the incoming PCM stream or trigger a second TTS request.
function optionalTrack(create) {
  let track
  try { track = create() } catch { return }
  return {
    push(chunk) {
      try { track?.push(chunk) } catch { track = null }
    },
    at(time, level) {
      try { return track?.at(time, level) } catch { track = null }
    },
  }
}

// ffplay can buffer several seconds. Index short RMS windows by PCM time,
// then read them at the player's audio clock, never at network arrival time.
function speechMeter(rate, track) {
  const size = Math.round(rate * .025)
  const levels = []
  let low, sum = 0, count = 0
  function sample(value) {
    sum += value * value
    if (++count === size) {
      levels.push(Math.sqrt(sum / size) / 32768)
      sum = count = 0
    }
  }
  const stream = new Transform({
    transform(chunk, _, done) {
      track?.push(chunk)
      let i = 0
      if (low !== undefined && chunk.length) {
        sample(low + chunk.readInt8(i++) * 256)
        low = undefined
      }
      for (; i + 1 < chunk.length; i += 2) sample(chunk.readInt16LE(i))
      if (i < chunk.length) low = chunk[i]
      done(null, chunk)
    },
    flush(done) {
      track?.push(null)
      if (count) levels.push(Math.sqrt(sum / count) / 32768)
      done()
    },
  })
  let peak = .075
  function levelAt(seconds) {
    const index = Math.floor(seconds * rate / size)
    const rms = levels[index] || 0
    peak = Math.max(.04, peak * .98, rms)
    const floor = Math.max(.003, peak * .035)
    return Math.sqrt(Math.max(0, rms - floor) / (peak - floor))
  }
  return { stream, levelAt }
}

async function playPcm(source, deadline, sampleRate = 24000, onLevel, text, aligner, cues) {
  if (!player) throw new Error('ffplay not installed')
  const stop = new AbortController()
  const track = onLevel && text && optionalTrack(() => speechTrack(text, sampleRate, stop.signal, aligner, cues))
  const meter = onLevel && speechMeter(sampleRate, track)
  const child = spawn(player, [
    '-nodisp', '-autoexit', '-loglevel', 'error', '-probesize', '32', '-analyzeduration', '0',
    ...(meter ? ['-stats'] : []),
    '-f', 's16le', '-ar', String(sampleRate), '-ch_layout', 'mono', '-i', 'pipe:0',
  ], { stdio: ['pipe', 'ignore', meter ? 'pipe' : 'ignore'], signal: deadline })
  if (meter) {
    const stats = createInterface({ input: child.stderr })
    stats.on('line', line => {
      const match = /(-?\d+\.\d+)\s+M-A:/.exec(line)
      if (!match || deadline.aborted) return
      const time = Number(match[1])
      const level = meter.levelAt(time)
      onLevel(level, track?.at(time + .035, level))
    })
  }
  try {
    const [[code]] = await Promise.all([
      once(child, 'close'), pipeline([source, ...(meter ? [meter.stream] : []), child.stdin], { signal: deadline }),
    ])
    if (code !== 0 || !source.readableDidRead) throw new Error('No audio played')
  } finally {
    stop.abort()
    source.destroy()
    if (child.exitCode === null && !child.killed) child.kill()
  }
}

module.exports = { playPcm, speechMeter, optionalTrack, hasPlayer: Boolean(player) }

// At most one MLX job in flight. Coalesce streaming prefixes while the model
// warms up. Neither synthesis nor playback waits for this optional worker.
const { spawn } = require('node:child_process')
const { join } = require('node:path')
const { createInterface } = require('node:readline')

function startAligner(python, directory, onClose) {
  const child = spawn(python, ['-I', join(__dirname, '../tts/align.py'), directory], {
    stdio: ['pipe','pipe','ignore'], env: { ...process.env, HF_HUB_OFFLINE: '1', TRANSFORMERS_OFFLINE: '1' },
  })
  let busy, pending, timer, closed = false
  function timeout(ms) {
    clearTimeout(timer)
    timer = setTimeout(() => close(!!busy), ms)
    timer.unref()
  }
  function close(failed = false) {
    if (closed) return
    closed = true
    clearTimeout(timer)
    busy = pending = undefined
    if (!child.killed && child.exitCode === null) child.kill()
    onClose(failed)
  }
  function submit(job) {
    if (closed || job.signal.aborted) return
    if (busy) { pending = job; return }
    busy = job
    timeout(15000)
    child.stdin.write(JSON.stringify({ text: job.text, rate: job.rate, pcm: job.pcm.toString('base64') })+'\n')
  }
  submit.close = close
  child.on('error', () => close(true))
  child.on('close', () => close(true))
  child.stdin.on('error', () => close(true))
  createInterface({ input: child.stdout }).on('line', line => {
    if (line === 'ready') submit.ready = true
    if (!busy || !line.startsWith('[')) return
    try {
      if (!busy.signal.aborted) busy.apply(JSON.parse(line))
    } catch { /* Continue with estimated timing. */ }
    busy = undefined
    timeout(90000)
    const next = pending
    pending = undefined
    if (next) submit(next)
  })
  timeout(90000)
  return submit
}

module.exports = { startAligner }

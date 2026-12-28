const { spawn } = require('node:child_process')
const { pipeline } = require('node:stream/promises')
const { once } = require('node:events')
const { existsSync } = require('node:fs')
const player = ['/opt/homebrew/bin/ffplay', '/usr/local/bin/ffplay'].find(existsSync)

async function playPcm(source, deadline, sampleRate = 24000) {
  if (!player) throw new Error('ffplay not installed')
  const child = spawn(player, [
    '-nodisp', '-autoexit', '-loglevel', 'error', '-probesize', '32', '-analyzeduration', '0',
    '-f', 's16le', '-ar', String(sampleRate), '-ch_layout', 'mono', '-i', 'pipe:0',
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

module.exports = { playPcm, hasPlayer: Boolean(player) }

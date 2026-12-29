// Loaded only in the isolated preload. The page never receives audio or
// permission to turn the microphone on.
const { ipcRenderer } = require('electron')
const { pathToFileURL } = require('node:url')
const path = require('node:path')
let active

function close() {
  if (!active) return
  const { stream, context, node } = active
  active = null
  stream?.getTracks().forEach(track => track.stop())
  node?.disconnect()
  if (context) void context.close()
}

async function open(id) {
  close()
  const session = active = { id }
  function failed() {
    if (active !== session) return
    close()
    ipcRenderer.send('pet-mic', id, 'failed')
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true }, video: false,
    })
    if (active !== session) {
      stream.getTracks().forEach(track => track.stop())
      return
    }
    session.stream = stream
    stream.getAudioTracks()[0].onended = failed
    const context = session.context = new AudioContext({ sampleRate: 16000 })
    await context.audioWorklet.addModule(pathToFileURL(path.join(__dirname, 'voice-worklet.js')).href)
    if (active !== session) return
    const node = session.node = new AudioWorkletNode(context, 'pet-microphone')
    node.onprocessorerror = failed
    node.port.onmessage = event => {
      if (active !== session) return
      if (event.data.phase) session.phase = event.data.phase
      else if (event.data === 'started') ipcRenderer.send('pet-mic', id, 'started', null, session.phase)
      else if (event.data.wakeCheck) ipcRenderer.send('pet-mic', id, 'wake-check', event.data.wakeCheck, session.phase)
      else ipcRenderer.send('pet-mic', id, 'audio', event.data, session.phase)
    }
    context.createMediaStreamSource(stream).connect(node).connect(context.destination)
    await context.resume()
    if (active === session) ipcRenderer.send('pet-mic', id, 'ready')
  } catch {
    failed()
  }
}

ipcRenderer.on('pet-voice', (_event, { id, phase, appleWake }) => {
  if (phase === 'starting') void open(id)
  else if (phase === 'off') close()
  else if (active?.id === id && phase !== 'hearing') {
    const listening = ['listening', 'standby', 'confirming'].includes(phase)
    active.node?.port.postMessage({ phase, mode: appleWake ? 'apple-wake' : listening ? 'listen' : 'pause' })
  }
})
window.addEventListener('pagehide', close)

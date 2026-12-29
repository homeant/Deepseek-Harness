const { contextBridge, ipcRenderer } = require('electron')
require('./microphone.cjs')

contextBridge.exposeInMainWorld('dyxDesktop', {
  reactions: require('./reaction-catalog.json'),
  voiceSupported: process.platform === 'darwin',
  stage(rest, reduced) { ipcRenderer.send('pet-stage', rest, reduced) },
  requestPlan(last) { return ipcRenderer.invoke('pet-story', last) },
  onSpeechLevel(callback) {
    const listener = (_event, level, form, motion) => callback(level, form, motion)
    ipcRenderer.on('pet-speech-level', listener)
    return () => ipcRenderer.removeListener('pet-speech-level', listener)
  },
  onReaction(callback) {
    const listener = (_event, name) => callback(name)
    ipcRenderer.on('pet-reaction', listener)
    return () => ipcRenderer.removeListener('pet-reaction', listener)
  },
  onVoice(callback) {
    const listener = (_event, { phase, line, feedback, afterSpeech }) => callback({ phase, line, feedback, afterSpeech })
    ipcRenderer.on('pet-voice', listener)
    return () => ipcRenderer.removeListener('pet-voice', listener)
  },
  onState(callback) {
    const listener = (_event, payload) => callback(payload)
    ipcRenderer.on('pet-state', listener)
    return () => ipcRenderer.removeListener('pet-state', listener)
  },
  dragStart() { ipcRenderer.send('pet-drag-start') },
  dragMove(dx, dy) { ipcRenderer.send('pet-drag-move', dx, dy) },
  dragEnd() { ipcRenderer.send('pet-drag-end') },
  setHitRegions(regions) { ipcRenderer.send('pet-hit-regions', regions) },
})

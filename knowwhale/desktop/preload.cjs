const { contextBridge, ipcRenderer } = require('electron')
require('./microphone.cjs')

contextBridge.exposeInMainWorld('dyxDesktop', {
  voiceSupported: process.platform === 'darwin',
  requestPlan(last) { return ipcRenderer.invoke('pet-story', last) },
  onVoice(callback) {
    const listener = (_event, { phase, line }) => callback({ phase, line })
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

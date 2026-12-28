const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('dyxDesktop', {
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

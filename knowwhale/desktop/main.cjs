const { app, BrowserWindow, ipcMain, screen, Menu } = require('electron')
const path = require('node:path')
const fs = require('node:fs')
const { sanitizeRegions, anyRegionContains } = require('./geometry.cjs')

const stateUrl = process.env.DAFEIYU_DESKTOP_STATE_URL || ''
const parentPid = Number(process.env.DAFEIYU_DESKTOP_PARENT_PID || 0)
const userDataDir = process.env.DAFEIYU_DESKTOP_USER_DATA || ''
const WINDOW_WIDTH = 230
const WINDOW_HEIGHT = 276

if (userDataDir) {
  try { fs.mkdirSync(userDataDir, { recursive: true }) } catch {}
  app.setPath('userData', userDataDir)
}
app.setName('知鲸')
if (process.platform === 'darwin') {
  app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')
  if (app.dock) app.dock.hide()
}

let win = null
let pollTimer = null
let clickThroughTimer = null
let dragStartBounds = null
let dragActive = false
let offlineCount = 0
let hitRegions = []
let ignoreMouse = false

function debugLog(message) {
  const file = process.env.DAFEIYU_DESKTOP_DEBUG_LOG
  if (!file) return
  try { fs.appendFileSync(file, `${Date.now()} ${message}\n`) } catch {}
}

function setClickThrough(ignore) {
  const next = Boolean(ignore)
  if (ignoreMouse === next) return
  ignoreMouse = next
  if (win && !win.isDestroyed()) win.setIgnoreMouseEvents(next, { forward: true })
  debugLog(`clickthrough=${next}`)
}

function updateClickThrough() {
  if (!win || win.isDestroyed()) return
  if (dragActive || !hitRegions.length) {
    setClickThrough(false)
    return
  }
  if (!win.isVisible()) return
  const bounds = win.getBounds()
  const cursor = screen.getCursorScreenPoint()
  const x = cursor.x - bounds.x
  const y = cursor.y - bounds.y
  setClickThrough(!anyRegionContains(hitRegions, x, y, 2))
}

function boundsFile() {
  return path.join(app.getPath('userData'), 'desktop-pet-window.json')
}

function intersects(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y
}

function normalizeBounds(bounds) {
  const width = WINDOW_WIDTH
  const height = WINDOW_HEIGHT
  const displays = screen.getAllDisplays()
  if (bounds && Number.isFinite(bounds.x) && Number.isFinite(bounds.y)) {
    const candidate = { x: Math.round(bounds.x), y: Math.round(bounds.y), width, height }
    if (displays.some(display => intersects(candidate, display.workArea))) return candidate
  }
  const area = screen.getPrimaryDisplay().workArea
  return {
    x: Math.round(area.x + area.width - width - 28),
    y: Math.round(area.y + area.height - height - 28),
    width,
    height,
  }
}

function loadBounds() {
  try {
    return normalizeBounds(JSON.parse(fs.readFileSync(boundsFile(), 'utf8')))
  } catch {
    return normalizeBounds(null)
  }
}

function saveBounds() {
  if (!win || win.isDestroyed()) return
  try {
    fs.writeFileSync(boundsFile(), JSON.stringify(win.getBounds()), { encoding: 'utf8', mode: 0o600 })
  } catch {}
}

function createWindow() {
  const bounds = loadBounds()
  win = new BrowserWindow({
    ...bounds,
    title: '知鲸桌面浮宠',
    transparent: true,
    frame: false,
    hasShadow: false,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    show: false,
    backgroundColor: '#00000000',
    acceptFirstMouse: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      backgroundThrottling: false,
      spellcheck: false,
    },
  })
  if (process.platform === 'darwin') {
    win.setAlwaysOnTop(true, 'floating')
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
  } else {
    win.setAlwaysOnTop(true, 'screen-saver')
  }
  win.setMenuBarVisibility(false)
  win.loadFile(path.join(__dirname, 'index.html'))
  win.once('ready-to-show', () => {
    if (win && !win.isDestroyed()) win.showInactive()
  })
  win.webContents.once('did-finish-load', () => {
    void pollState()
    pollTimer = setInterval(() => { void pollState() }, 1500)
    pollTimer.unref?.()
    clickThroughTimer = setInterval(updateClickThrough, 30)
    clickThroughTimer.unref?.()
  })
  win.on('blur', () => {
    if (win && !win.isDestroyed()) {
      win.setAlwaysOnTop(true, process.platform === 'darwin' ? 'floating' : 'screen-saver')
    }
  })
  win.on('closed', () => {
    win = null
    if (pollTimer) clearInterval(pollTimer)
    pollTimer = null
    if (clickThroughTimer) clearInterval(clickThroughTimer)
    clickThroughTimer = null
  })
}

async function pollState() {
  if (!stateUrl) return
  try {
    const response = await fetch(stateUrl, {
      cache: 'no-store',
      signal: typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(1800) : undefined,
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const data = await response.json()
    if (!data || data.ok === false) throw new Error('invalid state')
    offlineCount = 0
    if (win && !win.isDestroyed()) {
      win.webContents.send('pet-state', {
        offline: false,
        state: typeof data.state === 'string' ? data.state : 'idle',
        showPet: data.showPet !== false,
        petDisplay: data.petDisplay || '',
      })
    }
  } catch {
    offlineCount += 1
    if (win && !win.isDestroyed()) {
      win.webContents.send('pet-state', { offline: offlineCount >= 2, state: 'idle' })
    }
  }
}

ipcMain.on('pet-drag-start', () => {
  if (!win || win.isDestroyed()) return
  dragActive = true
  setClickThrough(false)
  dragStartBounds = win.getBounds()
})

ipcMain.on('pet-drag-move', (_event, dx, dy) => {
  if (!win || win.isDestroyed() || !dragStartBounds) return
  const deltaX = Number(dx) || 0
  const deltaY = Number(dy) || 0
  win.setPosition(Math.round(dragStartBounds.x + deltaX), Math.round(dragStartBounds.y + deltaY), false)
})

ipcMain.on('pet-drag-end', () => {
  dragStartBounds = null
  dragActive = false
  saveBounds()
  updateClickThrough()
})

ipcMain.on('pet-hit-regions', (event, regions) => {
  if (!win || win.isDestroyed() || event.sender !== win.webContents) return
  hitRegions = sanitizeRegions(regions)
  debugLog(`regions=${hitRegions.length}`)
  updateClickThrough()
})

app.whenReady().then(() => {
  if (process.platform !== 'darwin') Menu.setApplicationMenu(null)
  createWindow()
  if (parentPid > 1) {
    const watchdog = setInterval(() => {
      let alive = true
      try {
        process.kill(parentPid, 0)
      } catch (error) {
        alive = error && error.code === 'EPERM'
      }
      if (!alive) app.quit()
    }, 3000)
    watchdog.unref?.()
  }
})

app.on('window-all-closed', () => {
  app.quit()
})

app.on('before-quit', () => {
  if (pollTimer) clearInterval(pollTimer)
  if (clickThroughTimer) clearInterval(clickThroughTimer)
})

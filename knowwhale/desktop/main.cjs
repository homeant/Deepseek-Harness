const { app, BrowserWindow, ipcMain, screen, Menu, powerMonitor, dialog, globalShortcut } = require('electron')
const { VoiceShortcut, startFn } = require('./voice-shortcut.cjs')
const path = require('node:path')
const fs = require('node:fs')
const { sanitizeRegions, anyRegionContains } = require('./geometry.cjs')
const { engineName, isRemote, whisperPaths } = require('./recognition.cjs')
const { outputSelection, outputMenu } = require('./output-menu.cjs')
const { CreationDirector } = require('./creation.cjs')
const { VoiceSession, readSpeechResponse } = require('./voice.cjs')
const { REACTIONS } = require('./reactions.js')

const stateUrl = process.env.KNOWWHALE_DESKTOP_STATE_URL || ''
const parentPid = Number(process.env.KNOWWHALE_DESKTOP_PARENT_PID || 0)
const userDataDir = process.env.KNOWWHALE_DESKTOP_USER_DATA || ''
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
let storyConfig = null
let storyRevision = 0
let storyRequest = null
let storyLast = 0
let soloNext = false
let voice = null
let voiceConfig = null
let voiceId = 0
let locked = false
let suspended = false
let shortcutKey = 'off'
const shortcut = new VoiceShortcut(globalShortcut, () => {
  if (locked || suspended || preview || !win || win.isDestroyed() || win.webContents.isCrashed()) return
  if (voice) voice.shortcut()
  else startVoice(true)
}, (key, status) => console.log('kw-shortcut', key, status), () => startFn(app.getPath('userData')))
let output = outputSelection()
let preview
let learnedClips = null
const creation = new CreationDirector(requestTurn)
const pauseOffersFile = path.join(app.getPath('userData'), 'pause-motion-offers')
creation.automatic = !fs.existsSync(pauseOffersFile)

function setMotionOffers(enabled) {
  creation.automatic = enabled
  if (!enabled) creation.interrupt()
  try {
    if (enabled) fs.rmSync(pauseOffersFile, { force: true })
    else fs.writeFileSync(pauseOffersFile, '', { mode: 0o600 })
  } catch {
    dialog.showErrorBox('设置未保存', '本次更改仅在当前桌宠运行期间生效。')
  }
}

ipcMain.on('pet-stage', (event, rest, reduced) => {
  if (event.sender === win?.webContents) creation.stage(rest === true, reduced !== false)
})

function configureOutput(data) {
  if (output.id !== data.speechOutput) {
    creation.interrupt()
    preview?.abort()
  }
  output = outputSelection(data.outputModels, data.speechOutput)
  if (voice) voice.speaker = output.speaker?.id
}

async function selectOutput(purpose, expected, option) {
  const payload = { id: option.id }
  if (purpose === 'outputModel' && option.remote) {
    const { response } = await dialog.showMessageBox({
      type: 'question', buttons: ['取消', '切换并使用'], defaultId: 0, cancelId: 0,
      message: '切换到远程语音输出模型「' + option.name + '」？',
      detail: '播报和试听文字将发送到 ' + (option.host || 'DSH 语音朗读服务「' + option.name + '」') + '，可能产生费用。合成请求不含录音。',
    })
    if (response !== 1) return
    payload.confirmedModel = option.id
  }
  try {
    await requestTurn(purpose, expected, payload, AbortSignal.timeout(10000))
  } catch {
    dialog.showErrorBox('播报设置切换失败', '请重新打开菜单，或检查知鲸的语音输出配置。')
  } finally {
    await pollState()
  }
}

async function previewSpeaker() {
  const { speaker } = output
  if (!speaker || preview || (voice && voice.phase !== 'standby')) return
  const session = voice
  preview = new AbortController()
  const signal = session ? AbortSignal.any([session.controller.signal, preview.signal]) : preview.signal
  const line = '我在，你说。今天想和我聊点什么呀？'
  if (session) session.show('speaking', line)
  else win?.webContents.send('pet-voice', { id: voiceId, phase: 'speaking', line })
  try {
    await requestTurn('preview', speaker.id, {}, signal)
  } catch {
    if (!signal.aborted) dialog.showErrorBox('试听失败', '请检查知鲸的语音输出模型和 ffplay。')
  } finally {
    preview = null
    if (session && voice === session) session.standby()
    if (!session && !voice) win?.webContents.send('pet-voice', { id: voiceId, phase: 'off' })
  }
}

// The host resolves the saved role and builds the prompt. Neither provider
// credentials nor a caller-selected URL are exposed to the pet.
async function requestTurn(purpose, expectedModel, payload, signal) {
  const speech = purpose === 'synthesize' || purpose === 'preview'
  const response = await fetch(stateUrl, {
    method: 'POST', redirect: 'error', signal,
    headers: { 'Content-Type': 'application/json', Accept: speech ? 'application/x-ndjson' : 'application/json' },
    body: JSON.stringify({ purpose, expectedModel, ...payload }),
  })
  if (!response.ok) throw new Error('DSH model request failed')
  if (speech && response.headers.get('content-type')?.startsWith('application/x-ndjson')) {
    const send = (level, form, motion) => {
      if (!signal.aborted && win && !win.isDestroyed()) win.webContents.send('pet-speech-level', level, form, motion)
    }
    try {
      return await readSpeechResponse(response, send)
    } finally {
      send(null)
    }
  }
  const data = await response.json()
  if (!data.ok) throw new Error('DSH model unavailable')
  return data.result
}

function syncShortcut() {
  if (process.platform !== 'darwin') return
  shortcut.configure(shortcutKey, locked || suspended ? 'paused'
    : !voiceConfig ? 'model' : !output.speaker ? 'speaker' : '')
}

function configureVoice(data) {
  if (data) configureOutput(data)
  shortcutKey = data?.voiceShortcut ?? 'off'
  const key = data?.voiceModel
  if (!key || key === 'off') {
    voice?.stop()
    voiceConfig = null
    syncShortcut()
    return
  }
  if (voiceConfig?.key !== key) {
    voice?.stop('语音对话模型已更改，请重新开启唤醒')
    voiceConfig = { key, request: requestTurn }
  }
  // Update the next utterance in place without stopping the microphone or cancelling a turn.
  voiceConfig.wakeWord = data.wakeWord || 'DeepSeek'
  voiceConfig.wakeAppleHints = data.wakeAppleHints
  voiceConfig.followupAppleHints = data.followupAppleHints
  voiceConfig.wakeRecognizer = data.wakeRecognizer ?? 'whisper'
  voiceConfig.followupRecognizer = data.followupRecognizer ?? 'whisper'
  syncShortcut()
  voice?.approval(data.voiceApproval || Boolean(data.voiceApprovalPending))
}

function startVoice(temporary = false) {
  const { speaker } = output
  if (voice || !voiceConfig || !speaker || !win || win.isDestroyed()) return
  preview?.abort()
  const id = ++voiceId
  const notify = ({ phase, line, feedback, afterSpeech }) => {
    if (id !== voiceId) return
    if (phase === 'off') voice = null
    if (line && phase !== 'off') storyRequest?.abort()
    const appleWake = phase === 'standby' && voiceConfig?.wakeRecognizer === 'apple'
    if (win && !win.isDestroyed()) win.webContents.send('pet-voice', { id, phase, line, appleWake, feedback, afterSpeech })
  }
  try {
    if (voiceConfig.followupRecognizer === 'whisper' || (!temporary && voiceConfig.wakeRecognizer === 'whisper')) whisperPaths()
    voiceConfig.cache = app.getPath('userData')
    voiceConfig.stateUrl = stateUrl
    voice = new VoiceSession(voiceConfig, notify)
    voice.temporary = temporary
    voice.speaker = speaker?.id
    voice.show('starting', '正在打开麦克风…')
  } catch (error) {
    notify({ phase: 'off', line: error.message })
  }
}

function voiceMenu() {
  const { speaker } = output
  const play = key => () => win?.webContents.send('pet-reaction', key)
  const daily = Object.entries(REACTIONS).map(([key, action]) => ({ label: action.label, click: play(key) }))
  if (learnedClips?.length) {
    const learned = learnedClips.slice().reverse().map(({ id, name }) => ({ label: name, click: play(id) }))
    daily.push({ type: 'separator' })
    if (learned.length <= 6) daily.push(...learned)
    else daily.push({ label: '已学动作', submenu: learned })
  }
  const model = voiceConfig?.key === 'default' ? 'DSH 默认模型' : voiceConfig?.key.replace(/^dsh:/, '')
  const notice = isRemote(voiceConfig?.wakeRecognizer) ? '远程唤醒会上传待机时检测到的每段语音'
    : isRemote(voiceConfig?.followupRecognizer) ? '本机唤醒，追问录音发送到远程识别服务' : '本机识别，文字存入 DSH 语音会话'
  Menu.buildFromTemplate([
    voice
      ? { label: '关闭语音唤醒并释放麦克风', click: () => voice?.stop() }
      : { label: '开启语音唤醒「' + (voiceConfig?.wakeWord || 'DeepSeek') + '」', enabled: !!voiceConfig && !!speaker, click: () => startVoice() },
    { label: notice, enabled: false },
    { type: 'separator' },
    { label: '日常动作', enabled: !preview && (!voice || voice.phase === 'standby'), submenu: daily },
    { label: learnedClips === null ? '动作库未连接，请检查或重启 DSH' : '已学动作 · ' + learnedClips.length + ' 个', enabled: false },
    { label: '空闲时语音提议新动作', type: 'checkbox', checked: creation.automatic,
      click: item => setMotionOffers(item.checked) },
    { label: creation.busy ? '正在创作新动作…' : '现在提议一个新动作…',
      enabled: !!voice && creation.ready, click: () => { void creation.ask(true) } },
    ...(voice ? [{ label: '说“休息吧”结束本轮对话', enabled: false }] : []),
    { type: 'separator' },
    ...outputMenu(output, selectOutput),
    { label: '试听当前音色', enabled: !!speaker && !preview && (!voice || voice.phase === 'standby'), click: previewSpeaker },
    { type: 'separator' },
    ...(voiceConfig ? [
      { label: '唤醒识别 · ' + engineName(voiceConfig.wakeRecognizer), enabled: false },
      { label: '追问识别 · ' + engineName(voiceConfig.followupRecognizer), enabled: false },
    ] : []),
    { label: '对话模型 · ' + (model || '未设置'), enabled: false },
  ]).popup({ window: win })
}

ipcMain.on('pet-mic', (event, id, kind, samples, capturedPhase) => {
  if (!voice || id !== voiceId || event.sender !== win?.webContents) return
  // A queued wake recording must never become a shortcut question.
  if (kind === 'ready') return voice.ready()
  if (kind === 'failed') return voice.stop('麦克风不可用，请检查 Electron 录音权限')
  if (capturedPhase !== voice.phase) return
  if (kind === 'started' && ['standby', 'listening', 'confirming'].includes(voice.phase)) {
    voice.started()
    // Feedback only. Keep the worklet collecting this utterance.
    event.sender.send('pet-voice', { id, phase: 'hearing' })
  }
  if (kind === 'wake-check') void voice.checkWake(samples)
  if (kind === 'audio') void voice.receive(samples)
})

function configureStory(data) {
  const active = data && data.desktopModel && data.desktopModel !== 'off'
  const config = active ? {
    model: data.desktopModel, revision: data.petRevision,
    chatter: data.chatterModel || 'follow',
    speech: data.speech, interval: data.storyInterval, activity: data.desktopActivity,
  } : null
  if (JSON.stringify(config) !== JSON.stringify(storyConfig)) {
    storyRequest?.abort()
    storyConfig = config
    storyRevision++
    soloNext = false
  }
  if (!data || data.state !== 'idle' || data.desktopActivity === 'quiet') storyRequest?.abort()
  return data?.state === 'idle' && data.desktopActivity !== 'quiet' && config
}

// The renderer supplies only an action name. Endpoints, prompts and request
// pacing come from the authenticated host state.
let storyEnabled = false
ipcMain.handle('pet-story', async (event, last) => {
  if (!win || event.sender !== win.webContents || !storyEnabled || storyRequest || (voice && voice.phase !== 'standby')) return []
  const { model, chatter, speech, interval, activity } = storyConfig
  const minutes = [1, 3, 5].includes(interval) ? interval
    : activity === 'relaxed' || speech === 'silent' ? 5 : speech === 'chatty' ? 1 : 3
  if (Date.now() - storyLast < minutes * 60_000) return []
  const solo = soloNext && speech !== 'silent'
  const key = solo && chatter !== 'follow' ? chatter : model
  const controller = new AbortController()
  storyRequest = controller
  storyLast = Date.now()
  soloNext = !solo
  const timer = setTimeout(() => controller.abort(), 55000)
  try {
    const steps = await requestTurn(solo ? 'chatter' : 'story', key, { last }, controller.signal)
    return controller.signal.aborted ? [] : steps
  } catch {
    debugLog('story unavailable, using local animations')
    return []
  } finally {
    clearTimeout(timer)
    storyRequest = null
  }
})

function debugLog(message) {
  const file = process.env.KNOWWHALE_DESKTOP_DEBUG_LOG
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
  if (process.platform === 'darwin') {
    win.webContents.on('context-menu', voiceMenu)
    win.webContents.on('render-process-gone', () => voice?.stop())
    win.webContents.on('did-start-loading', () => voice?.stop())
  }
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
    configureVoice(null)
    storyEnabled = false
    configureStory(null)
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
      storyEnabled = Boolean(configureStory(data))
      configureVoice(data)
      learnedClips = Array.isArray(data.motionClips) ? data.motionClips : null
      void creation.poll(data, voice, dragActive || !!preview || learnedClips === null)
      win.webContents.send('pet-state', {
        offline: false,
        wakeWord: data.wakeWord,
        state: typeof data.state === 'string' ? data.state : 'idle',
        showPet: data.showPet !== false,
        petDisplay: data.petDisplay || '',
        desktopActivity: data.desktopActivity,
        desktopModel: data.desktopModel,
        speech: data.speech,
        storyRevision,
        motionClips: data.motionClips,
      })
    }
  } catch {
    creation.interrupt()
    offlineCount += 1
    if (offlineCount >= 2 && win && !win.isDestroyed()) {
      storyEnabled = false
      learnedClips = null
      configureStory(null)
      // Temporary polling failures are not an instruction to disable wake.
      win.webContents.send('pet-state', { offline: true, state: 'idle' })
    }
  }
}

ipcMain.on('pet-drag-start', () => {
  if (!win || win.isDestroyed()) return
  creation.interrupt()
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
  const stopAudio = () => { preview?.abort(); voice?.stop() }
  locked = powerMonitor.getSystemIdleState(1) === 'locked'
  powerMonitor.on('lock-screen', () => { locked = true; syncShortcut(); stopAudio() })
  powerMonitor.on('unlock-screen', () => { locked = false; syncShortcut() })
  powerMonitor.on('suspend', () => { suspended = true; syncShortcut(); stopAudio() })
  powerMonitor.on('resume', () => { suspended = false; syncShortcut() })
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
  shortcut.close()
  preview?.abort()
  voice?.stop()
  if (pollTimer) clearInterval(pollTimer)
  if (clickThroughTimer) clearInterval(clickThroughTimer)
})

// The host closes its companion with SIGTERM when the display mode changes.
process.once('SIGTERM', () => {
  voice?.stop()
  app.quit()
})

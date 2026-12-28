const CLIPS = {
  idle: '../assets/pet/idle.webm',
  exploring: '../assets/pet/explore.webm',
  sorting: '../assets/pet/sort.webm',
  thinking: '../assets/pet/think.webm',
  celebrating: '../assets/pet/celebrate.webm',
  oops: '../assets/pet/oops.webm',
}
const TEXTS = {
  exploring: '在目录里翻宝贝…',
  sorting: '在整理记忆和技能…',
  thinking: '在想怎么蒸馏…',
  celebrating: '整理好啦，舒服！',
  oops: '呜哇，刚才被卡了一下…',
  offline: '信号有点弱，点我看看。',
}
const IDLE_TEXTS = [
  'CPU、GPU 我也看得懂，需要时我再看。',
  '有新的文件夹给我逛吗？',
  '今天的 Token 也要省着吃。',
  '要不要让我记点东西？',
  '只读，不捣乱。',
]
const STATE_LABELS = {
  idle: '待机',
  exploring: '正在探索目录',
  sorting: '正在整理记忆与技能',
  thinking: '正在思考如何蒸馏',
  celebrating: '完成，很开心',
  oops: '遇到一点问题',
  offline: '暂时离线',
}

const root = document.getElementById('pet')
const bubble = document.getElementById('bubble')
const stage = document.getElementById('fallback').parentElement
const fallback = document.getElementById('fallback')
const clip = document.getElementById('clip')
const desktop = window.dyxDesktop
const reduceMotion = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

let currentState = ''
let idleIndex = 0
let drag = null
let offlineNow = false
let videoPlaying = false
let regionFrame = 0

function publishHitRegions() {
  if (!desktop || typeof desktop.setHitRegions !== 'function') return
  const regions = []
  const bubbleRect = bubble.getBoundingClientRect()
  if (bubbleRect.width > 0 && bubbleRect.height > 0) {
    regions.push({ type: 'rect', x: bubbleRect.left, y: bubbleRect.top, width: bubbleRect.width, height: bubbleRect.height })
  }
  const stageRect = stage.getBoundingClientRect()
  if (stageRect.width > 0 && stageRect.height > 0) {
    regions.push({
      type: 'ellipse',
      cx: stageRect.left + stageRect.width * 0.5,
      cy: stageRect.top + stageRect.height * 0.53,
      rx: stageRect.width * 0.47,
      ry: stageRect.height * 0.47,
    })
  }
  if (regions.length) desktop.setHitRegions(regions)
}

function scheduleHitRegions() {
  if (regionFrame) return
  regionFrame = requestAnimationFrame(() => {
    regionFrame = 0
    publishHitRegions()
  })
}

function updateAria() {
  const stateLabel = STATE_LABELS[offlineNow ? 'offline' : currentState] || STATE_LABELS.idle
  root.setAttribute('aria-label', `知鲸桌面浮宠：${stateLabel}${videoPlaying ? '（动画播放中）' : ''}。可拖动移动位置`)
}

function showFallback() {
  videoPlaying = false
  clip.classList.remove('is-playing')
  fallback.classList.remove('is-hidden')
  updateAria()
}

function setState(nextState, offline) {
  offlineNow = Boolean(offline)
  if (offline) {
    bubble.textContent = TEXTS.offline
    scheduleHitRegions()
    if (currentState !== 'idle') {
      currentState = 'idle'
      clip.dataset.state = ''
      clip.pause()
      clip.removeAttribute('src')
      clip.load()
      showFallback()
    }
    updateAria()
    return
  }
  const state = Object.prototype.hasOwnProperty.call(CLIPS, nextState) ? nextState : 'idle'
  if (state === 'idle' && currentState === 'idle' && bubble.textContent !== TEXTS.offline) return
  if (state === currentState && state !== 'idle') return
  currentState = state
  bubble.textContent = state === 'idle' ? IDLE_TEXTS[idleIndex % IDLE_TEXTS.length] : TEXTS[state]
  scheduleHitRegions()
  updateAria()
  if (reduceMotion) {
    clip.dataset.state = state
    clip.pause()
    clip.removeAttribute('src')
    clip.load()
    showFallback()
    return
  }
  if (state === 'idle' && clip.dataset.state === 'idle' && clip.classList.contains('is-playing')) return
  clip.dataset.state = state
  showFallback()
  clip.src = CLIPS[state]
  clip.load()
  const attempt = clip.play()
  if (attempt && typeof attempt.catch === 'function') attempt.catch(() => {})
}

clip.addEventListener('playing', () => {
  videoPlaying = true
  clip.classList.add('is-playing')
  fallback.classList.add('is-hidden')
  updateAria()
})
clip.addEventListener('error', showFallback)
fallback.addEventListener('error', () => { fallback.style.display = 'none' })

if (desktop && typeof desktop.onState === 'function') {
  desktop.onState((payload) => {
    if (!payload) return
    setState(payload.state || 'idle', Boolean(payload.offline))
  })
}

setInterval(() => {
  idleIndex += 1
  if (currentState === 'idle') {
    bubble.textContent = IDLE_TEXTS[idleIndex % IDLE_TEXTS.length]
    scheduleHitRegions()
  }
}, 11000)

function finishPointer(event) {
  if (!drag) return
  drag = null
  document.body.classList.remove('is-dragging')
  try { root.releasePointerCapture(event.pointerId) } catch {}
  if (desktop && typeof desktop.dragEnd === 'function') desktop.dragEnd()
}

root.addEventListener('pointerdown', (event) => {
  if (event.button !== undefined && event.button !== 0) return
  drag = { x: event.clientX, y: event.clientY, moved: false }
  root.setPointerCapture?.(event.pointerId)
  document.body.classList.add('is-dragging')
  if (desktop && typeof desktop.dragStart === 'function') desktop.dragStart()
})

root.addEventListener('pointermove', (event) => {
  if (!drag) return
  const dx = event.clientX - drag.x
  const dy = event.clientY - drag.y
  if (!drag.moved && Math.hypot(dx, dy) > 4) drag.moved = true
  if (drag.moved && desktop && typeof desktop.dragMove === 'function') desktop.dragMove(dx, dy)
})

root.addEventListener('pointerup', finishPointer)
root.addEventListener('pointercancel', finishPointer)

clip.preload = 'auto'
clip.muted = true
clip.loop = true
clip.playsInline = true
stage.classList.add('ready')
updateAria()
if (typeof ResizeObserver === 'function') {
  const observer = new ResizeObserver(() => scheduleHitRegions())
  observer.observe(bubble)
  observer.observe(stage)
}
window.addEventListener('resize', scheduleHitRegions)
scheduleHitRegions()

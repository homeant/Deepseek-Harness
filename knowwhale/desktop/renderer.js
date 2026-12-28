const CLIPS = {
  idle: 'idle', exploring: 'explore', sorting: 'sort', thinking: 'think',
  celebrating: 'celebrate', oops: 'oops',
}
const TEXTS = {
  exploring: '在目录里翻宝贝…',
  sorting: '在整理记忆和技能…',
  thinking: '在想怎么蒸馏…',
  celebrating: '整理好啦，舒服！',
  oops: '呜哇，刚才被卡了一下…',
  offline: '信号有点弱，等我一下。',
}

const root = document.getElementById('pet')
const bubble = document.getElementById('bubble')
const mic = document.getElementById('mic')
const stage = document.getElementById('stage')
const effects = document.getElementById('effects')
const fallback = document.getElementById('fallback')
const videos = [...stage.querySelectorAll('video')]
const desktop = window.dyxDesktop
const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
let payload = null
let drag = null
let active = null
let generation = 0
let regionFrame = 0
let motionTimer = 0
let hideTimer = 0

function publishHitRegions() {
  if (!desktop) return
  const regions = []
  for (const el of [bubble, mic]) {
    const rect = el.getBoundingClientRect()
    if (rect.width && rect.height) {
      regions.push({ type: 'rect', x: rect.left, y: rect.top, width: rect.width, height: rect.height })
    }
  }
  const body = stage.getBoundingClientRect()
  regions.push({
    type: 'ellipse',
    cx: body.left + body.width * 0.5,
    cy: body.top + body.height * 0.53,
    rx: stage.offsetWidth * 0.47,
    ry: stage.offsetHeight * 0.47,
  })
  desktop.setHitRegions(regions)
}

function scheduleHitRegions() {
  if (regionFrame) return
  regionFrame = requestAnimationFrame(() => {
    regionFrame = 0
    publishHitRegions()
  })
}

// Keep the last decoded frame visible until the next clip is ready.
async function playClip(name, restart) {
  const id = ++generation
  if (!name) {
    for (const video of videos) {
      video.pause()
      video.classList.remove('is-playing')
    }
    active = null
    fallback.hidden = false
    return
  }
  if (active?.dataset.clip === name && !restart) {
    for (const video of videos) if (video !== active) video.pause()
    return
  }
  const next = videos.find(video => video !== active)
  next.pause()
  next.dataset.clip = name
  next.src = '../assets/pet/' + CLIPS[name] + '.webm'
  next.muted = true
  try {
    await next.play()
    if (id !== generation) return
    active?.pause()
    active?.classList.remove('is-playing')
    active = next
    active.classList.add('is-playing')
    fallback.hidden = true
  } catch {
    if (id === generation) void playClip(null)
  }
}

// Only decorative particles move outside the body. They never capture clicks.
function particle(kind, x, y, size, frames, duration, delay = 0, text = '') {
  const el = document.createElement('span')
  el.className = 'particle ' + kind
  el.textContent = text
  Object.assign(el.style, { left: x + 'px', top: y + 'px', width: size + 'px', height: size + 'px', fontSize: size + 'px' })
  effects.append(el)
  el.animate(frames, { duration, delay, fill: 'both', easing: 'ease-in-out' })
}

function spray(kind, count, start, spacing) {
  for (let i = 0; i < count; i++) {
    const side = i % 2 ? 1 : -1
    const x = 108 + side * (24 + Math.random() * 26)
    const distance = side * (26 + Math.random() * 24)
    const size = 10 + Math.random() * 11
    const rise = kind === 'orb' ? 142 : 103
    particle(kind, x, kind === 'orb' ? 217 : 177, size, [
      { opacity: 0, transform: 'scale(.25)' },
      { opacity: 1, transform: 'translate(' + distance + 'px, -40px) scale(1)' },
      { opacity: .95, transform: 'translate(' + (distance * .8) + 'px, -' + (rise * .7) + 'px) scale(.88)' },
      { opacity: 0, transform: 'translate(' + distance + 'px, -' + rise + 'px) scale(.46)' },
    ], kind === 'orb' ? 2600 : 1500, start + i * spacing, kind === 'heart' ? '♥' : kind === 'star' ? '✦' : '')
  }
}

function decorate(action) {
  if (action === 'chase' || action === 'glow') {
    const fish = action === 'chase'
    particle(fish ? 'fish' : 'light', 103, 150, fish ? 23 : 12, [
      { opacity: 0, transform: 'translate(-54px,32px)' },
      { opacity: 1, transform: 'translate(-98px,-31px) rotate(18deg)' },
      { opacity: 1, transform: 'translate(-97px,-67px) rotate(42deg)' },
      { opacity: 1, transform: 'translate(-88px,-64px) scaleX(-1)' },
      { opacity: .9, transform: 'translate(0,47px) scaleX(-1)' },
      { opacity: 1, transform: 'translate(93px,-58px) scaleX(-1)' },
      { opacity: 1, transform: 'translate(94px,-66px) scaleX(-1) rotate(15deg)' },
      { opacity: 0, transform: 'translate(122px,-59px) scaleX(-1)' },
    ], 9000, 350)
  }
  if (action === 'nap') {
    for (let i = 0; i < 3; i++) {
      particle('sleep', 172, 130, 13 + i * 3, [
        { opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'translate(9px,-14px)' },
        { opacity: 0, transform: 'translate(18px,-49px) rotate(18deg)' },
      ], 1600, 1050 + i * 680, 'Z')
    }
  }
  if (action === 'bubbles' || action === 'drift') spray('orb', 12, 150, 560)
  if (action === 'map') spray('star', 5, 5900, 250)
  if (action === 'jump') spray('star', 8, 1800, 190)
  if (action === 'dance') spray('star', 9, 300, 870)
  if (action === 'heart' || action === 'tickle') spray('heart', 5, 0, 145)
  if (action === 'land') spray('orb', 4, 0, 70)
}

function render({ action, state, line, clip, ai, reduced }) {
  clearTimeout(hideTimer)
  clearInterval(motionTimer)
  effects.replaceChildren()
  root.dataset.action = action
  const text = line || TEXTS[state] || ''
  root.setAttribute('aria-label', '知鲸桌面浮宠，' + (ACTS[action]?.label || text || '待机') + '。轻点互动，拖动移动')
  bubble.textContent = text
  bubble.hidden = !text
  bubble.classList.toggle('story', !!ai)
  if (text && action !== 'task' && action !== 'carry' && action !== 'voice') {
    hideTimer = setTimeout(() => { bubble.hidden = true; scheduleHitRegions() }, 4200)
  }
  const canAnimate = !reduced && state !== 'offline'
  void playClip(canAnimate ? clip || 'idle' : null, !!ACTS[action])
  if (canAnimate) {
    decorate(action)
    if (['chase', 'glow', 'drift', 'dance', 'land', 'heart', 'tickle'].includes(action)) {
      motionTimer = setInterval(scheduleHitRegions, 50)
    }
  }
  scheduleHitRegions()
}

const director = createPlayDirector({ render, requestPlan: desktop?.requestPlan })
let voiceFrame = null
let errorTimer
let micTimer
let checkingWake = false
let wakeWord = 'DeepSeek'
let micPhase = 'off'
function showMic(label, off = false) {
  mic.textContent = label
  mic.hidden = false
  mic.classList.toggle('off', off)
  scheduleHitRegions()
}
if (desktop?.voiceSupported) showMic('语音已关 · 右键开启', true)
function refresh() {
  if (voiceFrame) {
    director.update({ state: 'voice', reduced: motion.matches })
    render({ ...voiceFrame, reduced: motion.matches })
  } else if (payload) director.update({ ...payload, reduced: motion.matches })
}
desktop?.onVoice(({ phase, line }) => {
  clearTimeout(errorTimer)
  clearTimeout(micTimer)
  micPhase = phase
  const missed = phase === 'standby' && !line && checkingWake
  checkingWake = phase === 'recognizing' && !line
  if (phase === 'hearing') return showMic('听到声音了…')
  // Keep the thinking animation while DSH waits. The bubble explains what to confirm.
  const displayPhase = phase === 'approval' ? 'thinking' : phase
  const labels = {
    starting: '准备中', standby: '等待「' + wakeWord + '」', recognizing: '语音识别中',
    thinking: '正在思考中', speaking: '说话中', listening: '正在听',
    off: '语音已关 · 右键开启',
  }
  showMic(missed ? '未听清「' + wakeWord + '」' : labels[displayPhase], phase === 'off')
  if (missed) micTimer = setTimeout(() => showMic(labels.standby), 1800)
  const error = (phase === 'off' || phase === 'standby') && line
  const clip = error ? 'oops' : displayPhase === 'thinking' ? 'thinking'
    : phase === 'speaking' ? 'celebrating' : 'idle'
  voiceFrame = line ? { action: 'voice', line, clip } : null
  refresh()
  if (error) errorTimer = setTimeout(() => { voiceFrame = null; refresh() }, 6500)
})
desktop?.onState(data => {
  if (!data) return
  payload = data
  if (data.wakeWord && wakeWord !== data.wakeWord) {
    wakeWord = data.wakeWord
    if (micPhase === 'standby') {
      clearTimeout(micTimer)
      showMic('等待「' + wakeWord + '」')
    }
  }
  if (!voiceFrame) refresh()
})
motion.addEventListener('change', refresh)

function finishPointer(event) {
  if (!drag || drag.id !== event.pointerId) return
  const moved = drag.moved
  drag = null
  document.body.classList.remove('is-dragging')
  try { root.releasePointerCapture(event.pointerId) } catch {}
  desktop?.dragEnd()
  director.release(moved, event.type !== 'pointerup')
}

root.addEventListener('pointerdown', event => {
  if (drag || event.button !== 0) return
  drag = { id: event.pointerId, x: event.screenX, y: event.screenY, moved: false }
  root.setPointerCapture?.(event.pointerId)
  desktop?.dragStart()
})

root.addEventListener('pointermove', event => {
  if (!drag || drag.id !== event.pointerId) return
  // The window moves underneath the cursor. Client coordinates would drift.
  const dx = event.screenX - drag.x
  const dy = event.screenY - drag.y
  if (!drag.moved && Math.hypot(dx, dy) > 4) {
    drag.moved = true
    document.body.classList.add('is-dragging')
    director.carry()
  }
  if (drag.moved) desktop?.dragMove(dx, dy)
})
root.addEventListener('pointerup', finishPointer)
root.addEventListener('pointercancel', finishPointer)
root.addEventListener('lostpointercapture', finishPointer)
new ResizeObserver(scheduleHitRegions).observe(bubble)
window.addEventListener('resize', scheduleHitRegions)
scheduleHitRegions()

// These are performances, never explorer operations. Only the clip and effect
// named here can be played, even when a model writes the dialogue.
const ACTS = {
  chase: { label: '追小鱼', clip: 'exploring', lines: ['等等我，小尾巴！', '左边一条，右边还有一条！'] },
  bubbles: { label: '吹泡泡', clip: 'thinking', lines: ['咕噜咕噜……', '最大的那颗送你！'] },
  nap: { label: '打盹惊醒', clip: 'oops', lines: ['我就眯一小会儿……', '梦里也有小鱼干。'] },
  map: { label: '翻藏宝图', clip: 'sorting', lines: ['宝藏藏在第几个浪花里？', '这张图怎么是倒着的？'] },
  jump: { label: '摘星星', clip: 'celebrating', lines: ['接住一颗小星星！', '再高一点点！'] },
  dance: { label: '左右跳舞', clip: 'idle', lines: ['左一步，右一步～', '尾巴也跟着打拍子！'] },
  drift: { label: '乘浪漂游', clip: 'idle', lines: ['小浪花，出发！', '顺着洋流去兜风。'] },
  glow: { label: '寻找萤光', clip: 'exploring', lines: ['是谁把海底点亮啦？', '这里有一盏小小的灯。'] },
}

function createPlayDirector({ render, requestPlan, random = Math.random, now = Date.now,
  schedule = setTimeout, cancel = clearTimeout }) {
  let state = ''
  let activity = 'lively'
  let model = 'off'
  let reduced = false
  let timer
  let dragging = false
  let current = ''
  let last = ''
  let deck = []
  let story = []
  let version = 0
  let revision
  let speech = 'normal'
  let actsSinceLine = 0
  let nextPlan = 0
  let lastTap = 0
  let taps = 0

  function present(action, options = {}) {
    cancel(timer)
    current = action
    render({ action, state, reduced, ...options })
  }

  function prepareStory() {
    if (!requestPlan || model === 'off' || now() < nextPlan || story.length) return
    const stamp = version
    // Main enforces the configured interval. Avoid IPC at every short rest.
    nextPlan = now() + 60_000
    requestPlan(last).then(plan => {
      if (version === stamp && plan?.length && plan[0].action !== last) story = plan
    }).catch(() => {}) // Model unavailable: continue the shuffled deck.
  }

  function rest(first = false) {
    present('rest')
    if (reduced || activity === 'quiet') return
    prepareStory()
    const delay = activity === 'relaxed' ? 22000 + random() * 16000
      : first ? 3500 : 4000 + random() * 5000
    timer = schedule(perform, delay)
  }

  function draw() {
    if (!deck.length) deck = Object.keys(ACTS)
    if (deck.length === 1 && deck[0] === last) deck = Object.keys(ACTS)
    const choices = deck.filter(name => name !== last)
    const name = choices[Math.floor(random() * choices.length)]
    deck.splice(deck.indexOf(name), 1)
    return name
  }

  function perform() {
    const step = story.shift()
    const name = step?.action || draw()
    const act = ACTS[name]
    last = name
    const speak = speech !== 'silent' && (step || speech === 'chatty' || ++actsSinceLine >= 3)
    const line = speak ? step?.line || act.lines[Math.floor(random() * act.lines.length)] : ''
    if (speak) actsSinceLine = 0
    present(name, { clip: act.clip, line, ai: !!step })
    // Existing transparent clips all return to their neutral pose at ten seconds.
    timer = schedule(() => {
      if (story.length) {
        present('rest')
        timer = schedule(perform, 1300)
      } else rest()
    }, 10000)
  }

  function update(next) {
    const nextState = next.offline ? 'offline' : next.state || 'idle'
    const nextActivity = next.desktopActivity || 'lively'
    const nextModel = next.desktopModel || 'off'
    const nextSpeech = next.speech || 'normal'
    if (revision === next.storyRevision && nextSpeech === speech && nextState === state && nextActivity === activity && nextModel === model && !!next.reduced === reduced) return
    if (model !== nextModel || revision !== next.storyRevision) nextPlan = 0
    revision = next.storyRevision
    speech = nextSpeech
    version++
    story = []
    state = nextState
    activity = nextActivity
    model = nextModel
    reduced = !!next.reduced
    if (state === 'voice') cancel(timer) // Voice frames own the bubble and clip.
    else if (state !== 'idle') present('task', { clip: state })
    else if (dragging) present('carry')
    else rest(true)
  }

  function carry() {
    dragging = true
    if (state === 'idle') present('carry', { line: '去哪里呀？' })
  }

  function release(moved, cancelled) {
    dragging = false
    if (state !== 'idle') return
    if (cancelled) {
      if (current === 'carry') rest()
      return
    }
    if (moved) {
      present('land', { line: '稳稳落地！' })
      timer = schedule(() => rest(), 1800)
      return
    }
    taps = now() - lastTap < 2000 ? taps + 1 : 1
    lastTap = now()
    const tickled = taps > 1 || current === 'nap'
    present(tickled ? 'tickle' : 'heart', {
      line: tickled ? '好痒，哈哈！' : '嘿，我在呢！',
      clip: tickled ? 'celebrating' : 'idle',
    })
    timer = schedule(() => rest(), tickled ? 6500 : 2600)
  }

  return { update, carry, release }
}

if (typeof module !== 'undefined') module.exports = { ACTS, createPlayDirector }

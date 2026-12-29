// These are performances, never explorer operations. Only the action selects a clip.
const ACTS = {
  chase: { label: '追小鱼', clip: 'exploring', lines: ['等等我，小尾巴！', '左边一条，右边还有一条！'] },
  bubbles: { label: '吹泡泡', clip: 'thinking', lines: ['咕噜咕噜……', '最大的那颗送你！'] },
  nap: { label: '打盹惊醒', clip: 'oops', lines: ['我就眯一小会儿……', '梦里也有小鱼干。'] },
  map: { label: '翻藏宝图', clip: 'sorting', lines: ['宝藏藏在第几个浪花里？', '这张图怎么是倒着的？'] },
  jump: { label: '摘星星', clip: 'celebrating', lines: ['接住一颗小星星！', '再高一点点！'] },
  dance: { label: '左右跳舞', clip: 'idle', lines: ['左一步，右一步～', '尾巴也跟着打拍子！'] },
  drift: { label: '乘浪漂游', clip: 'idle', lines: ['小浪花，出发！', '顺着洋流去兜风。'] },
  glow: { label: '寻找萤光', clip: 'exploring', lines: ['是谁把海底点亮啦？', '这里有一盏小小的灯。'] },
  surf: { label: '海上冲浪', clip: 'idle', props: true, lines: ['下一朵浪花，我来啦！', '看我飞过浪尖！'] },
  climb: { label: '爬山插旗', clip: 'exploring', props: true, lines: ['山顶能看见海吗？', '再往上跳三步！'] },
  code: { label: '敲代码', clip: 'idle', props: true, lines: ['写个小程序送你！', '让小鱼游进屏幕里～'] },
}

const ACT_SECONDS = 10
// The studio encodes four repetitions of one gesture into each clip.
const LEARNED_PHRASE_MS = ACT_SECONDS * 1000 / 4
const EFFECTS = ['none', 'orb', 'star', 'heart', 'halo']

// Each cue is [second, x, y, tilt, effect]. Leave time for the last particles
// to fade and the whale to swim back to its starting pose.
function validMotion(cues) {
  if (!Array.isArray(cues) || cues.length < 2 || cues.length > 8) return false
  let previous = 0
  for (const cue of cues) {
    if (!Array.isArray(cue) || cue.length !== 5) return false
    const [at, x, y, tilt, effect] = cue
    if (![at, x, y, tilt].every(Number.isInteger) || at <= previous || at > ACT_SECONDS - 2
        || Math.abs(x) > 20 || y < -16 || y > 3 || Math.abs(tilt) > 6 || !EFFECTS.includes(effect)) return false
    previous = at
  }
  return true
}

function composeMotion(action, random = Math.random) {
  const pick = items => items[Math.floor(random() * items.length)]
  const side = pick([-1, 1])
  const reach = side * (12 + Math.floor(random() * 9))
  const lift = -10 - Math.floor(random() * 7)
  const lean = side * (3 + Math.floor(random() * 4))
  const accent = pick(['star', 'halo', 'heart'])
  // A sleepy nod, a double take over the map, or a leap with a wind-up.
  switch (action) {
    case 'surf':
      return [[2, reach, 1, lean, 'orb'], [5, -reach, lift, -lean, 'star'], [8, reach, 0, lean, 'none']]
    case 'climb':
      return [[2, -reach, lift, lean, 'none'], [4, 0, lift, -lean, 'none'], [7, reach, 0, 0, accent]]
    case 'code':
      return [[2, reach, 0, lean, 'none'], [5, -reach, 2, -lean, 'none'], [8, 0, lift, 0, accent]]
    case 'nap':
      return [[2, 0, 2, lean, 'none'], [4, 0, 3, lean, 'none'],
        [5, 0, lift, -lean, pick(['orb', 'star'])], [7, 0, -2, 0, 'none']]
    case 'map':
      return [[2, Math.round(reach / 2), 1, lean, 'none'], [pick([4, 5]), -side * 6, 2, -lean, 'none'],
        [7, 0, Math.round(lift / 2), 0, accent]]
    case 'jump': {
      const peak = pick([2, 3, 4])
      return [[peak - 1, 0, 3, -lean, 'none'], [peak, reach, lift, lean, 'star'],
        [peak + 2, 0, 2, 0, 'none'], [8, -side * 8, lift + 4, -lean, accent]]
    }
    case 'drift': {
      // Ride a pair of waves. Cross the middle at the crest.
      const crest = pick([4, 5])
      return [[1, side * 7, lift + 6, lean, 'none'], [crest - 2, reach, 2, 0, 'orb'],
        [crest, 0, lift, -lean, pick(['halo', 'orb'])], [crest + 2, -reach, 1, 0, 'none'],
        [8, -side * 8, lift + 5, lean, 'orb']]
    }
  }

  // Bounce on every beat when dancing. Pause to blow bubbles, or
  // follow the fish or glow from side to side.
  const beats = action === 'dance' ? pick([4, 8]) : pick([3, 4, 5])
  const cues = []
  for (let i = 0; i < beats; i++) {
    const at = Math.round((i + 1) * 8 / beats)
    const direction = i % 2 ? -1 : 1
    const swing = action === 'bubbles' ? .35 : .65 + random() * .35
    const x = Math.round(reach * direction * swing)
    const y = i % 2 ? pick([0, 2, -3]) : Math.round(lift * (.6 + random() * .4))
    let effect = i % 2 ? 'none' : accent
    if (action === 'bubbles') effect = 'orb'
    if (action === 'chase' || action === 'glow') effect = i === beats - 1 ? accent : 'none'
    cues.push([at, x, y, direction * lean, effect])
  }
  return cues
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
  let library = []
  let lastLearned
  let debut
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
    if (!deck.length || (deck.length === 1 && deck[0] === last)) {
      deck = Object.keys(ACTS)
      if (library.length) deck.push('learned')
    }
    const choices = deck.filter(name => name !== last)
    const name = choices[Math.floor(random() * choices.length)]
    deck.splice(deck.indexOf(name), 1)
    return name
  }

  function perform() {
    const step = story.shift()
    const name = step?.action || (debut && last !== 'learned' ? 'learned' : draw())
    let learned
    if (name === 'learned') {
      const choices = library.filter(item => library.length === 1 || item.id !== lastLearned)
      learned = debut || choices[Math.floor(random() * choices.length)]
      lastLearned = learned.id
      debut = null
      deck = deck.filter(item => item !== 'learned')
    }
    const act = learned ? { clip: learned.id, lines: [learned.name + '！'] } : ACTS[name]
    last = name
    const speak = speech !== 'silent' && (step || speech === 'chatty' || ++actsSinceLine >= 3)
    const line = speak ? step?.line || act.lines[Math.floor(random() * act.lines.length)] : ''
    if (speak) actsSinceLine = 0
    const motion = validMotion(step?.motion) ? step.motion : composeMotion(name, random)
    present(name, { clip: act.clip, line, ai: !!step, motion, learned })
    // Existing transparent clips all return to their neutral pose at ten seconds.
    timer = schedule(() => {
      if (story.length) {
        present('rest')
        timer = schedule(perform, 1300)
      } else rest()
    }, ACT_SECONDS * 1000)
  }

  function update(next) {
    if (Array.isArray(next.motionClips)) {
      const newest = next.motionClips.at(-1)
      if (state && newest && !library.some(item => item.id === newest.id)) debut = newest
      library = next.motionClips
      if (debut && !library.some(item => item.id === debut.id)) debut = null
      if (!library.length) deck = deck.filter(name => name !== 'learned')
    }
    const nextState = next.offline ? 'offline' : next.state || 'idle'
    const nextActivity = next.desktopActivity || 'lively'
    const nextModel = next.desktopModel || 'off'
    const nextSpeech = next.speech || 'normal'
    const removed = current === 'learned' && !library.some(item => item.id === lastLearned)
    if (!removed && revision === next.storyRevision && nextSpeech === speech && nextState === state && nextActivity === activity && nextModel === model && !!next.reduced === reduced) return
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

  function react(name) {
    const actions = typeof module === 'undefined' ? REACTIONS : require('./reactions.js').REACTIONS
    if (state !== 'idle' || dragging || reduced) return
    const learned = library.find(item => item.id === name)
    if (learned) {
      lastLearned = learned.id
      if (debut?.id === name) debut = null
      present('learned', { clip: name, learned })
      timer = schedule(() => rest(), LEARNED_PHRASE_MS)
      return
    }
    if (!Object.hasOwn(actions, name)) return
    const { seconds, fallback } = actions[name]
    present('reaction', { clip: fallback, reaction: name })
    timer = schedule(() => rest(), seconds*1000)
  }

  return { update, carry, release, react }
}

if (typeof module !== 'undefined') module.exports = { ACTS, ACT_SECONDS, LEARNED_PHRASE_MS, EFFECTS, validMotion, composeMotion, createPlayDirector }

import test from 'node:test'
import assert from 'node:assert/strict'
import play from '../desktop/play.js'
import scenes from '../desktop/props.js'
import { parsePlan, planStory } from '../desktop/planner.mjs'

const { ACTS, composeMotion, createPlayDirector, validMotion } = play
const steps = [
  { action: 'map', line: '藏宝图上有个蓝点！' },
  { action: 'chase', line: '蓝点游走啦。' },
  { action: 'jump', line: '原来是条小鱼！' },
]

function fixture(requestPlan) {
  let time = 0
  const frames = []
  const timers = new Map()
  const director = createPlayDirector({
    render: frame => frames.push(frame), requestPlan,
    now: () => time, random: () => 0,
    schedule: (fn, ms) => { timers.set(fn, ms); return fn },
    cancel: fn => timers.delete(fn),
  })
  return {
    director, frames, timers,
    next() {
      assert.equal(timers.size, 1)
      const [[fn, ms]] = timers
      timers.delete(fn)
      time += ms
      fn()
      return frames.at(-1)
    },
  }
}

test('idle polling keeps the current act and plays every act before repeating', () => {
  const { director, frames, next } = fixture()
  director.update({ state: 'idle' })
  const actions = new Set()
  for (let i = 0; i < Object.keys(ACTS).length; i++) {
    const frame = next()
    actions.add(frame.action)
    assert.ok(validMotion(frame.motion))
    director.update({ state: 'idle' })
    assert.equal(frames.at(-1), frame)
    assert.equal(next().action, 'rest')
  }
  assert.deepEqual(actions, new Set(Object.keys(ACTS)))
})

test('prop acts accept story cues and return to the original position after each scene', () => {
  const names = ['surf', 'climb', 'code']
  const steps = names.map(action => ({ action, line: ACTS[action].label }))
  assert.deepEqual(parsePlan(JSON.stringify({ steps })), steps)
  for (const name of names) {
    assert.ok(ACTS[name].props)
    const cues = composeMotion(name, () => .99)
    const sample = t => scenes.pose(name, t, cues, play.ACT_SECONDS)
    assert.deepEqual(sample(0), { x: 115, y: 268, angle: 0, scale: 1, fade: 0 })
    assert.deepEqual(sample(play.ACT_SECONDS), sample(0))
    for (let i = 0; i <= play.ACT_SECONDS * 30; i++) {
      const { x, y, scale, angle } = sample(i / 30)
      assert.ok(x >= 50 && x <= 170 && y >= 160 && y <= 268)
      assert.ok(scale > .6 && scale <= 1 && Math.abs(angle) < 30)
    }
  }
})

test('idle shuffling includes props and learned clips without input or a story model', () => {
  const { director, next, timers } = fixture(() => assert.fail('no model expected'))
  const learned = { id: 'wave', name: '挥手' }
  const idle = { state: 'idle', motionClips: [learned], speech: 'silent' }
  director.update(idle)
  const actions = new Set()
  for (let i = 0; i < Object.keys(ACTS).length + 1; i++) {
    const frame = next()
    actions.add(frame.action)
    assert.equal(frame.line, '')
    if (frame.action === 'learned') assert.equal(frame.learned, learned)
    assert.equal(next().action, 'rest')
  }
  for (const name of ['surf', 'climb', 'code', 'learned']) assert.ok(actions.has(name))
  director.update({ ...idle, desktopActivity: 'quiet' })
  assert.equal(timers.size, 0)
  director.update({ ...idle, desktopActivity: 'relaxed' })
  assert.equal(next().state, 'idle')
  director.update({ state: 'voice' })
  assert.equal(timers.size, 0)
})

test('every act can vary its choreography within the window and the clip duration', () => {
  for (const action of Object.keys(ACTS)) {
    const variants = [0, .25, .5, .75, .99999].map(value => composeMotion(action, () => value))
    assert.ok(variants.every(validMotion), action)
    const poses = cues => cues.map(cue => cue.slice(1, 4))
    assert.notDeepEqual(poses(variants[0]), poses(variants.at(-1)), action)
  }
})

const motion = [[1, -20, 3, -6, 'orb'], [8, 20, -16, 6, 'halo']]

test('story and solo models can set timed poses and effects even when the story plays silently', async () => {
  const generate = async system => {
    assert.match(system, /motion/)
    const list = system.includes('必须有1项') ? steps.slice(0, 1) : steps
    return JSON.stringify({ steps: list.map(step => ({ ...step, motion })) })
  }
  assert.deepEqual(await planStory(generate, '', { solo: true }), [{ ...steps[0], motion }])
  const plan = await planStory(generate, '')
  const { director, next, timers } = fixture(async () => plan)
  director.update({ state: 'idle', desktopModel: 'q5', speech: 'silent' })
  await Promise.resolve()
  const frame = next()
  assert.deepEqual(frame.motion, motion)
  assert.equal(frame.line, '')
  assert.equal(frame.clip, ACTS.map.clip)
  assert.deepEqual([...timers.values()], [10000])
  director.update({ state: 'sorting' })
  assert.equal(timers.size, 0)
})

test('invalid cues are discarded as a unit without losing dialogue or another step’s animation', async () => {
  for (const bad of [
    null, {}, [], [motion[0]], Array(9).fill(motion[0]), [...motion].reverse(), [motion[0], motion[0]],
    ...[[9, 0, 0, 0, 'none'], [2, 21, 0, 0, 'orb'], [2, 0, -17, 0, 'star'], [2, 0, 4, 0, 'star'],
      [2, 0, 0, -7, 'heart'], [2, 0, 0, 0, 'constructor'], [2, '0', 0, 0, 'halo'], [2, 1.5, 0, 0, 'orb'],
      [2, 0, 0, 0, 'star', 'style'], [2, 0, 0, 0, {}]].map(cue => [motion[0], cue]),
  ]) {
    const plan = parsePlan(JSON.stringify({ steps: [
      { ...steps[0], motion: bad, clip: 'untrusted' }, { ...steps[1], motion }, steps[2],
    ] }))
    assert.deepEqual(plan, [steps[0], { ...steps[1], motion }, steps[2]])
  }
  const { director, next } = fixture(async () => [{ ...steps[0], motion: [[0]] }])
  director.update({ state: 'idle', desktopModel: 'q5' })
  await Promise.resolve()
  const frame = next()
  assert.equal(frame.line, steps[0].line)
  assert.deepEqual(frame.motion, composeMotion('map', () => 0))
})

test('taps, drags and cancellations respect work, offline and reduced motion', () => {
  const { director, frames, timers } = fixture(() => assert.fail('no model expected'))
  director.update({ state: 'idle', desktopActivity: 'quiet', desktopModel: 'q5' })
  assert.equal(timers.size, 0)
  director.release(false, false)
  assert.equal(frames.at(-1).action, 'heart')
  director.release(false, false)
  assert.equal(frames.at(-1).action, 'tickle')
  director.carry()
  director.release(true, true)
  assert.equal(frames.at(-1).action, 'rest')
  director.carry()
  director.release(true, false)
  assert.equal(frames.at(-1).action, 'land')
  director.update({ state: 'thinking', desktopModel: 'q5' })
  director.release(false, false)
  assert.equal(frames.at(-1).clip, 'thinking')
  director.update({ state: 'idle', offline: true })
  assert.equal(frames.at(-1).state, 'offline')
  director.update({ state: 'idle', reduced: true, desktopModel: 'q5' })
  assert.equal(frames.at(-1).reduced, true)
  assert.equal(timers.size, 0)
})

test('stories play in sequence and do not request another plan at every rest', async () => {
  let requests = 0
  const { director, next } = fixture(async () => { requests++; return [...steps] })
  director.update({ state: 'idle', desktopModel: 'q5' })
  await Promise.resolve()
  for (const entry of steps) {
    const frame = next()
    assert.equal(frame.ai, true)
    assert.equal(frame.action, entry.action)
    assert.equal(frame.line, entry.line)
    assert.equal(next().action, 'rest')
  }
  assert.equal(requests, 1)
})

test('real events discard pending model replies and failed requests fall back to random acts', async () => {
  let resolve
  const { director, next, timers } = fixture(() => new Promise(done => { resolve = done }))
  director.update({ state: 'idle', desktopModel: 'q5' })
  director.update({ state: 'exploring', desktopModel: 'q5' })
  resolve([...steps])
  await Promise.resolve()
  assert.equal(timers.size, 0)
  director.update({ state: 'idle', desktopModel: 'q5' })
  assert.equal(next().ai, false)
  const other = fixture(async () => { throw Error('offline') })
  other.director.update({ state: 'idle', desktopModel: 'q4' })
  await Promise.resolve()
  assert.equal(other.next().ai, false)
})

test('story plans only use three distinct permitted actions', async () => {
  const generate = async (system, prompt, limit) => {
    assert.equal(limit, 256)
    assert.doesNotMatch(prompt, /private-text/)
    return JSON.stringify({ steps })
  }
  assert.deepEqual(await planStory(generate, 'private-text'), steps)
  for (const invalid of [{ action: 'explore' }, { action: 'constructor' }, { action: 'jump' },
    { line: '<img>' }, { line: 'a'.repeat(23) }, { line: 'a\nb' }]) {
    assert.deepEqual(parsePlan(JSON.stringify({ steps: [{ ...steps[0], ...invalid }, ...steps.slice(1)] })), [])
  }
  assert.deepEqual(parsePlan(JSON.stringify({ steps: [] })), [])
})

test('a model can speak in character with a single permitted gesture', async () => {
  const generate = async (system, prompt, limit) => {
    assert.equal(limit, 128)
    assert.match(prompt, /喜欢虾米/)
    assert.match(system, /必须有1项/)
    return '```json\n' + JSON.stringify({ steps: [steps[0]] }) + '\n```'
  }
  const options = { solo: true, personality: '喜欢虾米' }
  assert.deepEqual(await planStory(generate, '', options), [steps[0]])
  assert.deepEqual(await planStory(generate, steps[0].action, options), [])
})

test('silent speech keeps gestures and clicks, and a settings revision discards stale plans', async () => {
  const { director, next, frames } = fixture(async () => [...steps])
  director.update({ state: 'idle', desktopModel: 'q4', storyRevision: 1 })
  await Promise.resolve()
  director.update({ state: 'idle', desktopModel: 'q4', storyRevision: 2, speech: 'silent' })
  assert.equal(next().ai, false)
  assert.equal(frames.at(-1).line, '')
  await Promise.resolve()
  next()
  assert.equal(next().ai, true)
  assert.equal(frames.at(-1).line, '')
  director.release(false, false)
  assert.ok(frames.at(-1).line)
  director.update({ state: 'idle', speech: 'chatty' })
  assert.ok(next().line)
})

test('new drawings debut after the current act, join the shuffle and yield to tasks', () => {
  const { director, frames, next } = fixture()
  director.update({ state: 'idle', motionClips: [] })
  const first = next()
  const learned = { id: 'one', name: '举起星星灯欢呼', url: 'file:///motions/one.webm' }
  director.update({ state: 'idle', motionClips: [learned] })
  assert.equal(frames.at(-1), first)
  assert.equal(next().action, 'rest')
  assert.equal(next().learned, learned)
  assert.equal(next().action, 'rest')
  // Finish the previous shuffle, then draw through a full deck including the new clip.
  const maxDraws = 2 * Object.keys(ACTS).length + 1
  for (let i = 0; i < maxDraws && frames.filter(frame => frame.learned).length < 2; i++) {
    next()
    next()
  }
  assert.equal(frames.filter(frame => frame.learned).length, 2)
  director.update({ state: 'sorting' })
  assert.equal(frames.at(-1).clip, 'sorting')
})

test('removing a learned act stops playback on the next poll and drops queued debuts', () => {
  const { director, frames, next } = fixture()
  const motion = { id: 'one', name: '招手' }
  const update = motionClips => director.update({ state: 'idle', motionClips })
  update([])
  update([motion])
  assert.equal(next().learned.id, motion.id)
  update([])
  assert.equal(frames.at(-1).action, 'rest')
  update([motion])
  update([])
  for (let i = 0; i < 12; i++) {
    assert.equal(next().learned, undefined)
    assert.equal(next().action, 'rest')
  }
})

test('manual reactions play once in quiet mode and yield to speech, tasks and reduced motion', () => {
  const { director, frames, timers, next } = fixture()
  director.update({ state: 'idle', desktopActivity: 'quiet' })
  director.react('surprise')
  assert.equal(frames.at(-1).reaction, 'surprise')
  director.react('exercise')
  assert.equal(frames.at(-1).reaction, 'exercise')
  assert.equal(next().action, 'rest')
  assert.equal(timers.size, 0)
  director.react('laugh')
  director.update({ state: 'voice' })
  assert.equal(timers.size, 0)
  for (const state of ['voice','exploring','idle']) {
    director.update({ state, reduced: state === 'idle' })
    const before = frames.length
    director.react('cry')
    assert.equal(frames.length, before)
  }
  director.update({ state: 'idle', desktopActivity: 'quiet' })
  director.react('__proto__')
  assert.equal(timers.size, 0)
})

test('daily menu resolves only current learned IDs and plays one cycle before rest', () => {
  const { director, frames, timers, next } = fixture()
  const item = { id: 'saved-1', name: '举起星星灯欢呼', url: 'file:///fixture.webm' }
  const update = clips => director.update({state:'idle',desktopActivity:'quiet',motionClips:clips})
  update([])
  director.react(item.id)
  assert.equal(frames.at(-1).action,'rest')
  update([item])
  director.react(item.url)
  assert.equal(frames.at(-1).action,'rest')
  director.react(item.id)
  assert.equal(frames.at(-1).learned, item)
  assert.deepEqual([...timers.values()],[2500])
  assert.equal(next().action,'rest')
  director.react(item.id)
  update([])
  assert.equal(frames.at(-1).action,'rest')
  director.react(item.id)
  assert.equal(timers.size,0)
})

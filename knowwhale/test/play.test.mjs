import test from 'node:test'
import assert from 'node:assert/strict'
import play from '../desktop/play.js'
import { parsePlan, planStory } from '../desktop/planner.mjs'

const { ACTS, createPlayDirector } = play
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
    director.update({ state: 'idle' })
    assert.equal(frames.at(-1), frame)
    assert.equal(next().action, 'rest')
  }
  assert.deepEqual(actions, new Set(Object.keys(ACTS)))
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

import test from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import { makeDesktopStateHandler, makeHttpHandler } from '../index.js'
import { doubaoImage } from '../lib/doubao/image.mjs'
import { mkdtemp, writeFile, readFile, rm, symlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ExplorerService } from '../lib/explorer.mjs'
import { MotionStudio } from '../lib/doubao/studio.mjs'
import { cutPoses, checkEncoder, makeMotion } from '../lib/doubao/matte.mjs'
import { CreationDirector } from '../desktop/creation.cjs'
import { VoiceSession } from '../desktop/voice.cjs'

const idle = { state: 'idle', speech: 'normal', desktopActivity: 'lively' }
const samples = new Int16Array(1600)
const signal = new AbortController().signal

async function setup(t) {
  const dataDir = await mkdtemp(join(tmpdir(), 'kw-motions-'))
  let now = 1000
  const clock = () => now
  const service = new ExplorerService({ dataDir, scheduler: false, clock })
  t.after(async () => { await service.dispose(); await rm(dataDir, { recursive: true, force: true }) })
  await service.updateSettings({ petDisplay: 'desktop', voiceModel: 'default' })
  const calls = [], spoken = [], replies = []
  const studio = service.studio
  studio.check = async () => {}
  studio.image = async (_, args) => {
    calls.push(args)
    return { status: args.image_op === 'generate' ? 'pending' : 'saved' }
  }
  studio.encode = (_, path) => writeFile(path, 'video')
  const request = (purpose, expectedModel, input, signal) =>
    service.desktopTurn({ purpose, expectedModel, ...input }, signal)
  const director = new CreationDirector(request, clock)
  const listening = Promise.withResolvers()
  const voice = new VoiceSession({ key: 'default' }, ({ phase }) => {
    if (phase === 'confirming') listening.resolve()
  }, {
    speak: async line => { spoken.push(line) },
    transcribe: async () => replies.shift(),
  })
  voice.speaker = 'local:test'
  voice.standby()
  t.after(() => voice.stop())
  director.stage(true, false)
  director.poll(idle, voice)
  return { service, studio, director, voice, calls, spoken, replies, listening: listening.promise,
    clock, advance: ms => { now += ms } }
}

test('five quiet minutes, a spoken offer, explicit consent, one submission, collection and persistent playback', async t => {
  const { studio, director, voice, calls, spoken, replies, listening, clock, advance } = await setup(t)
  advance(299999)
  await director.poll(idle, voice)
  assert.ok(!studio.pending)
  advance(1)
  director.stage(false, false)
  await director.poll(idle, voice)
  assert.ok(!studio.pending)
  director.stage(true, false)
  const work = director.poll(idle, voice)
  await listening
  const { id } = studio.pending
  assert.match(spoken[0], /三视图.*豆包.*额度.*确认或取消/)
  voice.approval(false)
  await director.poll(idle, voice)
  assert.equal(voice.phase, 'confirming')
  assert.deepEqual(calls, [])
  replies.push('可以。')
  await voice.receive(samples)
  await work
  assert.equal(voice.phase, 'standby')
  assert.deepEqual(calls.map(c => c.image_op), ['generate', 'collect'])
  assert.equal(calls[0].label, calls[1].label)
  assert.equal(calls[0].pet_reference, true)
  assert.match(calls[0].prompt, /2 行 2 列/)
  assert.equal(studio.clips().length, 1)
  assert.ok(spoken[0].includes(studio.clips()[0].name))
  await assert.rejects(studio.answer({ id, answer: 'allow', expectedModel: 'default' }, signal))
  const restored = new MotionStudio(studio.dataDir, clock)
  await restored.load()
  assert.deepEqual(restored.clips(), studio.clips())
  assert.equal(await restored.offer('default', false, signal), null)
})

test('cancellation, ambiguous replies, failed speech, shutdown and timeout never submit', async t => {
  const { director, voice, calls, replies, studio } = await setup(t)
  t.mock.timers.enable({ apis: ['setTimeout'] })
  for (const mode of ['取消', '不可以', '超时', '播报失败', '关闭']) {
    const listening = Promise.withResolvers()
    voice.notify = ({ phase }) => { if (phase === 'confirming') listening.resolve() }
    voice.io.speak = async () => { if (mode === '播报失败') throw Error('tts') }
    const work = director.ask(true)
    if (mode !== '播报失败') await listening.promise
    if (mode === '超时') t.mock.timers.tick(15000)
    else if (mode === '关闭') voice.stop()
    else if (mode !== '播报失败') {
      replies.push(mode)
      await voice.receive(samples)
      if (mode === '不可以') {
        replies.push('确认？')
        await voice.receive(samples)
      }
    }
    await work
    assert.equal(studio.pending, null)
    assert.deepEqual(calls, [])
  }
})

test('task interrupts a pending recognition, late consent and replay cannot start a drawing', async t => {
  const { voice, director, calls, listening, studio, advance } = await setup(t)
  const late = Promise.withResolvers()
  voice.io.transcribe = () => late.promise
  const work = director.ask(true)
  await listening
  const heard = voice.receive(samples)
  director.poll({ state: 'sorting' }, voice)
  late.resolve('同意')
  await Promise.all([work, heard])
  assert.equal(voice.phase, 'standby')
  const { id } = await studio.offer('default', true, signal)
  await assert.rejects(studio.answer({ id, expectedModel: 'other', answer: 'allow' }, signal))
  advance(120001)
  await assert.rejects(studio.answer({ id, expectedModel: 'default', answer: 'allow' }, signal))
  assert.deepEqual(calls, [])
})

test('quiet mode, reduced motion, missing microphone, active speech and a tool approval suppress creation', async t => {
  const { director, voice, calls, advance, studio } = await setup(t)
  for (const data of [{ speech: 'silent' }, { desktopActivity: 'quiet' }, { voiceApprovalPending: true }]) {
    advance(310000)
    await director.poll({ ...idle, ...data }, voice)
    assert.ok(!director.ready)
  }
  director.automatic = false
  await director.poll(idle, voice)
  advance(310000)
  await director.poll(idle, voice)
  assert.ok(director.ready) // The right-click entry is still available.
  assert.ok(!studio.pending)
  director.automatic = true
  director.stage(true, true)
  await director.poll(idle, voice)
  assert.ok(!director.ready)
  director.stage(true, false)
  await director.poll(idle, null)
  assert.ok(!director.ready)
  voice.started()
  await director.poll(idle, voice)
  assert.ok(!director.ready)
  assert.ok(!studio.pending)
  assert.deepEqual(calls, [])
})

test('a failed matte does not publish a clip or repeat a paid generation', async t => {
  const { studio, calls } = await setup(t)
  studio.encode = async () => { throw Error('bad image') }
  const { id } = await studio.offer('default', true, signal)
  const output = await studio.answer({ id, expectedModel: 'default', answer: 'allow' }, signal)
  assert.match(output.line, /保留原图/)
  assert.deepEqual(studio.clips(), [])
  assert.deepEqual(calls.map(c => c.image_op), ['generate', 'collect'])
})

test('matting keeps aligned opaque subjects and rejects empty, duplicate, cropped and unkeyed grids', () => {
  const grid = Buffer.alloc(1024 * 1024 * 3)
  function draw(count, step, top = 90) {
    grid.fill(Buffer.from([0, 255, 0]))
    for (let q = 0; q < count; q++) {
      const y0 = top + Math.floor(q / 2) * 512
      const x0 = 136 + (q % 2) * 512
      for (let y = 0; y < 330; y++) {
        const start = ((y0 + y) * 1024 + x0) * 3
        grid.fill(32, start, start + 3 * (160 + q * step))
      }
    }
  }
  assert.throws(() => cutPoses(grid))
  for (const args of [[0, 0], [3, 24], [4, 0], [4, 24, 0]]) {
    draw(...args)
    assert.throws(() => cutPoses(grid))
  }
  draw(4, 24)
  const frames = cutPoses(grid)
  for (const frame of frames) {
    assert.equal(frame[3], 0)
    assert.equal(frame[(640 * 329 + 320) * 4 + 3], 255)
    assert.equal(frame[(640 * 330 + 320) * 4 + 3], 0)
  }
})

test('desktop HTTP round trip collects a pending sheet and publishes a decodable transparent clip', async t => {
  const run = promisify(execFile)
  try {
    await checkEncoder(signal)
    await run('ffmpeg', ['-version'])
  } catch {
    return t.skip('requires FFmpeg with libvpx-vp9')
  }
  const { service, studio, director, voice, listening, replies } = await setup(t)
  studio.check = checkEncoder
  studio.encode = makeMotion
  const downloads = service.dataDir
  let submissions = 0, downloadsStarted = 0
  const app = {
    inspect: async () => ({ loginRequired: false }),
    close() {},
    async submit(chat, text, reference, beforeSend) {
      await beforeSend()
      submissions++
      return { chat: '101', request: '102' }
    },
    async download(chat, request, reopen, snapshot) {
      downloadsStarted++
      if (!reopen) return null
      await snapshot()
      // Make a green sheet locally from four poses in the bundled clip.
      await run('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=0x00ff00:s=640x360:r=24',
        '-c:v', 'libvpx-vp9', '-i', fileURLToPath(new URL('../assets/pet/celebrate.webm', import.meta.url)),
        '-filter_complex', "[0:v][1:v]overlay=shortest=1,crop=360:360,select='eq(n,0)+eq(n,30)+eq(n,74)+eq(n,122)',scale=512:512,tile=2x2",
        '-frames:v', '1', join(downloads, 'sheet.png')], { timeout: 15000 })
      return { title: 'sheet', reply: '103' }
    },
  }
  studio.image = (dir, args, signal) => doubaoImage(dir, args, signal, { downloads, connect: async () => app })
  const server = createServer(makeDesktopStateHandler(service, { token: 'test' }))
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const url = 'http://127.0.0.1:' + server.address().port + '/?token=test'
  director.request = async (purpose, expectedModel, args, signal) => {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ purpose, expectedModel, ...args }), signal })
    if (!res.ok) throw Error('desktop request failed')
    return (await res.json()).result
  }
  const work = director.ask(true)
  await Promise.race([listening, work])
  assert.equal(voice.phase, 'confirming')
  assert.equal(submissions, 0)
  replies.push('同意')
  await voice.receive(samples)
  await work
  assert.equal(submissions, 1)
  assert.equal(downloadsStarted, 2)
  const { motionClips } = await (await fetch(url)).json()
  assert.equal(motionClips.length, 1)
  const { stdout } = await run('ffmpeg', ['-v', 'error', '-c:v', 'libvpx-vp9', '-i', fileURLToPath(motionClips[0].url),
    '-frames:v', '1', '-vf', 'alphaextract', '-f', 'rawvideo', '-'], { encoding: 'buffer', timeout: 10000 })
  assert.equal(stdout.length, 640 * 360)
  assert.ok(stdout[0] < 8 && stdout[180 * 640 + 320] > 245)
})

test('the panel lists learned moves, streams only indexed clips and deletes only the selected animation', async t => {
  const { service, studio, clock } = await setup(t)
  const server = createServer(makeHttpHandler(service))
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const url = 'http://127.0.0.1:' + server.address().port + '/api/knowwhale'
  const list = async () => (await (await fetch(url + '/state')).json()).state.motions
  const remove = (id, origin) => fetch(url + '/action', {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...(origin && { Origin: origin }) },
    body: JSON.stringify({ action: 'removeMotion', id }),
  })
  assert.deepEqual(await list(), [])
  for (let i = 0; i < 2; i++) {
    const { id } = await studio.offer('default', true, signal)
    await studio.answer({ id, expectedModel: 'default', answer: 'allow' }, signal)
  }
  const [newest, first] = await list()
  assert.deepEqual(Object.keys(newest).sort(), ['id', 'learnedAt', 'name'])
  assert.equal(first.id, studio.items[0].id)
  const preview = url + '/motions/' + first.id
  const response = await fetch(preview)
  assert.equal(response.headers.get('content-type'), 'video/webm')
  assert.equal(await response.text(), 'video')
  assert.equal((await fetch(url + '/motions/library.json')).status, 404)
  assert.equal((await remove('../state.json')).status, 400)
  assert.equal((await remove(first.id, 'https://other.example')).status, 403)
  const original = join(studio.dir, first.id + '.png')
  await writeFile(original, 'keep')
  assert.equal((await remove(first.id)).status, 200)
  assert.equal((await remove(first.id)).status, 400)
  assert.equal((await fetch(preview)).status, 404)
  assert.deepEqual(await list(), [newest])
  await assert.rejects(readFile(studio.file(first.id)), { code: 'ENOENT' })
  assert.equal(await readFile(original, 'utf8'), 'keep')
  const restored = new MotionStudio(studio.dataDir, clock)
  await restored.load()
  assert.deepEqual(restored.items, [newest])
  await rm(studio.file(newest.id))
  await symlink(original, studio.file(newest.id))
  assert.equal(await studio.preview(newest.id), null)
  assert.equal((await remove(newest.id)).status, 200)
  assert.deepEqual(await list(), [])
  assert.equal(await readFile(original, 'utf8'), 'keep')
})

test('an old index gains timestamps and a concurrent encode cannot restore a deleted move', async t => {
  const { studio, clock } = await setup(t)
  const learn = id => studio.answer({ id, expectedModel: 'default', answer: 'allow' }, signal)
  const { id } = await studio.offer('default', true, signal)
  await learn(id)
  const index = JSON.parse(await readFile(studio.index, 'utf8'))
  delete index.items[0].learnedAt
  await writeFile(studio.index, JSON.stringify(index))
  const legacy = new MotionStudio(studio.dataDir, clock)
  await legacy.load()
  assert.ok(legacy.items[0].learnedAt > 0)
  const next = await studio.offer('default', true, signal)
  const encoding = Promise.withResolvers(), resume = Promise.withResolvers()
  studio.encode = async (_, path) => {
    encoding.resolve()
    await resume.promise
    await writeFile(path, 'new')
  }
  const work = learn(next.id)
  await encoding.promise
  const deleting = studio.remove(id)
  resume.resolve()
  await Promise.all([work, deleting])
  assert.deepEqual(studio.clips().map(c => c.id), [next.id])
  const restored = new MotionStudio(studio.dataDir, clock)
  await restored.load()
  assert.deepEqual(restored.items, studio.items)
})

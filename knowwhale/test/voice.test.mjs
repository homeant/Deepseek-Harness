import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'
import voice from '../desktop/voice.cjs'
import play from '../desktop/play.js'

const { interpret, chat, wav, VoiceSession } = voice
const samples = new Int16Array(16000)

function fixture(lines, overrides = {}) {
  const events = []
  const questions = []
  const spoken = []
  const session = new VoiceSession({}, frame => events.push(frame), {
    transcribe: async () => lines.shift(),
    chat: async (question, conversation) => {
      questions.push({ question, conversation })
      return '回答' + questions.length
    },
    speak: async text => { spoken.push(text) },
    ...overrides,
  })
  session.standby()
  return { session, questions, spoken, events }
}

test('DeepSeek wakes the pet anywhere in standby and only subsequent words reach chat', () => {
  for (const text of ['DeepSeek', '嗨，deepseek！', '在吗，Deep Seek', 'DEEP-SEEK', 'HeyDeepSeek', 'DeepSeek，DeepSeek！']) {
    assert.deepEqual(interpret(text), { type: 'wake' })
  }
  for (const text of ['大肥鱼', '知鲸', 'Deep', 'DeepSeeker', 'mydeepseek', '再见']) {
    assert.equal(interpret(text), null)
  }
  assert.equal(interpret('你好，今天几号？'), null)
  assert.deepEqual(interpret('刚才我说DeepSeek，今天吃什么？'), { type: 'ask', question: '今天吃什么？' })
  assert.deepEqual(interpret('DeepSeekDeepSeek讲个故事'), { type: 'ask', question: '讲个故事' })
  assert.deepEqual(interpret('Hey Deep Seek, hello!'), { type: 'ask', question: 'hello!' })
  assert.deepEqual(interpret('为什么叫DeepSeek？', true), { type: 'ask', question: '为什么叫DeepSeek？' })
  assert.deepEqual(interpret('休息吧！', true), { type: 'sleep' })
  assert.deepEqual(interpret('我们什么时候休息吧？', true)?.type, 'ask')
  assert.equal(interpret('关闭麦克风'), null)
  assert.deepEqual(interpret('DeepSeek，关闭语音唤醒。'), { type: 'off' })
})

test('only awake speech reaches the DSH session and a new wake starts fresh', async () => {
  const { session, questions, spoken } = fixture(['路人的话', 'DeepSeek！', '你好', '继续', '三', '四', '五', '六', '休息吧', '再问', 'DeepSeek，醒醒', '关闭麦克风'])
  await session.receive(samples)
  assert.equal(session.phase, 'standby')
  assert.deepEqual(spoken, [])
  await session.receive(samples)
  assert.deepEqual(spoken, ['我在，你说。'])
  assert.equal(session.phase, 'listening')
  for (let i = 0; i < 6; i++) await session.receive(samples)
  assert.match(questions[0].conversation, /^[0-9a-f-]{36}$/)
  assert.equal(questions[5].conversation, questions[0].conversation)
  await session.receive(samples)
  assert.equal(session.phase, 'standby')
  assert.equal(session.conversation, null)
  await session.receive(samples)
  assert.equal(questions.length, 6)
  await session.receive(samples)
  assert.equal(questions.at(-1).question, '醒醒')
  assert.notEqual(questions.at(-1).conversation, questions[0].conversation)
  await session.receive(samples)
  assert.equal(session.phase, 'off')
  assert.equal(session.conversation, null)
})

test('a late follow-up can finish before the idle timeout clears context', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { session } = fixture(['DeepSeek，你好', '接着说'])
  await session.receive(samples)
  t.mock.timers.tick(14900)
  session.started()
  t.mock.timers.tick(5000)
  assert.equal(session.phase, 'listening')
  await session.receive(samples)
  t.mock.timers.tick(15000)
  assert.equal(session.phase, 'standby')
  assert.equal(session.conversation, null)
})

test('closing the microphone during transcription cancels pending replies and drops concurrent input', async () => {
  let finish
  let calls = 0
  const { session, questions, spoken } = fixture([], {
    transcribe: () => new Promise(resolve => { calls++; finish = resolve }),
  })
  await session.receive(new Int16Array(320001))
  const pending = session.receive(samples)
  await session.receive(samples)
  assert.equal(calls, 1)
  session.stop()
  finish('DeepSeek，讲个故事')
  await pending
  assert.equal(session.phase, 'off')
  assert.deepEqual(questions, [])
  assert.deepEqual(spoken, [])
})

test('playback cannot hear itself and errors return to standby without echoing data', async () => {
  const { session, events, questions } = fixture(['DeepSeek，提问', '回声'], {
    speak: async () => {
      await session.receive(samples)
      throw new Error('private data')
    },
  })
  await session.receive(samples)
  assert.equal(questions.length, 1)
  assert.equal(session.phase, 'standby')
  assert.doesNotMatch(events.at(-1).line, /private data/)
  assert.match(events.at(-1).line, /本机语音服务/)
})

for (const stage of ['transcribe', 'chat', 'speak']) {
  test(stage + ' failure allows a fresh wake without restarting or repeating the turn', async () => {
    const { session, questions, events } = fixture(Array(4).fill('DeepSeek，继续'))
    await session.receive(samples)
    const first = session.conversation
    const original = session.io[stage]
    session.io[stage] = async () => { throw new Error('private data') }
    await session.receive(samples)
    assert.equal(session.phase, 'standby')
    assert.equal(session.conversation, null)
    assert.equal(session.controller.signal.aborted, false)
    assert.ok(events.at(-1).line)
    assert.doesNotMatch(events.at(-1).line, /private data/)
    session.io[stage] = original
    await session.receive(samples)
    assert.equal(session.phase, 'listening')
    assert.notEqual(session.conversation, first)
    assert.equal(questions.length, stage === 'speak' ? 3 : 2)
    session.stop()
  })
}

test('approval timeout returns to wake mode and a late failure cannot undo explicit shutdown', async () => {
  let reject
  const { session, events } = fixture(['DeepSeek，查询', 'DeepSeek，再来'], {
    chat: () => new Promise((_, fail) => { reject = fail }),
  })
  const first = session.receive(samples)
  await Promise.resolve()
  session.approval(true)
  assert.equal(session.phase, 'approval')
  assert.match(events.at(-1).line, /确认/)
  reject(new Error('timeout'))
  await first
  session.approval(false)
  assert.equal(session.phase, 'standby')
  const second = session.receive(samples)
  await Promise.resolve()
  session.stop()
  reject(new Error('aborted'))
  await second
  assert.equal(session.phase, 'off')
  assert.equal(events.at(-1).phase, 'off')
})

test('voice forwards the expected model and cancellation to the host', async () => {
  const signal = new AbortController().signal
  const key = 'dsh:cloud/org/chat'
  const request = async (...args) => {
    assert.deepEqual(args, ['voice', key, { question: '今天几号了', conversation: 'nonce' }, signal])
    return '我在。'
  }
  assert.equal(await chat('今天几号了', 'nonce', { key, request }, signal), '我在。')
})

test('audio gate ignores clicks and silence, emits one bounded 16 kHz PCM utterance and pauses', () => {
  const messages = []
  let Processor
  vm.runInNewContext(readFileSync(new URL('../desktop/voice-worklet.js', import.meta.url), 'utf8'), {
    AudioWorkletProcessor: class { port = { postMessage: data => messages.push(data) } },
    registerProcessor: (_, cls) => { Processor = cls },
  })
  const mic = new Processor()
  function blocks(value, count) {
    const block = new Float32Array(128).fill(value)
    for (let i = 0; i < count; i++) mic.process([[block]])
  }
  mic.port.onmessage({ data: 'listen' })
  blocks(0.1, 5)
  blocks(0, 140)
  assert.equal(messages.length, 0)
  blocks(0.1, 90)
  blocks(0, 100)
  blocks(0.1, 80)
  blocks(0, 120)
  assert.equal(messages.length, 2)
  assert.equal(messages[0], 'started')
  const bytes = wav(messages[1])
  assert.equal(bytes.readUInt32LE(24), 16000)
  assert.equal(bytes.readUInt32LE(40), bytes.length - 44)
  mic.port.onmessage({ data: 'listen' })
  blocks(0.1, 3000)
  assert.equal(messages[3].length, 320000)
})

test('voice suspends performances until the director returns to idle', () => {
  const frames = []
  const timers = new Set()
  const director = play.createPlayDirector({
    render: value => frames.push(value),
    schedule: fn => { timers.add(fn); return fn }, cancel: fn => timers.delete(fn),
  })
  director.update({ state: 'idle' })
  director.update({ state: 'voice' })
  director.release(false, false)
  assert.equal(timers.size, 0)
  assert.equal(frames.length, 1)
  director.update({ state: 'idle' })
  assert.equal(timers.size, 1)
  assert.equal(frames.at(-1).action, 'rest')
})

test('a legacy system voice cannot be passed to the speech player', async () => {
  await assert.rejects(voice.speak('你好', new AbortController().signal, 'Meijia'), /Invalid speech output/)
})

test('changing the speaker takes effect on the next response without clearing the conversation', async () => {
  const speakers = []
  const { session, questions } = fixture(['DeepSeek', '你好', '继续'], {
    speak: async (_line, _signal, speaker) => speakers.push(speaker),
  })
  session.speaker = 'qwen:knowwhale'
  await session.receive(samples)
  await session.receive(samples)
  session.speaker = 'qwen:vivian'
  await session.receive(samples)
  assert.deepEqual(speakers, ['qwen:knowwhale', 'qwen:knowwhale', 'qwen:vivian'])
  assert.equal(questions[1].conversation, questions[0].conversation)
  session.stop()
})

test('voice animates only the speaking face and restores thinking or listening after playback', async () => {
  let onVoice, onLevel
  const element = () => ({
    style: { setProperty() {} },
    dataset: {}, classList: { toggle() {}, add() {}, remove() {} },
    addEventListener() {}, setAttribute() {}, replaceChildren() {},
  })
  const videos = [0, 1].map(() => ({ ...element(), pause() {}, async play() {},
    requestVideoFrameCallback(fn) { this.frame = fn; return 1 },
    cancelVideoFrameCallback() { this.frame = null } }))
  const nodes = { pet: element(), mic: { ...element(), hidden: true }, bubble: element(), effects: element(), jaw: element(),
    lips: element(), fallback: element(), stage: { ...element(), querySelectorAll: () => videos } }
  vm.runInNewContext(readFileSync(new URL('../desktop/renderer.js', import.meta.url), 'utf8'), {
    ...play, setTimeout, clearTimeout, clearInterval, requestAnimationFrame: () => 1,
    ResizeObserver: class { observe() {} },
    document: { getElementById: id => nodes[id] },
    window: { addEventListener() {}, matchMedia: element, dyxDesktop: {
      onVoice(fn) { onVoice = fn }, onSpeechLevel(fn) { onLevel = fn }, onState() {},
    } },
  })
  const session = new VoiceSession({}, onVoice)
  assert.equal(nodes.mic.hidden, true)
  session.show('starting')
  assert.equal(nodes.mic.hidden, false)
  session.standby()
  assert.equal(nodes.mic.hidden, true)
  onVoice({ phase: 'hearing' })
  assert.equal(nodes.mic.hidden, true)
  assert.equal(nodes.mic.textContent, '')
  session.show('recognizing')
  session.standby()
  assert.equal(nodes.mic.hidden, true)
  assert.equal(nodes.mic.textContent, '')
  session.show('thinking', '今天几号？')
  await new Promise(resolve => setImmediate(resolve))
  const clip = videos[0].src
  assert.match(clip, /think\.webm$/)
  session.approval(true)
  assert.equal(nodes.mic.textContent, '正在思考中')
  assert.match(nodes.bubble.textContent, /DSH.*确认/)
  assert.equal(videos[1].src, undefined)
  onLevel(.7)
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(videos[1].dataset.clip, 'speaking')
  onLevel(null)
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(videos[0].dataset.clip, 'thinking')
  session.approval(false)
  assert.equal(nodes.mic.textContent, '正在思考中')
  assert.doesNotMatch(nodes.bubble.textContent, /确认/)
  session.show('speaking', '收到')
  assert.equal(nodes.mic.textContent, '说话中')
  await new Promise(resolve => setImmediate(resolve))
  assert.match(videos[1].src, /idle\.webm$/)
  assert.equal(videos[1].dataset.clip, 'speaking')
  const closed = nodes.jaw.style.transform
  onLevel(.95)
  assert.notEqual(nodes.jaw.style.transform, closed)
  onLevel(0)
  assert.equal(nodes.jaw.style.transform, closed)
  videos[1].frame(0, { mediaTime: 2.7 })
  assert.equal(videos[1].currentTime, 0)
  onLevel(.75)
  session.show('listening', '我在听')
  onLevel(.95)
  assert.equal(nodes.jaw.style.transform, closed)
  assert.equal(videos[0].dataset.clip, 'idle')
  assert.equal(nodes.mic.textContent, '正在听')
  assert.equal(nodes.mic.hidden, false)
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(videos[1].frame, null)
  onVoice({ phase: 'hearing' })
  assert.equal(nodes.mic.hidden, true)
  assert.equal(nodes.mic.textContent, '')
  session.stop()
  assert.equal(nodes.mic.hidden, true)
  assert.equal(nodes.mic.textContent, '')
})

test('wake and follow-up recognizers change on the next utterance without closing the session', async () => {
  const calls = []
  const { session, questions } = fixture([], {
    transcribe: async (_, signal, config, waiting) => {
      assert.equal(signal.aborted, false)
      calls.push(waiting ? config.wakeRecognizer : config.followupRecognizer)
      return waiting ? 'DeepSeek，今天几号了？' : '明天呢？'
    },
  })
  Object.assign(session.config, { wakeRecognizer: 'apple', followupRecognizer: 'sensevoice' })
  await session.receive(samples)
  await session.receive(samples)
  session.config.followupRecognizer = 'whisper'
  await session.receive(samples)
  assert.equal(new Set(questions.map(item => item.conversation)).size, 1)
  session.standby()
  await session.receive(samples)
  assert.deepEqual(calls, ['apple', 'sensevoice', 'whisper', 'apple'])
  session.stop()
})

test('custom name replaces DeepSeek and only removes the greeting before a request', async () => {
  assert.equal(interpret('DeepSeek，今天几号？', false, '知鲸'), null)
  assert.equal(interpret('大肥鱼，今天几号？', false, '知鲸'), null)
  assert.deepEqual(interpret('嗨，知 鲸，知鲸！', false, '知鲸'), { type: 'wake' })
  assert.deepEqual(interpret('知鲸，今天几号？', false, '知鲸'), { type: 'ask', question: '今天几号？' })
  assert.deepEqual(interpret('去找知鲸吗？', true, '知鲸'), { type: 'ask', question: '去找知鲸吗？' })
  assert.deepEqual(interpret('知鲸，关闭麦克风', false, '知鲸'), { type: 'off' })
  assert.deepEqual(interpret('Hey Blue-Whale！', false, 'blue whale'), { type: 'wake' })
  assert.equal(interpret('BlueWhaler', false, 'Blue Whale'), null)
  assert.equal(interpret('路人聊天', false, '.*'), null)
  const { session, questions } = fixture(['DeepSeek', '知鲸，几点了？', 'DeepSeek，明天呢？'])
  session.config.wakeWord = '知鲸'
  await session.receive(samples)
  assert.equal(session.phase, 'standby')
  await session.receive(samples)
  session.standby()
  session.config.wakeWord = 'DeepSeek'
  await session.receive(samples)
  assert.deepEqual(questions.map(q => q.question), ['几点了？', '明天呢？'])
  session.stop()
})

test('Apple input carries private per-stage hints and keeps the selected wake word first', async () => {
  const { appleInput } = await import('../desktop/recognition.cjs')
  const pcm = Int16Array.of(11, 10, 655, -200).subarray(1)
  const config = { wakeWord: '知鲸', wakeAppleHints: ['知鲸', 'DSH', 'dsh'], followupAppleHints: ['大肥鱼'] }
  for (const [waiting, expected] of [[true, ['知鲸', 'DSH']], [false, ['大肥鱼']]]) {
    const packet = appleInput(pcm, config, waiting)
    const pos = packet.indexOf(10)
    assert.deepEqual(JSON.parse(packet.subarray(0, pos)), expected)
    assert.deepEqual(packet.subarray(pos + 1), Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength))
  }
})

test('Apple English confirmation only accepts standalone DeepSeek calls, never inferred commands', async () => {
  const { checkAppleWake } = await import('../desktop/recognition.cjs')
  const signal = new AbortController().signal
  let attempts = 0
  const check = (english, text = '嗨DC', word = 'DeepSeek', pcm = samples) =>
    checkAppleWake(text, word, pcm, signal, 'dictation', async (_, args, input) => {
      attempts++
      assert.deepEqual(args, ['--english-wake'])
      assert.deepEqual(JSON.parse(input.subarray(0, input.indexOf(10))), ['DeepSeek', 'Deep Seek', 'DeepSeek DeepSeek'])
      return english
    })
  assert.equal(await check('Deep Seek', 'DeepSeek今天几号？'), 'DeepSeek今天几号？')
  assert.equal(await check('Deep Seek', '无关', '知鲸'), '无关')
  assert.equal(await check('Deep Seek', '长句', 'DeepSeek', new Int16Array(64001)), '长句')
  assert.equal(attempts, 0)
  for (const result of ['DeepSeek', 'Hi, Deep Seek!', 'deepseek deepseek']) {
    assert.deepEqual(interpret(await check(result)), { type: 'wake' })
  }
  for (const result of ['', 'DC', 'Deep Sea', 'DeepSeeker', 'DeepSeek, do something']) {
    assert.equal(await check(result), '嗨DC')
  }
  assert.equal(await checkAppleWake('原文', 'DeepSeek', samples, signal, 'dictation', async () => { throw Error() }), '原文')
})

test('Apple wake gate tolerates a quiet call and ignores steady room noise without changing other capture modes', () => {
  let Processor
  const messages = []
  vm.runInNewContext(readFileSync(new URL('../desktop/voice-worklet.js', import.meta.url), 'utf8'), {
    AudioWorkletProcessor: class { port = { postMessage: data => messages.push(data) } },
    registerProcessor: (_, cls) => { Processor = cls },
  })
  const mic = new Processor()
  const feed = (rms, frames) => {
    const block = new Float32Array(128).fill(rms)
    for (let i = 0; i < frames; i++) mic.process([[block]])
  }
  for (const mode of ['listen', 'apple-wake']) {
    mic.port.onmessage({ data: mode })
    feed(0.001, 100)
    feed(0.009, 180)
    feed(0.001, 120)
    assert.deepEqual(messages, [])
    for (let i = 0; i < 4; i++) {
      feed(0.008, 9)
      feed(0.001, 6)
    }
    feed(0.001, 100)
    if (mode === 'listen') assert.deepEqual(messages, [])
  }
  assert.equal(messages.length, 2)
  assert.equal(messages[0], 'started')
})

test('intermittent clicks do not block Apple wake recognition and resumed speech keeps the same utterance', () => {
  const messages = []
  let Processor
  vm.runInNewContext(readFileSync(new URL('../desktop/voice-worklet.js', import.meta.url), 'utf8'), {
    AudioWorkletProcessor: class { port = { postMessage: data => messages.push(data) } },
    registerProcessor: (_, cls) => { Processor = cls },
  })
  const mic = new Processor()
  const blocks = (volume, count) => {
    const block = new Float32Array(128).fill(volume)
    for (let i = 0; i < count; i++) mic.process([[block]])
  }
  mic.port.onmessage({ data: 'apple-wake' })
  blocks(0.04, 200)
  blocks(0.001, 80)
  assert.deepEqual(messages, [])
  for (let i = 0; i < 6; i++) {
    blocks(0.075, 10)
    blocks(0.001, 8)
  }
  blocks(0.001, 43)
  blocks(0.05, 10)
  blocks(0.001, 32)
  assert.deepEqual(messages, ['started'])
  for (let i = 0; i < 5; i++) {
    blocks(0.05, 2)
    blocks(0.001, 18)
  }
  assert.equal(messages.length, 2)

  // With no long pause, checks overlap while the full utterance keeps growing.
  messages.length = 0
  mic.port.onmessage({ data: 'apple-wake' })
  for (let i = 0; i < 48; i++) {
    blocks(0.075, 10)
    blocks(0.001, 8)
  }
  assert.equal(messages[0], 'started')
  assert.equal(messages.length, 4)
  const [, first, second, third] = messages
  assert.ok(first.wakeCheck.length > 32000 && first.wakeCheck.length < 56000)
  assert.equal(second.wakeCheck.length, 56000)
  assert.deepEqual(second.wakeCheck.slice(32000), third.wakeCheck.slice(0, 24000))
  blocks(0.001, 90)
  assert.equal(messages.length, 5)
  assert.ok(messages[4].length > 48 * 18 * 128)
})

test('rolling checks only acknowledge an Apple wake and never send partial questions or commands', async () => {
  const { session, questions, spoken } = fixture(['DeepSeek，删除', 'DeepSeek，关闭麦克风', 'DeepSeek'])
  session.config.wakeRecognizer = 'cloud:remote'
  await session.checkWake(samples)
  session.config.wakeRecognizer = 'apple'
  await session.checkWake(samples)
  await session.checkWake(samples)
  assert.equal(session.phase, 'standby')
  assert.deepEqual(questions, [])
  assert.deepEqual(spoken, [])
  await session.checkWake(samples)
  assert.equal(session.phase, 'listening')
  assert.deepEqual(spoken, ['我在，你说。'])
  session.stop()
})

test('a full utterance supersedes an in-flight Apple wake check', async () => {
  let finish
  let attempts = 0
  const { session, questions, spoken } = fixture([], {
    transcribe: async () => ++attempts === 1 ? new Promise(resolve => { finish = resolve }) : 'DeepSeek，几点了',
  })
  session.config.wakeRecognizer = 'apple'
  const check = session.checkWake(samples)
  await session.checkWake(samples)
  await session.receive(samples)
  finish('DeepSeek')
  await check
  assert.equal(attempts, 2)
  assert.equal(questions[0].question, '几点了')
  assert.deepEqual(spoken, ['回答1'])
  session.stop()
})

function approvalFixture(t, lines, overrides) {
  const { session, ...rest } = fixture(lines, overrides)
  const decisions = []
  session.config.key = 'model'
  session.config.request = async (purpose, model, payload) => {
    assert.equal(purpose, 'voiceApproval')
    assert.equal(model, 'model')
    decisions.push(payload)
  }
  session.conversation = 'current'
  session.show('thinking', '画画')
  t.after(() => session.stop())
  const prompt = { id: 'one', conversation: 'current', line: '要生图吗？' }
  return { session, decisions, prompt, ...rest }
}

test('spoken decisions require a standalone phrase and never become another question', async t => {
  for (const text of ['确认吗', '不能确认', '我没说确认', '确认还是取消', '嗯', '好的', '请说确认或取消。']) {
    assert.equal(voice.approvalAnswer(text), undefined)
  }
  for (const text of ['确 认。', '同意', '允许']) assert.equal(voice.approvalAnswer(text), 'allow')
  const { session, decisions, prompt, spoken, questions } = approvalFixture(t, ['不能确认', '取消！'])
  session.approval({ ...prompt, conversation: 'old' })
  assert.equal(spoken.length, 0)
  session.approval(prompt)
  await session.receive(samples) // Playback cannot hear its own question.
  assert.equal(session.phase, 'confirming')
  await session.receive(samples)
  assert.equal(session.phase, 'confirming')
  assert.deepEqual(decisions, [])
  await session.receive(samples)
  session.approval(prompt)
  assert.deepEqual(decisions, [{ id: 'one', conversation: 'current', answer: 'reject' }])
  assert.equal(spoken.length, 1)
  assert.equal(questions.length, 0)
})

test('silence, unclear answers and playback failure delegate to DSH without granting permission', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { session, decisions, prompt } = approvalFixture(t, ['随便', '我在想'])
  session.approval(prompt)
  await Promise.resolve()
  t.mock.timers.tick(15000)
  session.approval({ ...prompt, id: 'two' })
  await Promise.resolve()
  await session.receive(samples)
  await session.receive(samples)
  session.io.speak = async () => { throw Error('failed') }
  session.approval({ ...prompt, id: 'three' })
  await Promise.resolve()
  assert.deepEqual(decisions.map(d => d.answer), ['manual', 'manual', 'manual'])
  assert.equal(session.phase, 'approval')
})

test('a late spoken yes after withdrawal or shutdown cannot authorize another request', async t => {
  const late = Promise.withResolvers()
  const { session, decisions, prompt } = approvalFixture(t, [], { transcribe: () => late.promise })
  session.approval(prompt)
  await Promise.resolve()
  const first = session.receive(samples)
  session.approval(false)
  session.approval({ ...prompt, id: 'new' })
  await Promise.resolve()
  const second = session.receive(samples)
  session.stop()
  late.resolve('确认')
  await Promise.all([first, second])
  assert.deepEqual(decisions, [])
  assert.equal(session.phase, 'off')
})

test('model gesture instructions stay separate from bubble and speech and expire with the reply', async () => {
  const cues = [{name:'comfort',at:0}]
  const replies = [{text:'我陪着你。',cues}, '接着说吧。']
  const plans = []
  const {session,events} = fixture(['DeepSeek 今天真累','谢谢'],{
    chat:async()=>replies.shift(),
    speak:async(text,signal,speaker,config,gestures)=>plans.push({text,gestures}),
  })
  try {
    await session.receive(samples)
    await session.receive(samples)
    assert.deepEqual(plans,[{text:'我陪着你。',gestures:cues},{text:'接着说吧。',gestures:undefined}])
    assert.deepEqual(events.filter(e=>e.phase==='speaking').map(e=>e.line),['我陪着你。','接着说吧。'])
  } finally { session.stop() }
})

test('learned motion waits for successful playback and is never sent to the synthesizer', async () => {
  const done = Promise.withResolvers()
  const {session,events}=fixture(['DeepSeek 表演一下','再来一次'],{
    chat:async()=>({text:'请看。',cues:[],afterSpeech:'clip-id'}),
    speak:async(text,signal,speaker,config,cues)=>{
      assert.equal(text,'请看。')
      assert.deepEqual(cues,[])
      await done.promise
    },
  })
  try {
    const turn=session.receive(samples)
    await new Promise(resolve=>setImmediate(resolve))
    assert.equal(events.at(-1).phase,'speaking')
    assert.equal(events.at(-1).afterSpeech,undefined)
    done.resolve()
    await turn
    assert.equal(events.at(-1).phase,'listening')
    assert.equal(events.at(-1).afterSpeech,'clip-id')
    session.io.speak=async()=>{throw new Error('playback failed')}
    await session.receive(samples)
    assert.equal(events.at(-1).phase,'standby')
    assert.equal(events.filter(e=>e.afterSpeech).length,1)
  } finally { session.stop() }
})

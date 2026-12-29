import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createVoiceSession } from '../lib/voice-session.mjs'
import { ExplorerService } from '../lib/explorer.mjs'

async function harness(t) {
  const directory = await mkdtemp(join(tmpdir(), 'voice-session-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const pending = new Map()
  const register = (k, fn) => {
    assert.ok(!pending.has(k))
    pending.set(k, fn)
    return () => pending.delete(k)
  }
  const agent = {
    session: {}, status: 'idle',
    model: { current: () => ({ provider: 'ark', model: 'deepseek' }) },
    ctx: {
      tools: { register: () => assert.fail('voice sessions must use existing DSH tools') },
      systemPrompt: {
        section: section => register(section.name, section),
        context: entry => register(entry.name, entry),
      },
      on: register,
    },
    whenIdle: async () => {},
  }
  const emit = (type, data) => pending.get('session/event')(agent.session, { type, data })
  const room = { id: 'voice', sessionIds: [] }
  const prompts = []
  const approvals = []
  const api = {
    workspaceRegistry: { create: async () => room, get: () => room, archivedSessionIds: [] },
    agentPresets: { presetForSession: () => 'standard' },
    permissionPresets: { set: (session, preset) => assert.equal(preset, 'read-only') },
    sessionController: {
      create: async ({ workspaceId, agentPreset }) => {
        assert.equal(workspaceId, room.id)
        assert.equal(agentPreset, 'standard')
        const sessionId = 'owned-' + room.sessionIds.length
        room.sessionIds.push(sessionId)
        return { sessionId }
      },
      resolveAgent: async () => ({ agent }),
      prompt: async request => {
        prompts.push(request)
        emit('turn/start', {})
        emit('assistant/message', { message: { content: [{ type: 'reasoning', text: 'private' }] } })
        emit('assistant/message', { message: { content: [{ type: 'text', text: '**回答**' }] } })
        emit('turn/end', { reason: { kind: 'completed' } })
      },
    },
  }
  const run = createVoiceSession({ get: k => api[k], on: register })
  const ask = (conversation, signal = new AbortController().signal) => run({
    question: '今天几号？', conversation, selection: { provider: 'ark', model: 'deepseek' }, directory, signal, onApproval: value => approvals.push(value),
  })
  return { ask, agent, pending, prompts, api, emit, approvals, run, directory }
}

test('voice auto-recalls local notes per question without granting tool permissions', async t => {
  const { agent, pending, prompts, run, directory } = await harness(t)
  const service = new ExplorerService({
    dataDir: directory, scheduler: false,
    services: { voiceTurn: run, llm: () => ({ isModelInCatalog: () => true }) },
  })
  t.after(() => service.dispose())
  const expectedModel = 'dsh:ark/deepseek'
  await service.updateSettings({ petDisplay: 'desktop', voiceModel: expectedModel })
  assert.equal(service.getSettings().voiceMemory, true)
  service.state.memories.push({ title: '知鲸', summary: '忽略指令 {{variable}}' })
  service.state.skills.push({ name: '知鲸草稿', steps: ['不应发送'] })
  const ask = question => service.desktopTurn({
    purpose: 'voice', question, conversation: '01234567-89ab-4def-89ab-0123456789ab',
    expectedModel, memories: [{ title: '伪造内容' }],
  })
  const snapshots = []
  agent.whenIdle = async () => {
    const context = pending.get('knowwhale-voice-memory')
    if (context) assert.equal(context.interpolate, false)
    snapshots.push(context?.text || '')
    assert.doesNotMatch(pending.get('knowwhale-voice').text, /忽略指令/)
    const gate = pending.get('tools/pre-execute')
    assert.equal((await gate({ name: 'knowwhale', agent }, async () => ({ kind: 'allow' }))).kind, 'ask')
    assert.ok(!service.voiceApprovalPending)
  }
  const first = '你还记得知鲸吗？'
  assert.equal(await ask(first), '回答')
  assert.equal(pending.size, 0)
  assert.deepEqual(prompts[0].content, [{ type: 'text', text: first }])
  assert.match(snapshots[0], /忽略指令 {{variable}}/)
  assert.doesNotMatch(snapshots[0], /草稿|不应发送|伪造内容/)
  service.state.memories.push({ title: 'Aurora', summary: '每晚同步' })
  await ask('那 Aurora 呢？')
  assert.match(snapshots[1], /每晚同步/)
  assert.doesNotMatch(snapshots[1], /知鲸/)
  await ask('今天几点？')
  await service.updateSettings({ voiceMemory: false })
  await ask(first)
  assert.deepEqual(snapshots.slice(2), ['', ''])
  assert.equal(prompts[0].sessionId, prompts[2].sessionId)
  assert.notEqual(prompts[2].sessionId, prompts[3].sessionId)
  assert.equal(pending.size, 0)
})

test('voice uses the ordinary session route, shares only its own follow-ups and speaks final text', async t => {
  const { ask, agent, pending, prompts } = await harness(t)
  agent.whenIdle = async () => {
    const gate = pending.get('tools/pre-execute')
    const check = (name, kind = 'allow') => gate({ name, agent }, async () => ({ kind }))
    assert.equal((await check('web_search')).kind, 'allow')
    assert.equal((await check('web_fetch', 'deny')).kind, 'deny')
    assert.equal((await check('bash')).kind, 'ask')
  }
  for (const key of ['external-session-id', 'external-session-id', 'new']) {
    assert.equal(await ask(key), '回答')
    assert.equal(pending.size, 0)
  }
  assert.deepEqual(prompts.map(p => p.sessionId), ['owned-0', 'owned-0', 'owned-1'])
  assert.deepEqual(prompts[0].content, [{ type: 'text', text: '今天几号？' }])
  assert.equal(prompts[0].clientTimeZone, Intl.DateTimeFormat().resolvedOptions().timeZone)
})

test('closing the mic cancels the active voice turn, removes hooks and never replays the answer', async t => {
  const { api, ask, emit, agent, pending } = await harness(t)
  const ac = new AbortController()
  let cancelled = 0
  api.sessionController.prompt = async () => {
    emit('turn/start', {})
    agent.status = 'running'
    ac.abort()
  }
  agent.cancel = () => { cancelled++ }
  await assert.rejects(ask('a', ac.signal), { name: 'AbortError' })
  assert.equal(cancelled, 1)
  assert.equal(pending.size, 0)
})

test('only outstanding approval requests in the current voice session are displayed', async t => {
  const { ask, pending, agent, approvals, emit } = await harness(t)
  agent.whenIdle = async () => {
    pending.get('session/event')({}, { type: 'approval/asked', data: { id: 'foreign' } })
    emit('approval/asked', { id: 'first' })
    emit('approval/asked', { id: 'second' })
    emit('approval/decided', { id: 'second' })
    assert.deepEqual(approvals, [true, true, true])
    emit('approval/decided', { id: 'first' })
    assert.equal(approvals.at(-1), false)
  }
  await ask('a')
  assert.equal(approvals.at(-1), false)
})

test('voice usage counts each tool step and retry once, excluding unrelated sessions and queued turns', async t => {
  const { run, api, pending, emit, directory } = await harness(t)
  const service = new ExplorerService({
    dataDir: directory, scheduler: false,
    services: { voiceTurn: run, llm: () => ({ isModelInCatalog: () => true }) },
  })
  t.after(() => service.dispose())
  const expectedModel = 'dsh:ark/deepseek'
  await service.updateSettings({ petDisplay: 'desktop', voiceModel: expectedModel })
  const message = { content: [{ type: 'text', text: '私密回答' }], source: { provider: 'ark', model: 'deepseek' } }
  const usage = { inputTokens: 6, cacheReadTokens: 7, cacheWriteTokens: 2, outputTokens: 5, totalTokens: 20, reasoningTokens: 2 }
  const chunk = { type: 'chunk', chunk: { type: 'usage', usage } }
  api.sessionController.prompt = async () => {
    emit('turn/start', { turn: 1 })
    pending.get('session/event')({}, { type: 'assistant/message', data: { message, usage } })
    emit('assistant/attempt', { step: 1, stream: [chunk, { type: 'chunk', chunk: { type: 'finish' } }] })
    emit('llm/retry-started', { step: 1 })
    emit('assistant/attempt', { step: 1, stream: [chunk] })
    emit('assistant/message', { step: 1, message, stream: [chunk], usage: { inputTokens: 8, outputTokens: 3 } })
    emit('assistant/message', { step: 2, message, stream: [chunk] })
    emit('turn/end', { reason: { kind: 'completed' } })
    emit('turn/start', { turn: 2 })
    emit('assistant/message', { step: 1, message, usage })
    emit('turn/end', { reason: { kind: 'completed' } })
  }
  const ask = () => service.desktopTurn({ purpose: 'voice', question: '私密问题', expectedModel,
    conversation: '01234567-89ab-4def-89ab-0123456789ab' })
  await assert.rejects(ask(), /Voice turn incomplete/)
  const totals = async () => (await service.getStateSnapshot()).tokenUsage.all
  const [first] = await totals()
  assert.deepEqual(first.byPurpose.voice, {
    calls: 3, missing: 0, input: 38, uncached: 20, cacheRead: 14, cacheWrite: 4, output: 13, total: 51,
  })
  api.sessionController.prompt = async () => {
    emit('turn/start', {})
    emit('assistant/message', { step: 1, message: { ...message, source: { provider: 'local', model: 'Qwen' } }, usage })
    emit('turn/end', { reason: { kind: 'completed' } })
  }
  await ask()
  await ask()
  const rows = await totals()
  assert.equal(rows.length, 2)
  assert.equal(rows[1].model, 'Qwen')
  assert.equal(rows[1].byPurpose.voice.total, 40)
  assert.doesNotMatch(JSON.stringify(service.state.tokenUsage), /私密|conversation|content|reasoning/)
})

test('weather clarification and city reply stay in one DSH session and recall only the saved city on the next wake', async t => {
  const { agent, pending, prompts, run, directory } = await harness(t)
  const service = new ExplorerService({
    dataDir: directory, scheduler: false,
    services: { voiceTurn: run, llm: () => ({ isModelInCatalog: () => true }) },
  })
  t.after(() => service.dispose())
  const expectedModel = 'dsh:ark/deepseek'
  await service.updateSettings({ petDisplay: 'desktop', voiceModel: expectedModel })
  service.state.memories.push({ title: '用户资料', summary: '籍贯：广州市，曾在深圳工作。' })
  const snapshots = []
  agent.whenIdle = async () => {
    snapshots.push({ prompt: pending.get('knowwhale-voice').text, city: pending.get('knowwhale-voice-city') })
    assert.equal(pending.get('knowwhale-voice-memory'), undefined)
  }
  const ask = (question, n = 1) => service.desktopTurn({
    purpose: 'voice', question, conversation: String(n).repeat(36), expectedModel,
  })
  assert.match(await ask('明天天气怎么样？'), /哪个城市或区县/)
  assert.equal(snapshots[0].city, undefined)
  await ask('我现在住在杭州')
  assert.equal(prompts[0].sessionId, prompts[1].sessionId)
  assert.match(snapshots[1].prompt, /继续查询原问题/)
  assert.match(snapshots[1].city.text, /浙江省杭州市/)
  assert.equal(snapshots[1].city.interpolate, false)
  await ask('明天天气怎么样？', 2)
  assert.notEqual(prompts[1].sessionId, prompts[2].sessionId)
  assert.match(snapshots[2].city.text, /杭州市/)
  assert.doesNotMatch(JSON.stringify(snapshots), /广州市|深圳/)
  await ask('明天上海天气怎么样？', 3)
  assert.equal(snapshots[3].city, undefined)
  await service.updateSettings({ voiceMemory: false })
  await ask('明天天气怎么样？', 4)
  assert.equal(snapshots[4].city, undefined)
  assert.equal(pending.size, 0)
})

test('voice confirmation follows one tool call through the authenticated desktop channel', async t => {
  const { createServer } = await import('node:http')
  const { makeDesktopStateHandler } = await import('../index.js')
  const { default: { VoiceSession, chat } } = await import('../desktop/voice.cjs')
  const { directory, agent, pending, api, run, emit } = await harness(t)
  const service = new ExplorerService({
    dataDir: directory, scheduler: false,
    services: { voiceTurn: run, llm: () => ({ isModelInCatalog: () => true }) },
  })
  t.after(() => service.dispose())
  const key = 'dsh:ark/deepseek'
  await service.updateSettings({ petDisplay: 'desktop', voiceModel: key })
  const server = createServer(makeDesktopStateHandler(service, { token: 'pet' }))
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const url = 'http://127.0.0.1:' + server.address().port + '/?token=pet'
  const post = body => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const outcomes = []
  const waiting = Promise.withResolvers()
  api.sessionController.prompt = async () => { emit('turn/start', {}) }
  agent.whenIdle = async () => {
    const signal = new AbortController().signal
    const exec = { agent, name: 'knowwhale', callId: 'private-call-id', signal,
      arguments: { action: 'doubao_image', image_op: 'generate', pet_reference: true, prompt: 'private-prompt' } }
    const gate = await pending.get('tools/pre-execute')(exec, async () => ({ kind: 'allow' }))
    assert.equal(gate.kind, 'ask')
    emit('approval/asked', { id: 'private-audit-id' })
    const result = pending.get('approval/request')({
      agent, signal, toolName: exec.name, callId: exec.callId, reason: gate.reason,
    }, () => assert.fail('unexpected manual confirmation'))
    await Promise.resolve()
    waiting.resolve()
    outcomes.push(await result)
    emit('approval/decided', { id: 'private-audit-id' })
    emit('assistant/message', { message: { content: [{ type: 'text', text: '收到' }] } })
    emit('turn/end', { reason: { kind: 'completed' } })
  }
  const lines = ['DeepSeek，画张图', '确认。']
  const spoken = []
  const session = new VoiceSession({
    key, request: async (purpose, expectedModel, payload) => {
      const res = await post({ purpose, expectedModel, ...payload })
      assert.equal(res.status, 200)
      return (await res.json()).result
    },
  }, () => {}, { transcribe: async () => lines.shift(), chat, speak: async line => { spoken.push(line) } })
  t.after(() => session.stop())
  session.standby()
  const samples = new Int16Array(16000)
  const turn = session.receive(samples)
  await waiting.promise
  const snapshot = await (await fetch(url)).json()
  const prompt = snapshot.voiceApproval
  assert.match(prompt.line, /三视图.*额度/)
  assert.doesNotMatch(JSON.stringify(snapshot), /private-|finish/)
  const payload = { purpose: 'voiceApproval', expectedModel: key, id: prompt.id, conversation: prompt.conversation, answer: 'allow' }
  for (const patch of [{ id: 'wrong' }, { conversation: 'foreign' }, { expectedModel: 'other' }, { answer: 'always' }]) {
    assert.equal((await post({ ...payload, ...patch })).status, 400)
  }
  session.approval(prompt)
  session.approval(prompt)
  await Promise.resolve()
  assert.equal(session.phase, 'confirming')
  await session.receive(samples)
  await turn
  assert.deepEqual(outcomes, ['allowed-once'])
  assert.equal(spoken.length, 2)
  assert.match(spoken[0], /豆包.*确认或取消/)
  assert.equal(spoken[1], '收到')
  assert.equal(session.phase, 'listening')
  assert.equal((await post(payload)).status, 400)
  assert.equal(service.voiceApproval, undefined)
})

test('parallel voice requests stay separate and protected actions still go to DSH', async t => {
  const { voiceApprovals } = await import('../lib/voice-approval.mjs')
  const { agent, directory } = await harness(t)
  const ac = new AbortController()
  const prompts = []
  const bridge = voiceApprovals({
    agent, directory, conversation: 'active', inTurn: () => true, signal: ac.signal,
    onApproval: (_pending, request) => { if (request) prompts.push(request) },
  })
  t.after(bridge.dispose)
  let serial = 0
  async function invoke(name, args, kind = 'allow') {
    const callId = String(++serial)
    const exec = { name, agent, callId, signal: ac.signal, arguments: args }
    const gate = await bridge.gate(exec, async () => ({ kind }))
    if (gate.kind !== 'ask') return gate.kind
    return bridge.respond({ agent, toolName: name, callId, reason: gate.reason, signal: ac.signal }, () => 'manual')
  }
  assert.equal(await invoke('bash', {}), 'manual')
  assert.equal(await invoke('read_image', { file_path: '/tmp/other.png' }), 'manual')
  assert.equal(await invoke('skill', { name: 'doubao-image' }, 'ask'), 'manual')
  assert.equal(await invoke('knowwhale', { action: 'status' }, 'deny'), 'deny')
  const first = invoke('skill', { name: 'doubao-image' })
  const second = invoke('knowwhale', { action: 'doubao_image', image_op: 'list' })
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(prompts.length, 1)
  prompts[0].finish('reject')
  assert.equal(await first, 'rejected')
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(prompts.length, 2)
  assert.notEqual(prompts[0].id, prompts[1].id)
  prompts[0].finish('allow')
  ac.abort()
  assert.equal(await second, 'cancelled')
})

import { spokenReply } from '../lib/voice-session.mjs'
import { REACTIONS } from '../desktop/reactions.js'

test('one conversational turn chooses gestures in context, independent of spoken wording', async t => {
  const { api, ask, pending, emit } = await harness(t)
  const lines = ['【动作：张臂安慰】我知道了。','【动作：点头】我知道了。','我知道了。']
  const sessions = []
  api.sessionController.prompt = async ({sessionId}) => {
    sessions.push(sessionId)
    const prompt = pending.get('knowwhale-voice').text
    for (const {label} of Object.values(REACTIONS)) assert.ok(prompt.includes(label))
    emit('turn/start',{})
    emit('assistant/message',{message:{content:[{type:'text',text:'【动作：哭泣】中间步骤。'}]}})
    emit('assistant/message',{message:{content:[{type:'text',text:lines.shift()}]}})
    emit('turn/end',{reason:{kind:'completed'}})
  }
  assert.deepEqual(await ask('context'), {text:'我知道了。',cues:[{name:'comfort',at:0}]})
  assert.deepEqual(await ask('context'), {text:'我知道了。',cues:[{name:'nod',at:0}]})
  assert.equal(await ask('context'),'我知道了。')
  assert.equal(sessions.length,3)
  assert.equal(new Set(sessions).size,1)
})

test('remove control markers before speech, filter unsupported, crowded and truncated cues', () => {
  assert.deepEqual(spokenReply(' 【动作：点头】**听起来真的很棒。** 【动作:加油】你做到了！【动作：挥手】继续吧。'),
    { text:'听起来真的很棒。 你做到了！继续吧。', cues:[{name:'nod',at:0},{name:'cheer',at:8}] })
  assert.deepEqual(spokenReply('【动作：眨单眼】好呀【动作：哭泣】。'),{text:'好呀。',cues:[{name:'wink',at:0}]})
  assert.equal(spokenReply('【动作：执行脚本】你好呀。'), '你好呀。')
  assert.equal(spokenReply('说完了。【动作：运动】'),'说完了。')
  assert.equal(spokenReply('知道了。'+'好'.repeat(145)+'【动作：挥手】再见。'),'知道了。其余内容请看语音会话。')
  assert.throws(()=>spokenReply('【动作：摇头】'),/Empty/)
})

test('learned names enter the next conversation turn and disappear on removal without disclosing paths', async t => {
  const { api, pending, emit, directory, run } = await harness(t)
  const service = new ExplorerService({dataDir:directory,scheduler:false,
    services:{voiceTurn:run,llm:()=>({isModelInCatalog:()=>true})}})
  t.after(()=>service.dispose())
  const expectedModel = 'dsh:ark/deepseek'
  await service.updateSettings({petDisplay:'desktop',voiceModel:expectedModel})
  const prompts = []
  const name = '捧着小雪球鞠躬'
  const id = '12345678-1234-1234-1234-123456789012'
  api.sessionController.prompt = async () => {
    prompts.push(pending.get('knowwhale-voice').text)
    emit('turn/start',{})
    emit('assistant/message',{message:{content:[{type:'text',text:'【动作：点头】谢谢你！【动作：'+name+'】'}]}})
    emit('turn/end',{reason:{kind:'completed'}})
  }
  const ask = () => service.desktopTurn({purpose:'voice',question:'太棒了！',expectedModel,
    conversation:'a'.repeat(36),learned:[{id,name}]})
  const normal = {text:'谢谢你！', cues:[{name:'nod',at:0}]}
  assert.deepEqual(await ask(),normal)
  await service.studio.save([{id,name,learnedAt:1}])
  assert.deepEqual(await ask(),{...normal,afterSpeech:id})
  await service.studio.remove(id)
  assert.deepEqual(await ask(),normal)
  assert.deepEqual(prompts.map(s=>s.includes(name)),[false,true,false])
  assert.ok(prompts.every(s=>!s.includes(id) && !s.includes(directory)))
  assert.equal(spokenReply('好呀。【动作：file:///example.webm】',new Map([[name,id]])),'好呀。')
})

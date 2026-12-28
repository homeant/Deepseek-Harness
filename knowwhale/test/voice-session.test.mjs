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
      tools: { register: tool => register(tool.name, tool) },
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
    assert.equal((await gate({ name: 'dafeiyu', agent }, async () => ({ kind: 'allow' }))).kind, 'ask')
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
    const clock = pending.get('dafeiyu_local_time')
    assert.match((await clock.execute()).time, /星期/)
    const gate = pending.get('tools/pre-execute')
    const check = (name, kind = 'allow') => gate({ name, agent }, async () => ({ kind }))
    assert.equal((await check('dafeiyu_local_time')).kind, 'allow')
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

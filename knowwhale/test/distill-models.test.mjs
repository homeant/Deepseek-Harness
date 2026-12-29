import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { ExplorerService } from '../lib/explorer.mjs'
import { createServer } from 'node:http'
import { makeDesktopStateHandler } from '../index.js'

const output = JSON.stringify({ memories: [{ title: '样本数', summary: '本周统计了8条作品。', sourceIds: ['S1'] }], skills: [] })
async function fixture(t, services) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'dyx-choice-'))
  const vault = path.join(dir, 'vault')
  await mkdir(vault)
  await writeFile(path.join(vault, 'README.md'), '# 测试\n本周统计了8条作品，未提供播放量。\n')
  const options = { dataDir: path.join(dir, 'data'), skillsDir: path.join(dir, 'skills'), services, scheduler: false }
  const service = new ExplorerService(options)
  t.after(async () => { await service.dispose(); await rm(dir, { force: true, recursive: true }) })
  await service.ready
  await service.addRoot(vault)
  return { service, options }
}

test('pin a catalog model or follow the DSH default without changing chat', async t => {
  const calls = []
  const llm = {
    listProviders: () => [{ id: 'test' }, { id: 'offline' }],
    listModels: async id => {
      if (id === 'offline') throw new Error('offline')
      return [{ id: 'org/another', name: 'Other', extra: 'private' }]
    },
    isModelInCatalog: async (p, m) => p === 'test' && m === 'org/another',
    async *stream(req) {
      calls.push([req.provider, req.model])
      yield { type: 'text-delta', text: output }
    },
  }
  const { service } = await fixture(t, { llm: () => llm, selection: () => ({ provider: 'default-provider', model: 'chat' }) })
  await service.explore()
  const list = await service.modelCatalog()
  assert.equal(list.failed, 1)
  assert.deepEqual(list.choices, [{ provider: 'test', providerName: 'test', key: 'dsh:test/org/another', model: 'org/another', name: 'Other' }])
  await assert.rejects(service.updateSettings({ distillModel: 'dsh:test/bogus' }), /模型列表/)
  for (const distillModel of ['dsh:test/org/another', 'default']) {
    await service.updateSettings({ distillModel })
    const r = await service.distill({ ai: true })
    assert.equal(r.aiError, '')
  }
  assert.deepEqual(calls, [['test', 'org/another'], ['default-provider', 'chat']])
})

const local = 'dsh:local/org/a'
const remote = 'dsh:cloud/org/a'
async function routed(t) {
  const calls = []
  const providers = new Set(['local', 'cloud'])
  const llm = {
    listProviders: () => [...providers].map(id => ({ id })),
    listModels: async () => [{ id: 'org/a', name: 'A' }],
    isModelInCatalog: (id, model) => providers.has(id) && model === 'org/a',
    prepareCall(config) {
      return { config, async *stream(req) {
        calls.push(req)
        yield { type: 'usage', usage: { inputTokens: 10, outputTokens: 0 } }
        const steps = ['chase', 'map', 'jump'].map(action => ({ action, line: '嘿！' }))
        const text = req.maxTokens === 1800 ? output : req.maxTokens === 192 ? '{"reply":"嗨"}'
          : JSON.stringify({ steps: req.maxTokens === 128 ? steps.slice(0, 1) : steps })
        yield { type: 'text-delta', text }
        yield { type: 'usage', usage: { inputTokens: 10, outputTokens: 5, cacheReadTokens: 3, cacheWriteTokens: 2, reasoningTokens: 4 } }
      } }
    },
  }
  const data = await fixture(t, { llm: () => llm, selection: () => ({ provider: 'cloud', model: 'org/a' }) })
  return { ...data, calls, providers }
}

test('usage follows the resolved route, counts the last sample once and survives a restart', async t => {
  const { service, options } = await routed(t)
  await service.explore()
  await service.distill({ ai: false })
  assert.deepEqual((await service.getStateSnapshot()).tokenUsage.all, [])
  await service.distill({ ai: true })
  await service.updateSettings({ petDisplay: 'desktop', desktopModel: remote, chatterModel: local })
  await service.desktopTurn({ purpose: 'story', expectedModel: remote })
  await service.desktopTurn({ purpose: 'chatter', expectedModel: local })
  await service.dispose()
  const reopened = new ExplorerService(options)
  t.after(() => reopened.dispose())
  const { tokenUsage } = await reopened.getStateSnapshot()
  const call = { input: 15, uncached: 10, cacheRead: 3, cacheWrite: 2, output: 5, total: 20, calls: 1, missing: 0 }
  assert.deepEqual(tokenUsage.all, [
    { provider: 'cloud', model: 'org/a', input: 30, output: 10, total: 40, calls: 2, missing: 0,
      uncached: 20, cacheRead: 6, cacheWrite: 4, byPurpose: { distill: call, story: call } },
    { provider: 'local', model: 'org/a', ...call, byPurpose: { chatter: call } },
  ])
  assert.deepEqual(tokenUsage.today, tokenUsage.all)
  assert.equal((await reopened.getPetSnapshot()).tokenUsage, undefined)
})

test('reported usage survives failed output, missing data is separate from zero tokens', async t => {
  let calls = 0
  const { service } = await fixture(t, {
    selection: () => ({ provider: 'local', model: 'sample' }),
    llm: () => ({ async *stream() {
      if (++calls === 1) {
        yield { type: 'usage', usage: { inputTokens: 4, outputTokens: 3, totalTokens: 7 } }
        yield { type: 'finish', reason: { kind: 'error' } }
      } else yield { type: 'text-delta', text: output }
    } }),
  })
  await service.explore()
  assert.ok((await service.distill({ ai: true })).aiError)
  await service.distill({ ai: true })
  const [model] = (await service.getStateSnapshot()).tokenUsage.all
  assert.deepEqual(model.byPurpose.distill, {
    calls: 2, missing: 1, input: 4, uncached: 4, cacheRead: 0, cacheWrite: 0, output: 3, total: 7,
  })
})

test('pins survive restart, a missing provider never redirects to the default', async t => {
  const { service, options, calls, providers } = await routed(t)
  assert.deepEqual((await service.modelCatalog()).choices.map(c => c.key), [local, remote])
  for (const patch of [{ localModels: [] }, { desktopModel: 'q4' }, { distillModel: 'off' },
    { voiceModel: 'follow' }, { chatterModel: 'dsh:missing' }]) await assert.rejects(service.updateSettings(patch))
  await service.updateSettings({ distillModel: local })
  await service.explore()
  await service.dispose()
  const reopened = new ExplorerService(options)
  t.after(() => reopened.dispose())
  await reopened.ready
  assert.equal(reopened.getSettings().distillModel, local)
  await assert.rejects(reopened.distill({ ai: true, expectedModel: remote }), /已更改/)
  assert.equal((await reopened.distill({ ai: true, expectedModel: local })).aiError, '')
  providers.delete('local')
  assert.match((await reopened.distill({ ai: true })).aiError, /模型列表/)
  assert.deepEqual(calls.map(c => c.provider), ['local'])
})

test('desktop routes each purpose separately and only includes relevant input', async t => {
  const { service, calls } = await routed(t)
  await service.updateSettings({ petDisplay: 'desktop', desktopModel: remote, chatterModel: local })
  service.services.voiceTurn = async ({ selection, question }) => {
    assert.equal(selection.provider, 'local')
    assert.equal(question, '问题')
    return '嗨'
  }
  const turn = { purpose: 'voice', question: '问题', conversation: '01234567-89ab-4def-89ab-0123456789ab', expectedModel: remote }
  await assert.rejects(service.desktopTurn(turn))
  await assert.rejects(service.desktopTurn({ purpose: 'story', expectedModel: local }))
  assert.equal((await service.desktopTurn({ ...turn, purpose: 'story' })).length, 3)
  assert.doesNotMatch(JSON.stringify(calls[0].messages), /问题/)
  assert.equal((await service.desktopTurn({ purpose: 'chatter', expectedModel: local })).length, 1)
  await service.updateSettings({ voiceModel: local, chatterModel: 'follow' })
  assert.equal(calls[0].signal.aborted, true)
  await assert.rejects(service.desktopTurn(turn))
  assert.equal(await service.desktopTurn({ ...turn, expectedModel: local }), '嗨')
  assert.equal((await service.desktopTurn({ purpose: 'chatter', expectedModel: remote })).length, 1)
  assert.deepEqual(calls.map(c => c.provider), ['cloud', 'local', 'cloud'])
})

test('desktop host requires the desktop token and rejects cross-site requests', async t => {
  const { service, calls } = await routed(t)
  await service.updateSettings({ petDisplay: 'desktop', desktopModel: remote })
  const server = createServer(makeDesktopStateHandler(service, { token: 'pet' }))
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const url = 'http://127.0.0.1:' + server.address().port + '/?token='
  const post = { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ purpose: 'story', expectedModel: remote }) }
  assert.equal((await fetch(url, post)).status, 403)
  assert.equal((await fetch(url + 'pet', { ...post, headers: { ...post.headers, Origin: 'https://example.org' } })).status, 403)
  assert.equal((await (await fetch(url + 'pet')).json()).desktopModel, remote)
  assert.equal((await (await fetch(url + 'pet', post)).json()).result.length, 3)
  assert.equal(calls.length, 1)
})

test('local recognizer choices persist independently and validate before saving a pair', async t => {
  let checks = 0
  const { service, options } = await fixture(t, {
    availableRecognizers: () => ({ whisper: true, apple: true, sensevoice: true }),
    verifyApple: async () => { checks++ },
  })
  const initial = await service.getStateSnapshot()
  assert.equal(initial.settings.wakeRecognizer, 'whisper')
  assert.equal(initial.settings.followupRecognizer, 'whisper')
  assert.equal(initial.recognizers.sensevoice, true)
  await service.updateSettings({ wakeRecognizer: 'apple', followupRecognizer: 'sensevoice' })
  assert.equal(checks, 1)
  const pet = await service.getPetSnapshot()
  assert.equal(pet.wakeRecognizer, 'apple')
  assert.equal(pet.followupRecognizer, 'sensevoice')
  assert.equal(pet.voiceModel, 'off')
  await assert.rejects(service.updateSettings({ wakeRecognizer: 'deepseek-asr' }))
  await assert.rejects(service.updateSettings({ followupRecognizer: false }))
  service.services.availableRecognizers = () => ({ apple: true, sensevoice: false })
  await assert.rejects(service.updateSettings({ wakeRecognizer: 'sensevoice' }))
  service.services.verifyApple = async () => { throw new Error('missing dictation model') }
  await assert.rejects(service.updateSettings({ followupRecognizer: 'apple' }))
  await service.dispose()
  const restored = new ExplorerService(options)
  t.after(() => restored.dispose())
  assert.equal((await restored.getPetSnapshot()).wakeRecognizer, 'apple')
  assert.equal((await restored.getPetSnapshot()).followupRecognizer, 'sensevoice')
})

test('desktop audio uses only a prepared local SenseVoice route, with stage and token checks', async t => {
  const { default: speech } = await import('../desktop/recognition.cjs')
  const { availableRecognizers } = await import('../lib/recognition.mjs')
  const info = { id: 'sensevoice-local', name: 'SenseVoiceSmall (INT8)', location: 'host-local', languages: ['zh'] }
  const calls = []
  const registry = {
    snapshot: () => ({ providers: [{ ...info, preparation: { phase: 'standby' } }] }),
    resolve(input) {
      assert.equal(input.providerId, 'sensevoice-local')
      assert.equal(input.language, 'zh')
      return { ...input, provider: { info } }
    },
    async transcribe({ audio }, signal) {
      assert.equal(signal.aborted, false)
      calls.push(audio)
      return { text: '今天几号了' }
    },
  }
  assert.equal(availableRecognizers(registry).sensevoice, true)
  assert.equal(availableRecognizers(undefined).sensevoice, false)
  const { service } = await fixture(t, { speechRegistry: () => registry })
  await service.updateSettings({ voiceModel: 'default', petDisplay: 'desktop', followupRecognizer: 'sensevoice' })
  const server = createServer(makeDesktopStateHandler(service, { token: 'pet' }))
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const stateUrl = 'http://127.0.0.1:' + server.address().port + '/?token=pet'
  const settings = await (await fetch(stateUrl)).json()
  assert.equal(settings.wakeRecognizer, 'whisper')
  assert.equal(settings.followupRecognizer, 'sensevoice')
  const data = new Int16Array(16000).fill(340)
  const config = { ...settings, stateUrl }
  const request = (patch = {}, waiting = false) =>
    speech.recognize(data, new AbortController().signal, { ...config, ...patch }, waiting)
  assert.equal(await request(), '今天几号了')
  assert.deepEqual(calls[0], speech.wav(data))
  await assert.rejects(request({ stateUrl: stateUrl + 'wrong' }))
  await assert.rejects(request({ stateUrl: 'https://example.org/' }), /Local DSH/)
  await assert.rejects(request({ wakeRecognizer: 'sensevoice' }, true))
  await assert.rejects(request({ followupRecognizer: 'cloud' }))
  info.location = 'cloud'
  assert.equal(availableRecognizers(registry).sensevoice, false)
  await assert.rejects(request())
  info.location = 'host-local'
  await service.updateSettings({ voiceModel: 'off' })
  await assert.rejects(request())
  assert.equal(calls.length, 1)
})

test('remote speech pins provider and stage, requires consent and never redirects stale audio', async t => {
  const { availableRecognizers } = await import('../lib/recognition.mjs')
  const { default: speech } = await import('../desktop/recognition.cjs')
  const info = { id: 'deepseek-asr', name: 'DeepSeek', location: 'cloud', languages: ['auto'] }
  const key = 'cloud:deepseek-asr'
  let phase = 'ready'
  let active = info
  const calls = []
  const registry = {
    snapshot: () => ({ providers: [
      { ...info, preparation: { phase }, privateCredential: 'never expose' },
      { id: 'other', name: 'Other ASR', location: 'cloud', languages: ['zh'],
        preparation: { phase: 'unavailable', reason: 'sign-in-required' } },
    ] }),
    resolve: request => ({ ...request, provider: { info: active } }),
    async transcribe({ audio, providerId, language }, signal) {
      assert.equal(providerId, 'deepseek-asr')
      assert.equal(language, 'auto')
      assert.equal(signal.aborted, false)
      calls.push({ audio, signal })
      return { text: '问题' }
    },
  }
  const { service, options } = await fixture(t, {
    speechRegistry: () => registry, availableRecognizers: () => availableRecognizers(registry),
  })
  assert.deepEqual((await service.getStateSnapshot()).recognizers.remote, [
    { key, name: 'DeepSeek', ready: true, needsLogin: false },
    { key: 'cloud:other', name: 'Other ASR', ready: false, needsLogin: true },
  ])
  await service.updateSettings({ voiceModel: 'default', petDisplay: 'desktop' })
  const followup = { followupRecognizer: key }
  const wake = { wakeRecognizer: key }
  await assert.rejects(service.updateSettings(followup), /确认/)
  await assert.rejects(service.updateSettings(followup, wake), /确认/)
  for (const id of ['cloud:other', 'cloud:missing', 'cloud:bad\nheader', 'dsh:demo/chat']) {
    const patch = { wakeRecognizer: id }
    await assert.rejects(service.updateSettings(patch, patch))
  }
  await service.updateSettings(followup, followup)
  const server = createServer(makeDesktopStateHandler(service, { token: 'pet' }))
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const stateUrl = 'http://127.0.0.1:' + server.address().port + '/?token=pet'
  const config = { stateUrl, ...wake, ...followup }
  const data = new Int16Array(32000).fill(42)
  const request = (waiting, overrides = {}) => speech.recognize(data, new AbortController().signal,
    { ...config, ...overrides }, waiting)
  await assert.rejects(request(true))
  await assert.rejects(request(false, { followupRecognizer: 'sensevoice' }))
  assert.equal(calls.length, 0)
  assert.equal(await request(false), '问题')
  assert.deepEqual(calls[0].audio, speech.wav(data))
  phase = 'unavailable'
  await assert.rejects(request(false))
  phase = 'ready'
  active = { ...info, id: 'other' }
  await assert.rejects(request(false))
  active = { ...info, location: 'host-local' }
  await assert.rejects(request(false))
  assert.equal(calls.length, 1)
  active = info
  await service.updateSettings(wake, wake)
  assert.equal(calls[0].signal.aborted, true)
  assert.equal(await request(true), '问题')
  await service.dispose()
  const restored = new ExplorerService(options)
  t.after(() => restored.dispose())
  assert.equal((await restored.getPetSnapshot()).wakeRecognizer, key)
  assert.equal((await restored.getPetSnapshot()).followupRecognizer, key)
})

test('wake word and Apple vocabulary persist without exposing private terms to chat tools or other engines', async t => {
  const { service, options } = await fixture(t)
  assert.equal(service.getSettings().wakeWord, 'DeepSeek')
  assert.equal(service.getSettings().voiceShortcut, 'Fn')
  for (const voiceShortcut of ['A', 'Shift+T', 'Command+', 'Fn+K', 'F20', 'Control+Control+X', null]) {
    await assert.rejects(service.updateSettings({ voiceShortcut }))
  }
  await service.updateSettings({ voiceShortcut: 'Command+Shift+K' })
  for (const wakeWord of ['', '   ', '.*', 'a'.repeat(25), 'hi\nthere', 23]) {
    await assert.rejects(service.updateSettings({ wakeWord }))
  }
  for (const wakeAppleHints of ['oops', [true], ['x'.repeat(65)], Array.from({ length: 51 }, (_, i) => String(i))]) {
    await assert.rejects(service.updateSettings({ wakeAppleHints }))
  }
  await service.updateSettings({ wakeWord: ' 知鲸 ', wakeRecognizer: 'apple',
    wakeAppleHints: ['  大肥鱼  ', 'DSH', 'dsh', ''], followupAppleHints: ['火山方舟'] })
  const { makeTool } = await import('../index.js')
  const status = await makeTool(service).execute({ action: 'status' })
  assert.equal(status.ok, true)
  assert.equal(status.settings.wakeAppleHints, undefined)
  assert.equal(status.settings.followupAppleHints, undefined)
  assert.equal(status.settings.wakeWord, undefined)
  const server = createServer(makeDesktopStateHandler(service, { token: 'pet' }))
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const get = async () => (await fetch('http://127.0.0.1:' + server.address().port + '/?token=pet')).json()
  const first = await get()
  assert.equal(first.wakeWord, '知鲸')
  assert.equal(first.voiceShortcut, 'Command+Shift+K')
  assert.deepEqual(first.wakeAppleHints, ['大肥鱼', 'DSH'])
  assert.equal(first.followupAppleHints, undefined)
  await service.updateSettings({ wakeRecognizer: 'whisper', followupRecognizer: 'apple' })
  assert.equal((await get()).wakeAppleHints, undefined)
  assert.deepEqual((await get()).followupAppleHints, ['火山方舟'])
  await service.dispose()
  const restored = new ExplorerService(options)
  t.after(() => restored.dispose())
  await restored.ready
  assert.equal(restored.getSettings().wakeWord, '知鲸')
  assert.equal(restored.getSettings().voiceShortcut, 'Command+Shift+K')
  assert.equal((await restored.updateSettings({ voiceShortcut: 'off' })).voiceShortcut, 'off')
  assert.deepEqual(restored.getSettings().wakeAppleHints, ['大肥鱼', 'DSH'])
  assert.deepEqual((await restored.updateSettings({ followupAppleHints: [] })).followupAppleHints, [])
})

test('settings overview resolves the current default independently of pinned distillation without fetching a catalog', async t => {
  let selected = 'chat-a'
  let lookups = 0
  const { service } = await fixture(t, {
    llm: () => ({ isModelInCatalog: () => true, listProviders() { assert.fail('unnecessary catalog request') } }),
    selection: () => {
      lookups++
      return { provider: 'example', model: selected, apiKey: 'not-for-the-ui' }
    },
  })
  await service.updateSettings({ distillModel: local, desktopModel: 'default', voiceModel: 'default' })
  const before = lookups
  const snapshot = await service.getStateSnapshot()
  assert.equal(lookups, before + 1)
  assert.equal(snapshot.model.provider, 'local')
  assert.deepEqual(snapshot.defaultModel, { kind: 'default', provider: 'example', model: 'chat-a', available: true, error: '' })
  selected = 'chat-b'
  assert.equal((await service.getStateSnapshot()).defaultModel.model, 'chat-b')
  await service.updateSettings({ desktopModel: 'off', voiceModel: 'off' })
  assert.equal((await service.getStateSnapshot()).defaultModel, undefined)
})

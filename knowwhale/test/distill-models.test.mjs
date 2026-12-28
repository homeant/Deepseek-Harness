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
        const steps = ['chase', 'map', 'jump'].map(action => ({ action, line: '嘿！' }))
        const text = req.maxTokens === 1800 ? output : req.maxTokens === 192 ? '{"reply":"嗨"}'
          : JSON.stringify({ steps: req.maxTokens === 128 ? steps.slice(0, 1) : steps })
        yield { type: 'text-delta', text }
      } }
    },
  }
  const data = await fixture(t, { llm: () => llm, selection: () => ({ provider: 'cloud', model: 'org/a' }) })
  return { ...data, calls, providers }
}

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

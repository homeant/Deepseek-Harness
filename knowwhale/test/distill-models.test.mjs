import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { ExplorerService } from '../lib/explorer.mjs'
import { callLocal, parseModelKey } from '../lib/distill-models.mjs'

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

test('manual distillation uses the saved endpoint only, even after restart', async t => {
  const calls = []
  const { service, options } = await fixture(t, {
    llm: () => assert.fail('本机模式不应访问 DSH'),
    selection: () => assert.fail('不应获取默认模型'),
    localJson: async (port, route, body) => {
      calls.push([port, route])
      const model = port === 8080 ? 'qwen3.5-27b' : 'qwen3.5-27b-uncensored-q5'
      if (route === '/v1/models') {
        assert.equal(body, null)
        return { data: [{ id: model }] }
      }
      assert.equal(body.model, model)
      assert.equal(body.chat_template_kwargs.enable_thinking, false)
      assert.equal(body.response_format.type, 'json_object')
      assert.match(body.messages[1].content, /8条作品/)
      return { model, choices: [{ message: { content: output } }] }
    },
  })
  assert.equal(service.getSettings().distillModel, 'default')
  await service.updateSettings({ distillModel: 'q4' })
  await service.explore({ trigger: 'auto' })
  await service.distill({ ai: false })
  assert.equal(calls.length, 0)
  for (const [key, port] of [['q4', 8080], ['q5', 8081]]) {
    await service.updateSettings({ distillModel: key })
    assert.equal((await service.checkDistillModel()).port, port)
    assert.equal((await service.getStateSnapshot()).model.port, port)
    const r = await service.distill({ ai: true, expectedModel: key })
    assert.equal(r.aiError, '')
    assert.deepEqual(r.run.model, r.ai.model)
    assert.deepEqual(calls.splice(0), [[port, '/v1/models'], [port, '/v1/models'], [port, '/v1/chat/completions']])
  }
  await service.updateSettings({ intervalMin: 30 })
  const reopened = new ExplorerService(options)
  await reopened.ready
  assert.equal(reopened.getSettings().distillModel, 'q5')
  assert.equal((await reopened.getStateSnapshot()).model.port, 8081)
  await reopened.dispose()
})

test('wrong port identity, stale selection and invalid keys never fall back to a provider', async t => {
  let cloud = 0
  let sent = 0
  const { service } = await fixture(t, {
    llm: () => { cloud++; return {} },
    localJson: async (_port, _path, body) => {
      if (body) sent++
      return { data: [{ id: 'wrong-model' }] }
    },
  })
  await service.updateSettings({ distillModel: 'q5' })
  for (const key of ['http://localhost', 'constructor', 8080, null, {}, 'dsh:no-model']) {
    assert.equal(parseModelKey(key), null)
    await assert.rejects(service.updateSettings({ distillModel: key }), /无效/)
  }
  await service.explore()
  await assert.rejects(service.distill({ ai: true, expectedModel: 'default' }), /已更改/)
  await assert.rejects(service.checkDistillModel(), /8081/)
  const r = await service.distill({ ai: true })
  assert.match(r.aiError, /8081/)
  assert.equal(r.ai, null)
  assert.ok(r.memoriesTouched > 0)
  assert.equal(sent, 0)
  assert.equal(cloud, 0)
  await assert.rejects(callLocal('q4', '', '', null, async () => { throw new Error('offline') }), /offline/)
})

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
  const list = await service.distillCatalog()
  assert.equal(list.failed, 1)
  assert.deepEqual(list.choices, [{ provider: 'test', key: 'dsh:test/org/another', model: 'org/another', name: 'Other' }])
  await assert.rejects(service.updateSettings({ distillModel: 'dsh:test/bogus' }), /模型列表/)
  for (const distillModel of ['dsh:test/org/another', 'default']) {
    await service.updateSettings({ distillModel })
    const r = await service.distill({ ai: true })
    assert.equal(r.aiError, '')
  }
  assert.deepEqual(calls, [['test', 'org/another'], ['default-provider', 'chat']])
})

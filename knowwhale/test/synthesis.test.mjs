import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ExplorerService } from '../lib/explorer.mjs'
import { outputModels, playOutput, selectedOutput, validOutput } from '../lib/synthesis.mjs'

const cloud = 'dsh:cloud:deepseek-tts:stella'
function fixture() {
  const info = {
    id: 'deepseek-tts', name: 'DeepSeek', location: 'cloud', voice: 'tide', voices: ['stella', 'tide'],
    availability: { phase: 'ready' }, audio: { encoding: 'pcm-s16le', sampleRate: 24000 },
  }
  const calls = []
  const registry = {
    snapshot: () => ({ selected: info.id, providers: [info] }),
    resolve: request => ({ ...request, provider: { info } }),
    async *synthesize(spec, signal) {
      calls.push({ text: spec.text, voice: spec.voice, signal })
      yield new Uint8Array([2, 3])
    },
  }
  return { info, registry, calls }
}

test('only the selected DSH service can speak, and changing its location fails closed', async () => {
  const { info, registry, calls } = fixture()
  const model = selectedOutput(outputModels(registry, [], true), cloud)
  assert.equal(model.preferred, 'dsh:cloud:deepseek-tts:tide')
  const signal = new AbortController().signal
  const player = { async playPcm(source, received, rate) {
    assert.equal(received, signal)
    assert.equal(rate, 24000)
    const bytes = []
    for await (const chunk of source) bytes.push(...chunk)
    assert.deepEqual(bytes, [2, 3])
  } }
  await playOutput(registry, cloud, '我在。', signal, model, player)
  assert.deepEqual(calls, [{ text: '我在。', voice: 'stella', signal }])
  info.availability = { phase: 'unavailable', reason: 'sign-in-required' }
  assert.equal(selectedOutput(outputModels(registry, [], true), cloud), undefined)
  info.location = 'host-local'
  await assert.rejects(playOutput(registry, cloud, '未发送', signal, model, player), /changed/)
  await assert.rejects(playOutput(registry, cloud, '已取消', AbortSignal.abort(), model, player))
  assert.equal(calls.length, 1)
})

test('settings ignore unconfigured legacy voices, require cloud consent and stay synced with the menu', async t => {
  const dataDir = await mkdtemp(join(tmpdir(), 'kw-output-'))
  const { registry, calls } = fixture()
  const open = async () => {
    const service = new ExplorerService({ dataDir, desktop: { userDataDir: dataDir }, scheduler: false })
    service.outputModels = () => outputModels(registry, [], true)
    await service.ready
    return service
  }
  t.after(() => rm(dataDir, { recursive: true, force: true }))
  await writeFile(join(dataDir, 'desktop-pet-speaker.json'), '"qwen:dafeiyu"')
  const service = await open()
  assert.equal(service.getSettings().speechOutput, '')
  assert.equal(validOutput('qwen:dafeiyu'), false)
  await service.updateSettings({ petDisplay: 'desktop', voiceModel: 'default' })
  await assert.rejects(service.updateSettings({ speechOutput: cloud }), /确认/)
  await assert.rejects(service.desktopTurn({ purpose: 'speaker', expectedModel: '', id: cloud }))
  await service.updateSettings({ speechOutput: cloud }, { speechOutput: cloud })
  await assert.rejects(service.desktopTurn({ purpose: 'synthesize', expectedModel: '', text: '旧请求' }))
  await service.desktopTurn({ purpose: 'speaker', expectedModel: cloud, id: 'dsh:cloud:deepseek-tts:tide' })
  await assert.rejects(service.speakOutput(cloud, '未发送'))
  await assert.rejects(service.updateSettings({ speechOutput: 'unknown' }))
  assert.equal(service.getSettings().voiceModel, 'default')
  assert.deepEqual(calls, [])
  await service.dispose()
  const reopened = await open()
  assert.equal(reopened.getSettings().speechOutput, 'dsh:cloud:deepseek-tts:tide')
  await reopened.dispose()
})

test('desktop menu keeps model and voice choices separate and uses the selection at menu-open time', async () => {
  const { outputMenu, outputSelection } = await import('../desktop/output-menu.cjs')
  const profiles = [
    { id: 'local:' + 'a'.repeat(24), name: 'Qwen3-TTS-12Hz-1.7B-Base-4bit', voices: ['知鲸'] },
    { id: 'local:' + 'b'.repeat(24), name: 'Qwen3-TTS-12Hz-1.7B-CustomVoice-4bit', voices: ['Serena', 'Vivian'] },
    { id: 'provider:' + 'c'.repeat(24), name: 'Example', remote: true, host: 'example.org', voices: ['云端'] },
    { id: 'local:' + 'd'.repeat(24), name: 'Empty', voices: [] },
  ]
  for (const item of profiles) {
    item.ready = true
    item.voices = item.voices.map((label, index) => ({ label, id: item.id + ':' + index }))
  }
  const selected = profiles[0].voices[0].id
  const actions = []
  const [models, voices] = outputMenu(outputSelection(profiles, selected), (...args) => actions.push(args))
  assert.match(models.label, /语音输出模型.*Qwen3-TTS Base/)
  assert.deepEqual(voices.submenu.map(item => item.label), ['知鲸'])
  assert.ok(voices.submenu[0].checked)
  assert.equal(models.submenu.filter(item => item.checked).length, 1)
  assert.equal(models.submenu.find(item => item.label.includes('Empty')).enabled, false)
  assert.match(models.submenu.at(-1).label, /远程.*example.org/)
  models.submenu[0].click()
  voices.submenu[0].click()
  models.submenu[1].click()
  assert.deepEqual(actions, [['outputModel', selected, profiles[1]]])
  const next = profiles[1].voices[1].id
  const [, newVoices] = outputMenu(outputSelection(profiles, next), (...args) => actions.push(args))
  assert.deepEqual(newVoices.submenu.map(item => item.label), ['Serena', 'Vivian'])
  newVoices.submenu[0].click()
  assert.deepEqual(actions.at(-1), ['speaker', next, profiles[1].voices[0]])
  assert.ok(outputMenu(outputSelection()).every(item => !item.enabled))
})

test('desktop model changes require remote consent, reject stale clicks and cannot cross models via voice selection', async t => {
  const dataDir = await mkdtemp(join(tmpdir(), 'kw-output-'))
  const { registry, calls } = fixture()
  const service = new ExplorerService({ dataDir, scheduler: false })
  await service.ready
  t.after(async () => { await service.dispose(); await rm(dataDir, { recursive: true, force: true }) })
  const localId = 'local:' + 'a'.repeat(24)
  const local = { id: localId, name: 'Local', voices: [{ id: localId + ':first' }, { id: localId + ':second' }] }
  service.outputModels = () => outputModels(registry, [local], true)
  await service.updateSettings({ petDisplay: 'desktop', voiceModel: 'default' })
  const choose = (expectedModel, id, confirmedModel) => service.desktopTurn({ purpose: 'outputModel', expectedModel, id, confirmedModel })
  const first = await choose('', localId)
  assert.equal(first, local.voices[0].id)
  const remote = 'dsh:cloud:deepseek-tts'
  await assert.rejects(choose(first, remote), /确认/)
  await assert.rejects(choose(first, remote, localId), /确认/)
  assert.equal(service.getSettings().speechOutput, first)
  const tide = await choose(first, remote, remote)
  assert.equal(tide, remote + ':tide')
  await assert.rejects(choose(first, localId), /刷新/)
  await assert.rejects(service.desktopTurn({ purpose: 'speaker', expectedModel: tide, id: first }), /当前模型/)
  assert.equal(service.getSettings().speechOutput, tide)
  await service.desktopTurn({ purpose: 'speaker', expectedModel: tide, id: cloud })
  assert.equal(await choose(cloud, remote), cloud)
  assert.equal(await choose(cloud, localId), first)
  assert.equal(service.getSettings().voiceModel, 'default')
  assert.deepEqual(calls, [])
})

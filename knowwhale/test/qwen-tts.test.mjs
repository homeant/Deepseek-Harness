import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ExplorerService } from '../lib/explorer.mjs'
import { discoverOutputs, localUrl, openAudio, outputModels } from '../lib/synthesis.mjs'

async function fixture(t) {
  const voices = ['knowwhale']
  const requests = []
  const base = { id: 'Qwen3-Base', voices, voice_upload: true }
  const server = createServer(async (req, res) => {
    if (req.url === '/v1/models') return res.end(JSON.stringify({ data: [
      base, { id: 'Qwen3-CustomVoice', voices: ['serena', 'vivian'] },
    ] }))
    let body = ''
    for await (const data of req) body += data
    requests.push(JSON.parse(body))
    if (req.url === '/v1/audio/voices') {
      voices.push('ref_demo')
      return res.end(JSON.stringify({ id: 'ref_demo' }))
    }
    if (req.url === '/v1/audio/speech' && requests.at(-1).input !== 'redirect') {
      res.writeHead(200, { 'content-type': 'audio/pcm', 'x-sample-rate': '24000' })
      return res.end(Buffer.from([0, 0, 1, 1]))
    }
    res.writeHead(302, { location: '/v1/models' })
    res.end()
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const address = 'http://127.0.0.1:' + server.address().port
  const dataDir = await mkdtemp(join(tmpdir(), 'kw-tts-'))
  t.after(async () => {
    server.close()
    await rm(dataDir, { recursive: true, force: true })
  })
  const open = async () => {
    const service = new ExplorerService({ dataDir, scheduler: false })
    await service.ready
    service.outputModels = () => outputModels(null, service.state.outputProfiles, true)
    return service
  }
  return { address, open, base, requests }
}

test('local speech is opt-in and only accepts loopback API addresses without credentials', () => {
  assert.equal(localUrl('http://localhost:8083/v1/audio/speech'), 'http://127.0.0.1:8083/v1')
  for (const address of ['http://example.org', 'file:///tmp/file', 'http://user:pass@localhost:123', 'http://localhost/v1?k=key']) {
    assert.throws(() => localUrl(address))
  }
  assert.deepEqual(outputModels(null), [])
})

test('speech uses the saved endpoint, model and voice, without reference data or redirects', async t => {
  const { address, requests } = await fixture(t)
  const [base, preset] = await discoverOutputs(address)
  for (const model of [base, preset]) {
    const { rate, source } = await openAudio(model, model.voices[0].id, '我在。', AbortSignal.timeout(2000))
    assert.equal(rate, 24000)
    for await (const chunk of source) assert.deepEqual([...chunk], [0, 0, 1, 1])
  }
  assert.deepEqual(requests, [
    { model: 'Qwen3-Base', voice: 'knowwhale', input: '我在。', response_format: 'pcm' },
    { model: 'Qwen3-CustomVoice', voice: 'serena', input: '我在。', response_format: 'pcm' },
  ])
  await assert.rejects(openAudio(base, preset.voices[0].id, 'wrong voice'))
  await assert.rejects(openAudio(base, base.voices[0].id, 'redirect'))
})

test('model lookup alone never adds a model, and upload requires the selected service to still support it', async t => {
  const { address, open, base, requests } = await fixture(t)
  const service = await open()
  const configure = (action, args) => service.configureOutput(action, { address, ...args })
  assert.equal(service.getSettings().speechOutput, '')
  assert.deepEqual((await configure('listOutputs')).models, ['Qwen3-Base', 'Qwen3-CustomVoice'])
  assert.deepEqual(service.outputModels(), [])
  await assert.rejects(configure('addOutput', { model: 'wrong model' }))
  await configure('addOutput', { model: 'Qwen3-CustomVoice' })
  const upload = { audio: 'YXVkaW8=', name: '自定义', transcript: '测试文字' }
  await assert.rejects(configure('uploadVoice', { ...upload, id: service.outputModels()[0].id }))
  await configure('addOutput', { model: base.id })
  const id = service.outputModels()[1].id
  base.voice_upload = false
  await assert.rejects(configure('uploadVoice', { ...upload, id }))
  assert.equal(requests.length, 0)
  base.voice_upload = true
  await configure('uploadVoice', { ...upload, id })
  assert.deepEqual(requests, [{ ...upload, model: base.id }])
  assert.equal(service.getSettings().speechOutput, id + ':ref_demo')
  assert.doesNotMatch(JSON.stringify(service.state), /YXVkaW8=|测试文字/)
  await service.dispose()
  const saved = await open()
  assert.equal(saved.getSettings().speechOutput, id + ':ref_demo')
  await saved.configureOutput('removeOutput', { id })
  assert.equal(saved.getSettings().speechOutput, '')
  assert.equal(saved.outputModels().length, 1)
  await saved.dispose()
})

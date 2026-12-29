import test from 'node:test'
import assert from 'node:assert/strict'
import https from 'node:https'
import { Readable, Writable } from 'node:stream'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ExplorerService } from '../lib/explorer.mjs'
import { openAudio, outputModels, validOutput } from '../lib/synthesis.mjs'
import { providerUrl, ttsProviders } from '../lib/tts-providers.mjs'

const address = 'https://example.org/tts/v1'
const options = { source: 'provider', address, confirmedAddress: address, model: 'model-one', voiceIds: 'speaker:1, speaker:2' }

async function fixture(t) {
  const records = new Map()
  const profile = { baseURL: address, apiKeyEnv: 'EXAMPLE_KEY' }
  const services = {
    llm: {
      listProviders: () => [{ id: 'example' }],
      listConfigurableProviders: () => [
        { provider: 'example', displayName: 'Example', settingsNs: 'test', settingsPath: ['example'] },
      ],
    },
    credentials: {
      modifyRecord: async (id, mutate) => records.set(id, await mutate(records.get(id))),
      readRecord: async id => records.get(id),
      deleteRecord: async id => records.delete(id),
      resolve: async ref => ref === 'EXAMPLE_KEY' ? { value: 'managed-secret' } : undefined,
    },
    settings: { describe: opts => {
      assert.equal(opts.redactSecrets, true)
      return [{ ns: 'test', value: { example: profile } }]
    } },
  }
  const store = ttsProviders({ get: id => services[id] })
  const dataDir = await mkdtemp(join(tmpdir(), 'knowwhale-tts-'))
  const service = new ExplorerService({ dataDir, services: { ttsProviders: store }, scheduler: false })
  await service.ready
  t.after(async () => { await service.dispose(); await rm(dataDir, { recursive: true, force: true }) })
  return { service, store, profile, records, dataDir }
}

test('manual HTTPS output binds the credential to the model and does not copy secrets into settings or to the pet', async t => {
  const { service, store, records, dataDir } = await fixture(t)
  for (const bad of ['http://example.org', 'https://localhost', 'https://127.0.0.1:443', 'https://me:token@example.org', 'https://example.org?token=abc']) {
    assert.throws(() => providerUrl(bad))
  }
  assert.equal(providerUrl('https://example.org/v1/audio/speech'), 'https://example.org/v1')
  const params = { ...options, apiKey: 'manual-secret' }
  await assert.rejects(service.configureOutput('addOutput', { ...params, confirmedAddress: null }))
  assert.equal(records.size, 0)
  await service.configureOutput('addOutput', params)
  const [model] = service.outputModels()
  const id = service.getSettings().speechOutput
  assert.ok(validOutput(id))
  assert.ok(model.remote)
  assert.equal(model.voices.length, 2)
  assert.equal(records.size, 1)
  assert.doesNotMatch(await readFile(join(dataDir, 'state.json'), 'utf8'), /manual-secret/)
  assert.doesNotMatch(JSON.stringify(await service.getStateSnapshot()), /manual-secret/)
  await assert.rejects(store.resolve({ ...model, address: 'https://other.example.org' }))
  const request = t.mock.method(https, 'request', (url, init, respond) => {
    assert.equal(url, address + '/audio/speech')
    assert.equal(init.method, 'POST')
    assert.equal(init.headers.Authorization, 'Bearer manual-secret')
    return new Writable({ write(chunk, encoding, done) {
      assert.equal(init.headers['content-length'], chunk.length)
      assert.deepEqual(JSON.parse(chunk), { model: 'model-one', voice: 'speaker:1', input: '你好', response_format: 'pcm' })
      respond(Object.assign(Readable.from([Buffer.from([1, 2])]), { statusCode: 200, headers: { 'content-type': 'audio/pcm' } }))
      done()
    } })
  })
  const audio = await openAudio(model, id, '你好', AbortSignal.timeout(2000), await store.resolve(model))
  assert.equal(request.mock.callCount(), 1)
  assert.equal(audio.rate, 24000)
  audio.source.destroy()
  await service.configureOutput('removeOutput', { id: model.id })
  assert.equal(records.size, 0)
})

test('DSH provider discovery pins the managed URL, keeps the key on the host and fails closed if the address changes', async t => {
  const { service, store, profile, records } = await fixture(t)
  assert.deepEqual(store.list(), [{ id: 'example', name: 'Example', address }])
  const params = { ...options, provider: 'example', voiceIds: '' }
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    calls.push(url)
    assert.equal(init.headers.Authorization, 'Bearer managed-secret')
    return Response.json({ data: [{ id: 'model-one', voices: ['A', 'B'], voice_upload: true }, { id: 'model-two' }] })
  })
  await assert.rejects(service.configureOutput('listOutputs', { ...params, address: 'https://other.example.org' }))
  assert.equal(calls.length, 0)
  const list = await service.configureOutput('listOutputs', params)
  assert.deepEqual(list.models, ['model-one', 'model-two'])
  assert.deepEqual(list.uploads, [true, false])
  assert.equal(service.getSettings().speechOutput, '')
  await service.configureOutput('addOutput', params)
  const [model] = outputModels(null, service.state.outputProfiles, true)
  assert.ok(model.upload)
  assert.equal(records.size, 0)
  assert.deepEqual(calls, [address + '/models', address + '/models'])
  assert.equal(await store.resolve(model), 'managed-secret')
  await assert.rejects(service.configureOutput('uploadVoice', { id: model.id }), /确认/)
  profile.baseURL = 'https://different.example.org/v1'
  await assert.rejects(store.resolve(model))
  assert.equal(calls.length, 2)
})

test('manually entered voices survive a separately confirmed provider upload', async t => {
  const { service } = await fixture(t)
  let uploaded = false
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(init.headers.Authorization, 'Bearer managed-secret')
    if (url === address + '/audio/voices') {
      assert.equal(JSON.parse(init.body).audio, 'audio-sample')
      uploaded = true
      return Response.json({ id: 'new' })
    }
    assert.equal(url, address + '/models')
    return Response.json({ data: [{ id: options.model, voices: uploaded ? ['new'] : [], voice_upload: true }] })
  })
  await service.configureOutput('addOutput', { ...options, provider: 'example', checkUpload: true })
  const [model] = service.state.outputProfiles
  assert.ok(model.upload)
  const request = { id: model.id, name: 'test', audio: 'audio-sample', transcript: 'hello' }
  await assert.rejects(service.configureOutput('uploadVoice', request), /确认/)
  assert.equal(uploaded, false)
  await service.configureOutput('uploadVoice', { ...request, confirmedAddress: address })
  assert.equal(uploaded, true)
  const [updated] = service.state.outputProfiles
  assert.deepEqual(updated.voices.map(v => v.value), ['speaker:1', 'speaker:2', 'new'])
  assert.equal(service.getSettings().speechOutput, updated.voices[2].id)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'

const bundle = '@deepseek-ai/dsh-experimental-voice-input-bundle'
const script = new vm.Script(readFileSync(new URL('../client.js', import.meta.url), 'utf8'))

// Load the real main panel's injected actions without mounting the desktop or
// touching the user's DSH profile.
function fixture(overrides = {}) {
  let inspect, inspectOutput
  const calls = []
  const pkg = { name: bundle, official: true, availability: 'installation', enabled: false, ...overrides }
  const apply = (...args) => {
    calls.push(args)
    return { ok: true, value: { application: 'applied' } }
  }
  const manager = {
    listBundles: () => ({ ok: true, value: [pkg] }),
    setBundleEnabled: (...args) => apply('enable', ...args),
    setPluginEnabled: (...args) => apply('row', ...args),
    installBundle: (...args) => apply('install', ...args),
    listPlugins: () => ({ ok: true, value: [] }),
  }
  const remote = { pluginManager: manager }
  const ctx = {
    get: key => key === 'remote' ? remote : null,
    effect: f => f(),
    locale: { register() {}, bind: () => key => key },
    slots: { inject: (_, f) => f(), register: opts => {
      if (opts.name === 'main') ({ speechSetup: inspect, outputSetup: inspectOutput } = opts.inject())
    } },
  }
  script.runInNewContext({ window: { __ModuleLoader__: { load: ({ factory }) => factory(() => ({})).apply(ctx) } } })
  return { inspect, inspectOutput, remote, manager, pkg, calls }
}

test('an installed but inactive voice bundle starts only after an explicit Start click', async () => {
  const { inspect, manager, calls } = fixture()
  assert.equal((await inspect()).status, 'start')
  assert.equal((await inspect('install')).status, 'start')
  assert.deepEqual(calls, [])
  assert.equal((await inspect('start')).status, 'starting')
  assert.deepEqual(calls, [['enable', bundle, true]])
  manager.setBundleEnabled = () => ({ ok: true, value: { application: 'restart-required' } })
  assert.equal((await inspect('start')).status, 'restart')
  manager.setBundleEnabled = () => ({ ok: false })
  await assert.rejects(inspect('start'))
})

test('install is limited to the target from the DSH official catalog and stale clicks cannot install', async () => {
  const target = { spec: bundle + '@1.0.0', version: '1.0.0' }
  const { inspect, pkg, calls } = fixture({ availability: 'missing', installTarget: target })
  assert.equal((await inspect('start')).status, 'install')
  assert.deepEqual(calls, [])
  assert.equal((await inspect('install')).status, 'starting')
  assert.equal(calls[0][1], target.spec)
  assert.equal(calls[0][2].enabled, true)
  assert.equal(calls[0][2].expected.name, bundle)
  assert.equal(calls[0][2].expected.version, target.version)
  pkg.official = false
  assert.equal((await inspect('install')).status, 'manage')
  assert.equal(calls.length, 1)
})

test('individual disabled components are started using the voice bundle entry, never a different plugin', async () => {
  const { inspect, manager, calls } = fixture({ enabled: true, rows: [
    { rowId: 'other', entryId: 'ignore' }, { rowId: 'speech-to-text-sensevoice', entryId: 'voice-row' },
  ] })
  manager.listPlugins = () => ({ ok: true, value: [
    { entryId: 'ignore', enabled: false }, { entryId: 'voice-row', enabled: false },
  ] })
  assert.equal((await inspect()).status, 'component')
  await inspect('component')
  assert.deepEqual(calls, [['row', 'voice-row', true]])
})

test('SenseVoice preparation reports progress, offers retry, and reuses standby models without downloading', async () => {
  const { inspect, remote, calls } = fixture({ enabled: true })
  const preparation = { phase: 'unprepared' }
  const provider = { id: 'sensevoice-local', location: 'host-local', name: 'SenseVoiceSmall (INT8)', preparation }
  remote.speech = {
    catalog: () => ({ ok: true, value: { providers: [provider] } }),
    prepare: id => { calls.push(id); return { ok: true } },
  }
  assert.equal((await inspect('start')).status, 'model')
  assert.equal(calls.length, 0)
  assert.equal((await inspect('model')).status, 'preparing')
  Object.assign(preparation, { phase: 'downloading', completedBytes: 10, totalBytes: 40 })
  assert.equal((await inspect('model')).progress, 25)
  preparation.phase = 'failed'
  assert.equal((await inspect()).status, 'retry')
  assert.equal((await inspect('retry')).status, 'preparing')
  for (const phase of ['standby', 'ready']) {
    preparation.phase = phase
    assert.equal((await inspect('model')).status, 'ready')
  }
  provider.location = 'cloud'
  preparation.phase = 'unprepared'
  assert.equal((await inspect('model')).status, 'manage')
  assert.deepEqual(calls, ['sensevoice-local', 'sensevoice-local'])
})

test('output setup only enables the official Read Aloud bundle on an explicit click', async () => {
  const name = '@deepseek-ai/dsh-read-aloud-bundle'
  const { inspectOutput, inspect, calls } = fixture({ name })
  assert.equal((await inspectOutput()).status, 'start')
  assert.equal((await inspect('start')).status, 'manage')
  assert.deepEqual(calls, [])
  assert.equal((await inspectOutput('start')).status, 'starting')
  assert.deepEqual(calls, [['enable', name, true]])
})

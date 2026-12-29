import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtemp, mkdir, rm, writeFile, readFile, stat } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { AlignmentSetup } from '../lib/alignment-setup.mjs'
import { download, hasModel, prepareModel } from '../lib/alignment-install.mjs'

async function touch(file) {
  await mkdir(dirname(file), { recursive: true })
  await writeFile(file, '', { mode: 0o700 })
}

async function fixture(t, supported = true) {
  const home = await mkdtemp(join(tmpdir(), 'kw-align-'))
  const calls = []
  const ops = {
    hasModel: dir => stat(join(dir, 'model.safetensors')).then(info => info.isFile(), () => false),
    async prepareModel(dir, root) {
      calls.push(root ? 'download' : 'check')
      if (root) await touch(join(dir, 'model.safetensors'))
      else if (!await this.hasModel(dir)) throw new Error('invalid')
    },
    async installRuntime(root) {
      calls.push('runtime')
      const python = join(root, 'venv/bin/python')
      await touch(python)
      return python
    },
    async checkRuntime() { calls.push('test') },
    startAligner(python, dir, close) {
      calls.push('start')
      return { close() { calls.push('close'); close(false) } }
    },
  }
  const create = () => new AlignmentSetup(home, { home, supported, ops })
  const setup = create()
  t.after(async () => {
    await setup.dispose()
    await rm(home, { recursive: true, force: true })
  })
  return { setup, create, calls, home }
}

async function perform(setup, operation, directory) {
  await setup.action({ operation, directory })
  await setup.job?.done
  return setup.status()
}

test('status is passive, installation persists, disabling stops the worker and survives reload', async t => {
  const { setup, create, calls } = await fixture(t)
  await setup.load()
  assert.equal((await perform(setup, 'status')).state, 'missing')
  assert.equal(setup.warm(), undefined)
  assert.deepEqual(calls, [])
  const installed = await perform(setup, 'install', '/ignored')
  assert.equal(installed.dir, setup.managed)
  assert.equal(installed.state, 'standby')
  assert.equal(installed.verified, true)
  assert.deepEqual(calls, ['download', 'runtime', 'test'])
  const worker = setup.warm()
  assert.equal(setup.status().state, 'loading')
  assert.equal(worker, setup.warm())
  worker.ready = true
  assert.equal(setup.status().state, 'running')
  await perform(setup, 'disable')
  assert.equal(calls.at(-1), 'close')
  const next = create()
  await next.load()
  assert.equal(next.warm(), undefined)
  assert.equal((await perform(next, 'verify')).state, 'disabled')
  assert.equal((await perform(next, 'enable')).state, 'standby')
  assert.equal(next.runtime, setup.python)
  assert.equal(calls.filter(x => x === 'runtime').length, 1)
  await next.dispose()
})

test('legacy auto-detection, directory selection and failure recovery keep custom folders read-only', async t => {
  const { setup, calls, home } = await fixture(t)
  await touch(setup.ttsPython)
  await touch(join(setup.defaultDir, 'model.safetensors'))
  await setup.load()
  assert.equal(setup.status().state, 'standby')
  assert.deepEqual(calls, [])
  for (const directory of ['relative', '', '/bad\npath', 42]) {
    await assert.rejects(setup.action({ operation: 'select', directory }), { code: 'BAD_REQUEST' })
  }
  await touch(join(home, '中文 模型', 'model.safetensors'))
  const valid = await perform(setup, 'select', '~/中文 模型')
  assert.equal(valid.dir, join(home, '中文 模型'))
  assert.deepEqual(calls, ['check', 'test'])
  const before = await readFile(setup.file, 'utf8')
  assert.equal((await perform(setup, 'select', '~/wrong')).error, 'selection')
  assert.equal(await readFile(setup.file, 'utf8'), before)
  assert.equal(setup.dir, valid.dir)
  assert.equal(calls.includes('download'), false)
  await rm(join(valid.dir, 'model.safetensors'))
  assert.equal((await perform(setup, 'status')).state, 'missing')
  assert.equal(setup.warm(), undefined)
})

test('cancel stops the single active job, without saving changes, and permits retry', async t => {
  const { setup, calls } = await fixture(t)
  await setup.load()
  const prepare = setup.ops.prepareModel
  const entered = Promise.withResolvers()
  setup.ops.prepareModel = async (dir, root, signal, report) => {
    report('download', 42)
    entered.resolve()
    await new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason)))
  }
  await setup.action({ operation: 'install' })
  await entered.promise
  const job = setup.job
  assert.equal((await setup.action({ operation: 'install' })).progress.bytes, 42)
  assert.equal(setup.job, job)
  await perform(setup, 'cancel')
  await assert.rejects(stat(setup.file), { code: 'ENOENT' })
  assert.deepEqual(calls, [])
  setup.ops.prepareModel = prepare
  assert.equal((await perform(setup, 'install')).verified, true)
})

test('failed validation never activates a new managed model, even after restart', async t => {
  const { setup, create } = await fixture(t)
  await touch(setup.ttsPython)
  await setup.load()
  setup.ops.checkRuntime = async () => { throw new Error('failed') }
  assert.equal((await perform(setup, 'install')).error, 'runtime')
  const next = create()
  await next.load()
  assert.equal(next.status().enabled, false)
  assert.equal(next.warm(), undefined)
  await next.dispose()
})

test('unsupported hosts do not run installers', async t => {
  const { setup, calls } = await fixture(t, false)
  await setup.load()
  assert.equal((await perform(setup, 'install')).state, 'unsupported')
  assert.deepEqual(calls, [])
})

test('rejects incomplete local models, wrong checksums and oversized downloads', async t => {
  const { home } = await fixture(t)
  const { signal } = new AbortController()
  assert.equal(await hasModel(home), false)
  await assert.rejects(prepareModel(home, null, signal, () => {}), /invalid/)
  const url = 'https://example.invalid/test'
  const request = async () => Object.defineProperty(new Response('abc'), 'url', { value: url })
  for (const size of [2, 3, 4]) {
    await assert.rejects(download(url, join(home, String(size)), size, 'wrong', signal, () => {}, request), /integrity/)
  }
})

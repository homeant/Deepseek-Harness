import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdtemp, mkdir, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { migrateDirectory, migrateReference } from '../lib/migration.mjs'

async function sandbox(t) {
  const home = await mkdtemp(join(tmpdir(), 'knowwhale-migration-'))
  t.after(() => rm(home, { recursive: true, force: true }))
  return home
}

test('default storage upgrades once and preserves workspace links, evidence, IDs and notes', async t => {
  const home = await sandbox(t)
  const old = join(home, '.dsh', 'dafeiyu-explorer')
  const dir = join(home, '.dsh', 'knowwhale')
  const root = join(old, 'imports')
  const source = join(root, 'a.md')
  const slug = 'local-' + 'a'.repeat(48)
  const skill = join('skills', slug, 'SKILL.md')
  await mkdir(join(old, 'skills', slug), { recursive: true })
  await mkdir(root)
  await writeFile(source, 'original')
  await writeFile(join(old, 'state.json'), JSON.stringify({
    settings: { wakeWord: '鲸鱼', petDisplay: 'off' },
    roots: [{ path: root, id: 'vault' }, { path: old + '-other', id: 'untouched' }],
    memories: [{ summary: source, sources: [{ path: source }] }],
    skills: [{ slug, sources: [{ path: source }] }],
  }))
  await writeFile(join(old, skill), '---\nname: dafeiyu-' + slug + '\nmetadata:\n  source: "dafeiyu-explorer"\n---\nmanual edits\n' + source)
  await writeFile(join(old, 'MEMORY.md'), source)
  const init = () => promisify(execFile)(process.execPath, ['--input-type=module', '-e', `
    import { ExplorerService } from '${new URL('../lib/explorer.mjs', import.meta.url).href}'
    const service = new ExplorerService({ scheduler: false })
    await service.ready
    await service.dispose()
  `], { env: { ...process.env, HOME: home, USERPROFILE: home } })
  await init()
  await init()
  assert.equal(await realpath(old), await realpath(dir))
  assert.equal(await readFile(source, 'utf8'), 'original')
  const state = JSON.parse(await readFile(join(dir, 'state.json'), 'utf8'))
  assert.equal(state.settings.wakeWord, '鲸鱼')
  assert.deepEqual(state.roots, [{ id: 'vault', path: join(dir, 'imports') }, { path: old + '-other', id: 'untouched' }])
  assert.equal(state.memories[0].summary, source)
  const updated = join(dir, 'imports', 'a.md')
  assert.equal(state.memories[0].sources[0].path, updated)
  assert.equal(state.skills[0].sources[0].path, updated)
  assert.equal(await readFile(join(dir, 'MEMORY.md'), 'utf8'), updated)
  assert.equal(await readFile(join(dir, skill), 'utf8'), '---\nname: knowwhale-' + slug + '\nmetadata:\n  source: "knowwhale"\n---\nmanual edits\n' + updated)
})

test('existing directories are never merged or overwritten', async t => {
  const home = await sandbox(t)
  const old = join(home, 'old')
  const dir = join(home, 'new')
  for (const folder of [old, dir]) {
    await mkdir(folder)
    await writeFile(join(folder, 'state.json'), folder)
  }
  assert.equal(await migrateDirectory(old, dir, true), false)
  for (const folder of [old, dir]) assert.equal(await readFile(join(folder, 'state.json'), 'utf8'), folder)
})

test('only an already configured built-in reference is renamed', () => {
  const state = { settings: { speechOutput: 'local:demo:dafeiyu' }, outputProfiles: [
    { id: 'local:demo', address: 'http://127.0.0.1:8083/v1', name: 'Qwen3-TTS-12Hz-1.7B-Base-4bit', voices: [
      { id: 'local:demo:dafeiyu' }, { id: 'local:demo:ref_user' },
    ] },
  ] }
  migrateReference(state)
  assert.equal(state.settings.speechOutput, 'local:demo:knowwhale')
  assert.deepEqual(state.outputProfiles[0].voices.map(voice => voice.id), ['local:demo:knowwhale', 'local:demo:ref_user'])
})

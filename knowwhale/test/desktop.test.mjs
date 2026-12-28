import test from 'node:test'
import assert from 'node:assert/strict'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

import { DesktopPetManager, resolveElectronBinary } from '../lib/desktop.mjs'
import { ExplorerService } from '../lib/explorer.mjs'

const pluginRoot = fileURLToPath(new URL('..', import.meta.url))
const require = createRequire(import.meta.url)
const { sanitizeRegions, anyRegionContains } = require('../desktop/geometry.cjs')

async function tempDir(prefix) {
  return fsp.mkdtemp(path.join(os.tmpdir(), prefix))
}

test('display location setting migrates old showPet and drives the desktop companion', async () => {
  const dataDir = path.join(await tempDir('dyx-display-'), 'explorer')
  await fsp.mkdir(dataDir, { recursive: true })
  await fsp.writeFile(path.join(dataDir, 'state.json'), JSON.stringify({
    version: 1,
    roots: [],
    settings: { showPet: false },
    files: {},
    memories: [],
    skills: [],
    runs: [],
    activityLog: [],
  }), 'utf8')
  const calls = []
  let stopped = 0
  const desktop = {
    async setEnabled(enabled) {
      calls.push(enabled)
      return this.getStatus()
    },
    getStatus() {
      const enabled = Boolean(calls.at(-1))
      return { enabled, running: enabled, supported: true, error: '' }
    },
    async stop() { stopped += 1 },
  }
  const service = new ExplorerService({
    dataDir,
    skillsDir: path.join(dataDir, 'out'),
    scheduler: false,
    desktop,
    services: {},
  })
  await service.ready
  let snapshot = await service.getStateSnapshot()
  assert.equal(snapshot.settings.petDisplay, 'off')
  assert.equal(snapshot.settings.showPet, false)
  assert.equal(snapshot.settings.desktopActivity, 'lively')
  assert.equal(snapshot.settings.desktopModel, 'off')
  assert.deepEqual(snapshot.desktop, { enabled: false, running: false, supported: true, error: '' })

  await service.updateSettings({ petDisplay: 'in-app' })
  snapshot = await service.getStateSnapshot()
  assert.equal(snapshot.settings.petDisplay, 'in-app')
  assert.equal(snapshot.settings.showPet, true)
  assert.equal(snapshot.desktop.running, false)

  await service.updateSettings({ petDisplay: 'both' })
  snapshot = await service.getStateSnapshot()
  assert.equal(snapshot.settings.showPet, true)
  assert.equal(snapshot.desktop.running, true)
  assert.equal((await service.getPetSnapshot()).petDisplay, 'both')
  assert.equal((await service.getPetSnapshot()).showPet, true)

  await service.updateSettings({ petDisplay: 'desktop' })
  snapshot = await service.getStateSnapshot()
  assert.equal(snapshot.settings.showPet, false)
  assert.equal(snapshot.desktop.running, true)
  assert.equal((await service.getPetSnapshot()).showPet, false)

  await service.updateSettings({ desktopActivity: 'relaxed', desktopModel: 'default' })
  await service.updateSettings({ desktopActivity: 'invalid' })
  await assert.rejects(service.updateSettings({ desktopModel: 'dsh:test/chat' }))
  const pet = await service.getPetSnapshot()
  assert.equal(pet.desktopActivity, 'relaxed')
  assert.equal(pet.desktopModel, 'default')
  const saved = JSON.parse(await fsp.readFile(path.join(dataDir, 'state.json'), 'utf8'))
  assert.equal(saved.settings.desktopActivity, 'relaxed')
  assert.equal(saved.settings.desktopModel, 'default')

  await service.updateSettings({ showPet: true })
  snapshot = await service.getStateSnapshot()
  assert.equal(snapshot.settings.petDisplay, 'in-app')
  assert.equal(snapshot.settings.showPet, true)
  assert.equal(snapshot.desktop.running, false)

  await service.updateSettings({ petDisplay: 'off' })
  await service.dispose()
  assert.equal(calls.at(-1), false)
  assert.ok(stopped >= 1)
})

test('electron resolution accepts an explicit executable or app directory', async () => {
  assert.equal(resolveElectronBinary(process.execPath), process.execPath)
  assert.equal(resolveElectronBinary('/path/that/does/not/exist/electron'), null)
  const fakeDir = await tempDir('dyx-electron-')
  assert.equal(resolveElectronBinary(fakeDir), null)
})

test('desktop manager fails clearly when Electron is missing', async () => {
  const userDataDir = await tempDir('dyx-desktop-')
  const manager = new DesktopPetManager({
    pluginRoot,
    electronPath: '/path/that/does/not/exist/Electron',
    getEndpoint: () => 'http://127.0.0.1:1',
    userDataDir,
  })
  assert.equal(manager.getStatus().supported, false)
  const status = await manager.setEnabled(true)
  assert.equal(status.enabled, true)
  assert.equal(status.running, false)
  assert.equal(status.supported, false)
  assert.match(status.error, /Electron/)
  const off = await manager.setEnabled(false)
  assert.equal(off.enabled, false)
  assert.equal(off.running, false)
  assert.deepEqual(manager.getStatus(), { enabled: false, running: false, supported: false, error: '' })
})

test('desktop click-through regions only accept the bubble and fish ellipse', () => {
  const regions = sanitizeRegions([
    { type: 'rect', x: 30, y: 10, width: 160, height: 40 },
    { type: 'rect', x: 0, y: 0, width: -1, height: 10 },
    { type: 'ellipse', cx: 115, cy: 160, rx: 70, ry: 85 },
    { type: 'ellipse', cx: 'x', cy: 10, rx: 5, ry: 5 },
    null,
  ])
  assert.equal(regions.length, 2)
  assert.equal(anyRegionContains(regions, 110, 45), true)
  assert.equal(anyRegionContains(regions, 115, 160), true)
  assert.equal(anyRegionContains(regions, 70, 120), true)
  assert.equal(anyRegionContains(regions, 10, 250), false)
  assert.equal(anyRegionContains(regions, 225, 10), false)
  assert.equal(anyRegionContains(regions, 115, 251), false)
  assert.equal(anyRegionContains(regions, 185, 45), true)
  assert.equal(anyRegionContains(regions, 198, 45), false)
})

test('desktop profile migrates once without changing distillation or overriding an explicit opt-out', async t => {
  const dataDir = await tempDir('dyx-import-pet-model-')
  t.after(() => fsp.rm(dataDir, { recursive: true, force: true }))
  const desktop = { userDataDir: dataDir }
  const profile = { key: 'local-01234567', name: 'Qwen2.5 3B Q4', port: 8082, model: 'qwen2.5-3b-instruct' }
  await fsp.writeFile(path.join(dataDir, 'state.json'), JSON.stringify({ settings: {
    distillModel: 'q5', petDisplay: 'desktop', desktopModel: profile.key,
    localModels: [profile, { key: 'q5', port: 8081, model: 'large' }],
  } }))
  const open = () => new ExplorerService({ dataDir, desktop, scheduler: false, skillsDir: path.join(dataDir, 'skills') })
  const service = open()
  const pet = await service.getPetSnapshot()
  assert.equal(pet.storyModels, undefined)
  assert.equal(pet.desktopModel, 'dsh:local-llama-8082/qwen2.5-3b-instruct')
  assert.equal(pet.voiceModel, pet.desktopModel)
  assert.equal(pet.chatterModel, 'follow')
  assert.equal(service.getSettings().distillModel, 'dsh:local-llama-8081/large')
  await service.updateSettings({ desktopModel: 'off' })
  await service.dispose()
  const reopened = open()
  assert.equal((await reopened.getPetSnapshot()).desktopModel, 'off')
  assert.equal(reopened.getSettings().localModels, undefined)
  await reopened.dispose()
})

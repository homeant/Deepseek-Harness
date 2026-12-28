import test from 'node:test'
import assert from 'node:assert/strict'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  analyzeTextFile,
  buildExcerpt,
  classifyFile,
  isIndexableFile,
  isSensitiveFile,
  isSkippedDirectory,
  redactSecrets,
  slugify,
} from '../lib/text.mjs'
import { ExplorerService, ExplorerError, renderSkillMarkdown } from '../lib/explorer.mjs'
import { PET_ASSETS, readPetAsset } from '../lib/assets.mjs'
import { makeTool } from '../index.js'

const tempDirs = []

async function makeTemp(prefix) {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

async function write(root, rel, content) {
  const file = path.join(root, rel)
  await fsp.mkdir(path.dirname(file), { recursive: true })
  await fsp.writeFile(file, content, 'utf8')
}

test.after(async () => {
  for (const dir of tempDirs) await fsp.rm(dir, { recursive: true, force: true })
})

function fakeModel(text) {
  return {
    prepareCall: async (base) => ({
      config: base,
      stream: async function* () {
        yield { type: 'text-delta', text }
        yield { type: 'finish', reason: { kind: 'stop' } }
      },
    }),
  }
}

test('secret-name filters keep examples and skip credential files', () => {
  assert.equal(isSensitiveFile('.env'), true)
  assert.equal(isSensitiveFile('.env.production'), true)
  assert.equal(isSensitiveFile('.env.example'), false)
  assert.equal(isSensitiveFile('secrets.yaml'), true)
  assert.equal(isSensitiveFile('my-token-notes.md'), false)
  assert.equal(isIndexableFile('README.md'), true)
  assert.equal(isIndexableFile('credentials.json'), false)
  assert.equal(isIndexableFile('Dockerfile.dev'), true)
  assert.equal(isIndexableFile('photo.png'), false)
  assert.equal(isSkippedDirectory('node_modules'), true)
  assert.equal(isSkippedDirectory('.git'), true)
  assert.equal(isSkippedDirectory('.github'), false)
  assert.equal(classifyFile('SKILL.md', 'skills/demo/SKILL.md'), 'skill')
  assert.equal(classifyFile('package.json', 'package.json'), 'manifest')
  assert.equal(classifyFile('README.md', 'README.md'), 'doc')
  assert.equal(classifyFile('index.ts', 'src/index.ts'), 'code')
})

test('secret redaction covers common token shapes', () => {
  const privateKey = '-----BEGIN OPENSSH PRIVATE KEY-----\nabcdef123456\n-----END OPENSSH PRIVATE KEY-----'
  const input = [
    'OPENAI_API_KEY=sk-proj-abcdefghijklmnopqrstuvwxyz0123456789',
    'Authorization: Bearer abcdefghijklmnopqrstuvwxyz0123456789',
    'https://user:supersecret@example.com/path',
    privateKey,
    'api_key = "real-secret-value-123"',
  ].join('\n')
  const output = redactSecrets(input)
  for (const leak of ['sk-proj-abcdefghijklmnop', 'abcdefghijklmnopqrstuvwxyz0123456789', 'supersecret', 'real-secret-value-123', 'abcdef123456']) {
    assert.equal(output.includes(leak), false, `leaked ${leak}`)
  }
  assert.match(output, /已脱敏/)
})

test('file analysis extracts descriptions, commands, and skill steps', () => {
  const readme = [
    '# Demo Notes',
    '',
    'A small notebook for testing the fish.',
    '',
    '## Quick Start',
    '```bash',
    'npm install',
    'npm test',
    'npm run dev',
    '```',
    '',
  ].join('\n')
  const analyzed = analyzeTextFile('README.md', 'README.md', readme)
  assert.equal(analyzed.kind, 'doc')
  assert.equal(analyzed.title, 'Demo Notes')
  assert.match(analyzed.description, /small notebook/)
  assert.deepEqual(analyzed.commands.slice(0, 3), ['npm install', 'npm test', 'npm run dev'])

  const manifest = analyzeTextFile('package.json', 'package.json', JSON.stringify({ name: 'fish-demo', description: 'A test project', scripts: { dev: 'vite', test: 'node --test' } }))
  assert.equal(manifest.projectName, 'fish-demo')
  assert.equal(manifest.description, 'A test project')
  assert.ok(manifest.commands.some(command => command.endsWith(' test')))

  const skill = analyzeTextFile('SKILL.md', 'skills/x/SKILL.md', [
    '---',
    'name: sample-skill',
    'description: "A sample skill for testing"',
    '---',
    '',
    '# Sample',
    '',
    '## 步骤',
    '1. 打开项目',
    '2. 运行测试',
    '3. 写下结论',
    '',
  ].join('\n'))
  assert.equal(skill.kind, 'skill')
  assert.equal(skill.skillName, 'sample-skill')
  assert.equal(skill.skillDescription, 'A sample skill for testing')
  assert.deepEqual(skill.steps, ['打开项目', '运行测试', '写下结论'])
})

test('slugify and excerpt stay safe and bounded', () => {
  assert.equal(slugify('Hello World!'), 'hello-world')
  assert.equal(slugify('中文标题', 'fallback-x'), 'fallback-x')
  const excerpt = buildExcerpt('alpha\n\n'.repeat(2000), 500)
  assert.ok(excerpt.length <= 510)
})

test('character assets are allow-listed and readable from the package', async () => {
  assert.ok(PET_ASSETS.has('idle.webm'))
  assert.ok(PET_ASSETS.has('think.webm'))
  assert.ok(PET_ASSETS.has('sort.webm'))
  assert.ok(PET_ASSETS.has('celebrate.webm'))
  assert.ok(PET_ASSETS.has('oops.webm'))
  assert.ok(PET_ASSETS.has('logo.png'))
  assert.equal(await readPetAsset('/tmp', '../package.json'), null)
  assert.equal(await readPetAsset('/tmp', 'nope.webm'), null)
  const root = fileURLToPath(new URL('..', import.meta.url))
  const idle = await readPetAsset(root, 'idle.webm')
  assert.equal(idle.contentType, 'video/webm')
  assert.ok(idle.data.length > 100_000)
  assert.equal(idle.data.subarray(0, 4).toString('hex'), '1a45dfa3')
  for (const name of ['explore.webm', 'sort.webm', 'think.webm', 'celebrate.webm', 'oops.webm']) {
    const clip = await readPetAsset(root, name)
    assert.equal(clip.contentType, 'video/webm')
    assert.equal(clip.data.subarray(0, 4).toString('hex'), '1a45dfa3')
    assert.ok(clip.data.length > 100_000)
  }
  const logo = await readPetAsset(root, 'logo.png')
  assert.equal(logo.contentType, 'image/png')
  assert.equal(logo.data.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
})

test('status needs only the explorer snapshot and returns compact summaries', async () => {
  const snapshot = {
    roots: [{ id: 'notes' }],
    counts: { roots: 1, files: 6, memories: 1, skills: 1 },
    memories: [{ id: 'm', title: 'Notes', summary: 'Recent notes', origin: 'local', points: ['detail'] }],
    skills: [{ id: 's', name: 'Build', description: 'Build app', installedName: null, steps: ['detail'] }],
  }
  const tool = makeTool({ getStateSnapshot: async () => snapshot })
  const result = await tool.execute({ action: 'status' })
  assert.equal(result.ok, true)
  assert.deepEqual(result.roots, snapshot.roots)
  assert.deepEqual(result.counts, snapshot.counts)
  assert.deepEqual(result.latestMemories, [{ id: 'm', title: 'Notes', summary: 'Recent notes', origin: 'local' }])
  assert.deepEqual(result.latestSkills, [{ id: 's', name: 'Build', description: 'Build app', installedName: null }])
  assert.equal('monitor' in result, false)
})

test('explorer discovers, distills, calls a fake model, installs, forgets, and persists', async () => {
  const vault = await makeTemp('dyx-vault-')
  const dataDir = path.join(await makeTemp('dyx-data-'), 'explorer')
  const skillsDir = await makeTemp('dyx-skills-')
  await write(vault, 'README.md', [
    '# Fish Notebook',
    '',
    'A cozy notebook about observing fish and keeping small notes.',
    '',
    '## 安装与使用',
    '1. 先阅读项目说明',
    '2. 运行 npm install',
    '3. 运行 npm test 检查结果',
    '',
    '## Quick Start',
    '```bash',
    'npm install',
    'npm test',
    'npm run dev',
    '```',
    '',
  ].join('\n'))
  await write(vault, 'package.json', JSON.stringify({
    name: 'fish-notebook',
    description: 'A test notebook for fish observations.',
    scripts: { dev: 'vite', test: 'node --test', build: 'vite build' },
  }, null, 2))
  await write(vault, 'docs/architecture.md', '# Architecture\n\n## Memory\n\nNotes are stored on disk.\n\n## Exploration\n\nFiles are picked by kind and freshness.\n')
  await write(vault, 'skills/demo/SKILL.md', [
    '---',
    'name: observe-fish',
    'description: "Observe a fish and record its behavior."',
    '---',
    '',
    '# Observe fish',
    '',
    '## 步骤',
    '1. 观察鱼的颜色',
    '2. 记录它游动的方向',
    '3. 把观察写进本地笔记',
    '',
    '## 注意',
    '1. 不要打扰正在休息的鱼',
    '',
  ].join('\n'))
  await write(vault, 'src/index.ts', 'export function observeFish() {\n  return "quietly";\n}\n')
  await write(vault, '.env', 'OPENAI_API_KEY=sk-should-never-be-read-1234567890\n')
  await write(vault, 'credentials.json', '{"token":"should-never-be-read-123456"}')
  await write(vault, 'node_modules/private/index.js', 'const token = "do-not-read";\n')
  await fsp.writeFile(path.join(vault, 'image.png'), Buffer.from([0, 1, 2, 3, 4, 5]))

  const llm = fakeModel(JSON.stringify({
    memories: [{ title: 'Fish notebook is local-first', summary: 'The project stores observations on disk.', points: ['Memory notes live on disk.'], sourceIds: ['S1'] }],
    skills: [{ name: 'Review fish notebook changes', slug: 'review-fish-notebook', description: 'Check the notebook with its test command.', whenToUse: 'When changing the notebook.', steps: ['Run npm test', 'Check the notes on disk'], pitfalls: ['Do not run untested commands'], sourceIds: ['S1'] }],
  }))
  const service = new ExplorerService({
    dataDir,
    skillsDir,
    scheduler: false,
    services: { llm: () => llm, selection: () => ({ provider: 'mock', model: 'mock-1' }) },
  })
  await service.ready

  await assert.rejects(() => service.addRoot('/definitely/not/here', 'nope'), ExplorerError)
  const root = await service.addRoot(vault, '鱼笔记')
  assert.equal(root.path, await fsp.realpath(vault))
  assert.equal(root.candidates, 5)
  assert.equal(root.label, '鱼笔记')
  await service.updateSettings({ maxFilesPerExplore: 3 })

  const first = await service.explore({ trigger: 'manual' })
  assert.equal(first.ok, true)
  assert.equal(first.files.length, 3)
  assert.ok(first.memoriesTouched >= 1)
  assert.ok(first.skillsTouched >= 1)
  const stateText = await fsp.readFile(path.join(dataDir, 'state.json'), 'utf8')
  assert.equal(stateText.includes('should-never-be-read'), false)
  assert.equal(stateText.includes('do-not-read'), false)
  assert.equal(Object.keys(JSON.parse(stateText).files).some(file => /node_modules|\.env$|credentials|image\.png/.test(file)), false)

  const snapshot = await service.getStateSnapshot()
  assert.equal(snapshot.roots[0].explored, 3)
  assert.ok(snapshot.memories.length >= 1)
  assert.ok(snapshot.memories[0].sources.length >= 1)
  const skillNames = snapshot.skills.map(skill => skill.name)
  assert.ok(skillNames.some(name => name.includes('observe-fish')) || skillNames.some(name => name.includes('Fish Notebook')))
  const draft = snapshot.skills.find(skill => skill.origin === 'local')
  assert.ok(draft)
  assert.equal(await fsp.stat(path.join(dataDir, 'skills', draft.slug, 'SKILL.md')).then(() => true), true)
  assert.match(renderSkillMarkdown(draft), /source: "dafeiyu-explorer"/)

  const second = await service.explore({ trigger: 'manual' })
  assert.equal(second.ok, true)
  assert.equal(second.files.length, 2)
  const full = await service.getStateSnapshot()
  assert.equal(full.roots[0].explored, 5)
  assert.equal(full.roots[0].known, 5)
  assert.deepEqual(service.recall({ query: 'fish notebook' }).memories.length > 0, true)

  const ai = await service.distill({ ai: true, trigger: 'manual' })
  assert.equal(ai.ok, true)
  assert.equal(ai.aiError, '')
  assert.ok(ai.ai && ai.ai.memoriesTouched >= 1 && ai.ai.skillsTouched >= 1)
  const withAi = await service.getStateSnapshot()
  const aiMemory = withAi.memories.find(memory => memory.origin === 'ai')
  const aiSkill = withAi.skills.find(skill => skill.origin === 'ai')
  assert.ok(aiMemory)
  assert.ok(aiSkill)
  assert.match(aiMemory.summary, /observations on disk/)

  const installed = await service.installSkill({ id: aiSkill.id })
  assert.equal(installed.installedName, 'dafeiyu-ai-review-fish-notebook')
  const installedMarkdown = await fsp.readFile(path.join(skillsDir, installed.installedName, 'SKILL.md'), 'utf8')
  assert.match(installedMarkdown, /^---\nname: dafeiyu-ai-review-fish-notebook/)
  assert.match(installedMarkdown, /source: "dafeiyu-explorer"/)
  assert.equal(withAi.skills.find(skill => skill.id === aiSkill.id).installedOutdated, false)

  await service._upsertSkill({
    slug: aiSkill.slug,
    name: aiSkill.name,
    description: aiSkill.description,
    whenToUse: aiSkill.whenToUse,
    steps: [...aiSkill.steps, '再核对一次文件路径'],
    pitfalls: aiSkill.pitfalls,
    sources: aiSkill.sources,
  }, 'ai')
  const stale = await service.getStateSnapshot()
  assert.equal(stale.skills.find(skill => skill.id === aiSkill.id).installedOutdated, true)
  await service.installSkill({ id: aiSkill.id })
  const fresh = await service.getStateSnapshot()
  assert.equal(fresh.skills.find(skill => skill.id === aiSkill.id).installedOutdated, false)
  assert.match(await fsp.readFile(path.join(skillsDir, installed.installedName, 'SKILL.md'), 'utf8'), /再核对一次文件路径/)

  await service.forget({ kind: 'memory', id: aiMemory.id })
  await service.forget({ kind: 'skill', id: draft.id })
  const afterForget = await service.getStateSnapshot()
  assert.equal(afterForget.memories.some(memory => memory.id === aiMemory.id), false)
  assert.equal(afterForget.skills.some(skill => skill.id === draft.id), false)
  assert.equal(await fsp.stat(path.join(dataDir, 'skills', draft.slug, 'SKILL.md')).then(() => false, () => true), true)
  assert.equal(await fsp.stat(path.join(skillsDir, installed.installedName, 'SKILL.md')).then(() => true), true)

  const rememberedCount = afterForget.memories.length
  await service.removeRoot(root.id)
  const removed = await service.getStateSnapshot()
  assert.equal(removed.roots.length, 0)
  assert.equal(removed.counts.files, 0)
  assert.equal(removed.memories.length, rememberedCount)
  await service.dispose()

  const reloaded = new ExplorerService({ dataDir, skillsDir, scheduler: false, services: {} })
  await reloaded.ready
  const restored = await reloaded.getStateSnapshot()
  assert.equal(restored.counts.memories, rememberedCount)
  assert.ok(restored.skills.some(skill => skill.origin === 'ai' && skill.installedName === 'dafeiyu-ai-review-fish-notebook'))
  await reloaded.dispose()
})

test('AI distill records a useful error when no model is configured', async () => {
  const vault = await makeTemp('dyx-vault2-')
  const dataDir = path.join(await makeTemp('dyx-data2-'), 'explorer')
  await write(vault, 'README.md', '# Tiny\n\nTiny notes.\n\n```sh\necho hello\necho again\n```\n')
  const service = new ExplorerService({ dataDir, skillsDir: path.join(dataDir, 'out'), scheduler: false, services: {} })
  await service.ready
  await service.addRoot(vault, 'tiny')
  await service.explore({ trigger: 'manual' })
  const result = await service.distill({ ai: true, trigger: 'manual' })
  assert.equal(result.ok, true)
  assert.ok(result.aiError.length > 0)
  assert.equal(result.ai, null)
  await service.dispose()
})

test('the auto-wander tick respects the interval and the autoExplore toggle', async () => {
  const vault = await makeTemp('dyx-vault3-')
  const dataDir = path.join(await makeTemp('dyx-data3-'), 'explorer')
  await write(vault, 'notes.md', '# Tide notes\n\nA short note about watching the tide.\n')
  await write(vault, 'README.md', '# Demo\n\n```sh\necho one\necho two\n```\n')
  await write(vault, 'docs/more.md', '# More notes\n\nAnother page.\n')
  let now = 1_800_000_000_000
  const service = new ExplorerService({
    dataDir,
    skillsDir: path.join(dataDir, 'out'),
    scheduler: false,
    clock: () => now,
    services: {},
  })
  await service.ready
  await service.addRoot(vault, 'auto demo')
  await service.updateSettings({ intervalMin: 1, maxFilesPerExplore: 2, autoExplore: true })
  service.state.lastExploreAt = now - 30_000
  await service._tick()
  assert.equal((await service.getStateSnapshot()).counts.files, 0)

  now += 31_000
  await service._tick()
  const first = await service.getStateSnapshot()
  assert.equal(first.counts.files, 2)
  assert.equal(first.lastExploreAt, now)

  await service.updateSettings({ autoExplore: false })
  now += 61_000
  await service._tick()
  const paused = await service.getStateSnapshot()
  assert.equal(paused.counts.files, 2)
  assert.equal(paused.lastExploreAt, first.lastExploreAt)
  await service.dispose()
})

test('fish animation state follows running phases and recent outcomes', async () => {
  const dataDir = path.join(await makeTemp('dyx-state-'), 'explorer')
  let now = 1_800_000_000_000
  const service = new ExplorerService({
    dataDir,
    skillsDir: path.join(dataDir, 'out'),
    scheduler: false,
    clock: () => now,
    services: {},
  })
  await service.ready
  assert.equal((await service.getPetSnapshot()).state, 'idle')
  assert.equal((await service.getStateSnapshot()).pet.state, 'idle')

  service.activity = { running: true, type: 'explore', phase: 'exploring', startedAt: now }
  assert.equal((await service.getStateSnapshot()).pet.state, 'exploring')
  assert.equal((await service.getPetSnapshot()).state, 'exploring')

  service.activity = { running: true, type: 'distill', phase: 'sorting', startedAt: now }
  assert.equal((await service.getStateSnapshot()).pet.state, 'sorting')
  service._setActivityPhase('thinking')
  assert.equal((await service.getStateSnapshot()).pet.state, 'thinking')
  assert.equal((await service.getPetSnapshot()).state, 'thinking')

  service.activity = null
  service.lastOutcome = { kind: 'done', type: 'distill', at: now, error: '' }
  assert.equal((await service.getStateSnapshot()).pet.state, 'celebrating')
  assert.equal((await service.getPetSnapshot()).state, 'celebrating')
  now += 7001
  assert.equal((await service.getStateSnapshot()).pet.state, 'idle')

  service.lastOutcome = { kind: 'error', type: 'explore', at: now, error: 'boom' }
  assert.equal((await service.getStateSnapshot()).pet.state, 'oops')
  assert.equal((await service.getPetSnapshot()).state, 'oops')
  now += 9001
  assert.equal((await service.getPetSnapshot()).state, 'idle')
  await service.dispose()
})

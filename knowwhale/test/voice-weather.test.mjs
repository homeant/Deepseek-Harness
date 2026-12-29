import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { makeTool } from '../index.js'
import { ExplorerService } from '../lib/explorer.mjs'
import { cityPrompt, weatherTurn } from '../lib/voice-weather.mjs'
import { voiceMemories } from '../lib/voice-memory.mjs'

const forecast = '明天天气怎么样？'
const history = [{ title: '基本信息', summary: '籍贯是广东省广州市，曾经在深圳工作，计划回家乡。' }]

test('weather requires an actual residence, never hometown, old job or conflicting data', () => {
  assert.ok(weatherTurn(forecast, history).needsCity)
  const notes = [...history, { title: '基本信息', points: ['用户现居：杭州市', '工作经历'] }]
  for (const q of [forecast, '明天会不会下雨？', '今天要带伞吗', '查一下本地的天气预报']) {
    assert.equal(weatherTurn(q, notes).city, '浙江省杭州市', q)
  }
  for (const q of ['北京的天气呢', '上海明天下雨吗', '我老家天气怎么样', '今天几号了']) {
    assert.equal(weatherTurn(q, notes).city, undefined)
  }
  assert.deepEqual(weatherTurn('天气预报接口怎么开发', notes), {})
  notes.push({ summary: '现居地：深圳市' })
  assert.ok(weatherTurn(forecast, notes).needsCity)
})

test('only a precise city answer or explicit residence update can be saved', () => {
  for (const answer of ['不告诉你', '只查上海', '去过南京', '不用记了', '广州天河区某路12号', '今天星期几', '我老家是杭州', '北京天气怎么样？']) {
    assert.ok(!weatherTurn(answer, [], true).save, answer)
  }
  assert.equal(weatherTurn('我住在杭州', []).save, undefined)
  assert.equal(weatherTurn('记住，我现在住在深圳。', []).save, '广东省深圳市')
  assert.equal(weatherTurn('我住在朝阳区', [], true).city, null)
  assert.equal(weatherTurn('北京朝阳区。', [], true).save, '北京市朝阳区')
  assert.equal(weatherTurn('我在杭州', [], true).save, '浙江省杭州市')
})

async function fixture(t) {
  const dataDir = await mkdtemp(join(tmpdir(), 'kw-weather-'))
  const turns = []
  let now = Date.now()
  const open = async () => {
    const service = new ExplorerService({ scheduler: false, dataDir, clock: () => now, services: {
      llm: () => ({ isModelInCatalog: () => true }),
      voiceTurn: async turn => {
        turns.push(turn)
        return turn.needsCity ? '你在哪个城市？' : '答复'
      },
    } })
    await service.updateSettings({ petDisplay: 'desktop', voiceModel: 'dsh:ark/deepseek' })
    return service
  }
  let service = await open()
  const conversation = randomUUID()
  const ask = (question, id = conversation) => service.desktopTurn({
    purpose: 'voice', expectedModel: 'dsh:ark/deepseek', question, conversation: id, city: '伪造',
  })
  t.after(async () => { await service.dispose(); await rm(dataDir, { recursive: true, force: true }) })
  return { ask, turns, dataDir, get service() { return service }, advance: () => { now += 100000 },
    restart: async () => { await service.dispose(); service = await open() } }
}

test('a spoken city survives restart, can be corrected and forgotten, and stays out of status', async t => {
  const f = await fixture(t)
  const { ask, turns, dataDir } = f
  f.service.state.memories.push(...history)
  assert.equal(await ask(forecast), cityPrompt)
  assert.deepEqual(turns[0].memories, [])
  assert.match(await ask('朝阳区'), /重名/)
  await ask('北京市朝阳区')
  assert.equal(turns.at(-1).savedCity, true)
  assert.equal(turns.at(-1).conversation, turns[0].conversation)
  assert.match(await readFile(join(dataDir, 'MEMORY.md'), 'utf8'), /北京市朝阳区/)
  await f.restart()
  await ask(forecast, randomUUID())
  assert.equal(turns.at(-1).city, '北京市朝阳区')
  await ask('去上海要带伞吗')
  assert.equal(turns.at(-1).city, undefined)
  await ask('记住，我住在南京')
  await ask('明天下雨吗', randomUUID())
  assert.equal(turns.at(-1).city, '江苏省南京市')
  const notes = f.service.state.memories.filter(m => m.origin === 'voice')
  assert.equal(notes.length, 1)
  assert.deepEqual(voiceMemories('最近探索了什么', notes), [])
  const status = await makeTool(f.service).execute({ action: 'status' })
  assert.doesNotMatch(JSON.stringify(status), /南京/)
  await f.service.forget({ kind: 'memory', id: notes[0].id })
  assert.equal(await ask(forecast, randomUUID()), cityPrompt)
  assert.doesNotMatch(await readFile(join(dataDir, 'MEMORY.md'), 'utf8'), /南京/)
})

test('one-off, expired, unrelated or different-session replies and disabled recall cannot persist a city', async t => {
  const f = await fixture(t)
  const { ask, turns } = f
  await ask(forecast)
  await ask('只查南京')
  assert.equal(turns.at(-1).city, '江苏省南京市')
  await ask(forecast)
  await ask('只查朝阳区')
  await ask('北京朝阳区')
  await ask(forecast)
  await ask('今天几号')
  await ask('北京')
  await ask(forecast)
  await ask('南京', randomUUID())
  await ask(forecast)
  f.advance()
  await ask('杭州')
  await ask(forecast)
  await f.service.updateSettings({ voiceMemory: false })
  await ask('记住我住在深圳')
  await ask(forecast)
  assert.equal(turns.at(-1).memories, null)
  assert.equal(turns.at(-1).city, undefined)
  assert.deepEqual(f.service.state.memories, [])
})

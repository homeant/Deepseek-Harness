import assert from 'node:assert/strict'
import test from 'node:test'
import { voiceMemories } from '../lib/voice-memory.mjs'

test('spoken topics match Chinese names and Latin terms, not just generic actions', () => {
  const notes = [
    { title: '小红书', summary: '账号管理' },
    { title: '其他项目', summary: '部署流程和时间', points: ['Google Mail'] },
    { title: '发布记录', points: ['Aurora 部署完成'] },
  ]
  assert.deepEqual(voiceMemories('你还记得小红书吗？', notes).map(m => m.title), ['小红书'])
  assert.deepEqual(voiceMemories('请问 AURORA 项目怎么部署？', notes).map(m => m.title), ['发布记录'])
  for (const q of ['星河项目怎么部署？', '你好', '今天几点了', '到时间了吗', '最近天气怎么样', 'AI', 'Go', '']) {
    assert.deepEqual(voiceMemories(q, notes), [], q)
  }
})

test('rank by relevance and freshness, return recent notes only on explicit request', () => {
  const notes = Array.from({ length: 8 }, (_, i) => ({ title: '海风' + i, updatedAt: i }))
  notes.push({ title: '新消息', updatedAt: 9 })
  const titles = question => voiceMemories(question, notes).map(m => m.title)
  assert.deepEqual(titles('说说海风'), ['海风7', '海风6', '海风5', '海风4', '海风3'])
  assert.deepEqual(titles('你最近都探索到了些什么？'), ['新消息', '海风7', '海风6'])
  assert.deepEqual(titles('最近有什么新记忆'), ['新消息', '海风7', '海风6'])
  assert.deepEqual(titles('你最近探索到了什么关于海风的资料？'), titles('说说海风'))
  assert.deepEqual(voiceMemories('你最近都学了些什么？', []), [])
})

test('bound and redact excerpts, retain late matches, exclude source records and file lists', () => {
  const notes = [null, {}, { title: '标题'.repeat(60), summary: '长'.repeat(400) + '星河',
    points: ['这轮翻到的文件：隐私.md', '普通要点', null, '详细'.repeat(130) + '星河 TOKEN=abcd1234'],
    sources: [{ path: '/private/vault/file.md' }], raw: '原始资料',
  }]
  const [note] = voiceMemories('星河', notes)
  assert.ok(note.title.length <= 80 && note.summary.length <= 180 && note.points[0].length <= 120)
  assert.match(note.summary, /星河/)
  assert.match(note.points[0], /星河.*脱敏/)
  assert.doesNotMatch(JSON.stringify(note), /隐私|private|abcd1234|原始资料/)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, rm, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runInNewContext } from 'node:vm'
import { doubaoImage } from '../lib/doubao/image.mjs'
import { chatUI } from '../lib/doubao/chat.mjs'
import { makeTool } from '../index.js'

const generate = { image_op: 'generate', label: '挥手_01', prompt: '挥挥手', pet_reference: true }
const collect = { image_op: 'collect', label: generate.label }
const ids = { chat: '38462448686258946', request: '65179660297965314' }
async function fixture(t) {
  const dataDir = await mkdtemp(join(tmpdir(), 'knowwhale-doubao-'))
  t.after(() => rm(dataDir, { recursive: true, force: true }))
  const downloads = join(dataDir, 'downloads')
  await mkdir(downloads)
  const calls = []
  const controller = new AbortController()
  const app = {
    inspect: async () => ({ loginRequired: false, imageEntry: true }),
    close() {},
    async submit(chat, text, reference, beforeSend) {
      calls.push({ chat, text, reference })
      await beforeSend()
      return ids
    },
    async download(chat, request, reopen, snapshot) {
      assert.equal(chat, ids.chat)
      assert.equal(request, ids.request)
      await snapshot()
      await writeFile(join(downloads, '16_9挥手 (1).png'), await readFile(new URL('../icon.png', import.meta.url)))
      return { title: '16:9挥手', reply: '65169282276949250' }
    },
  }
  const act = args => doubaoImage(dataDir, args, controller.signal, { downloads, connect: async () => app })
  return { act, app, calls, dataDir, controller }
}

test('one submission with the packaged pet, pending recovery, PNG cache and DSH list', async t => {
  const { act, app, calls, dataDir } = await fixture(t)
  const download = app.download
  app.download = async () => null
  assert.equal((await act(generate)).status, 'pending')
  assert.equal(calls[0].chat, null)
  assert.match(calls[0].reference.path, /assets\/pet\/main-character.png$/)
  assert.equal(calls[0].text, generate.prompt)
  app.download = download
  const saved = await act(collect)
  assert.equal(saved.status, 'saved')
  assert.equal(saved.file, join(dataDir, 'doubao-image', '挥手_01.png'))
  assert.ok(saved.width && saved.height)
  app.inspect = () => assert.fail('a saved image does not need Doubao')
  assert.deepEqual(await act(generate), saved)
  assert.deepEqual(await act(collect), saved)
  await assert.rejects(act({ ...generate, prompt: '翻跟斗' }), /名称/)
  assert.equal(calls.length, 1)
  const tool = makeTool({ dataDir, lifetime: new AbortController() })
  const list = await tool.execute({ action: 'doubao_image', image_op: 'list' })
  assert.deepEqual(list.images, [{ name: generate.label, status: 'saved', file: saved.file }])
  assert.doesNotMatch(await readFile(join(dataDir, 'doubao-image', 'session.json'), 'utf8'), /挥挥手/)
})

test('uncertain submit never clicks send twice, even after losing the first acknowledgement', async t => {
  const { act, app, calls } = await fixture(t)
  const submit = app.submit
  app.submit = async (...args) => {
    await submit(...args)
    throw Error('lost ack')
  }
  await assert.rejects(act(generate), /lost ack/)
  assert.equal((await act({ image_op: 'list' })).images[0].status, 'unconfirmed')
  await assert.rejects(act(collect), /上次提交/)
  app.recover = async (chat, text, referenced) => {
    assert.equal(chat, null)
    assert.equal(text, generate.prompt)
    assert.equal(referenced, true)
    return ids
  }
  assert.equal((await act(generate)).status, 'saved')
  assert.equal(calls.length, 1)
})

test('invalid paths, missing labels, login, cancellation and concurrent submissions fail safely', async t => {
  const { act, app, calls, controller } = await fixture(t)
  for (const label of ['../outside', '', null, 'a/b']) await assert.rejects(act({ ...generate, label }))
  await assert.rejects(act({ ...generate, pet_reference: '/private.png' }))
  await assert.rejects(act({ ...collect, prompt: '画画' }))
  await assert.rejects(act(collect), /没有/)
  app.inspect = async () => ({ loginRequired: true })
  await assert.rejects(act(generate), /登录/)
  assert.equal(calls.length, 0)
  app.inspect = async () => ({ loginRequired: false })
  app.download = async () => {
    await assert.rejects(act(generate), /已有生图任务/)
    return null
  }
  await act({ ...generate, pet_reference: false })
  assert.equal(calls.length, 1)
  assert.equal(calls[0].reference, undefined)
  controller.abort()
  await assert.rejects(act(collect), { name: 'AbortError' })
})

test('a first upload can be a separate row, but unrelated earlier messages cannot bind the chat', () => {
  const rows = []
  const location = { pathname: '/chat/' + ids.chat }
  const field = { textContent: '我的草稿' }
  const document = {
    querySelector: s => s.startsWith('[data-message-list-conversation') ? { querySelectorAll: () => rows } : null,
    querySelectorAll: s => s === '[contenteditable=true]' ? [field] : [],
  }
  const call = runInNewContext('(' + chatUI.toString() + ')', { document, location, URL })
  function row(id, text) {
    return {
      dataset: { testid: 'send_message' },
      querySelectorAll: s => s === 'img' && !text ? [{}] : [],
      querySelector(s) {
        if (s === '[data-message-id]') return { dataset: { messageId: id } }
        if (s.includes('message_text_content') && text) return { innerText: '生成图片：' + text }
        if (s.includes('reference_btn') && !text) return {}
        return null
      },
    }
  }
  const opts = { text: generate.prompt, fresh: true, referenced: true }
  rows.push(row('101'), row(ids.request, generate.prompt))
  assert.equal(call('match', opts).request, ids.request)
  assert.ok(call('match', { ...opts, referenced: false }).error)
  rows[0] = row('101', '其他用户消息')
  assert.ok(call('match', opts).error)
  assert.match(call('open', { chat: '123' }).error, /草稿/)
  assert.match(call('download', { ...ids, chat: '123' }).error, /切换/)
})

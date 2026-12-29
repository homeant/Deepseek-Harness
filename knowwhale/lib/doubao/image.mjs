import { createHash } from 'node:crypto'
import { mkdir, readFile, readdir, realpath, lstat, rename, writeFile, unlink } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { openDoubao, waitFor } from './client.mjs'

const character = fileURLToPath(new URL('../../assets/pet/main-character.png', import.meta.url))
const validId = value => typeof value === 'string' && /^[1-9]\d*$/.test(value)
const validName = value => typeof value === 'string' && /^[\p{L}\p{N}_-]{1,64}$/u.test(value)
const hash = value => createHash('sha256').update(value).digest('hex')

async function readIndex(file) {
  const raw = await readFile(file, 'utf8').catch(error => {
    if (error.code !== 'ENOENT') throw error
  })
  if (raw === undefined) return { chat: null, images: [] }
  const state = JSON.parse(raw)
  if ((state.chat !== null && !validId(state.chat)) || !Array.isArray(state.images)
      || state.images.some(i => !validName(i.name) || (i.request !== null && (!validId(i.request) || !state.chat)))) {
    throw Error('知鲸图片索引异常，已停止操作。')
  }
  return state
}

async function png(file) {
  const stat = await lstat(file).catch(e => { if (e.code !== 'ENOENT') throw e })
  if (!stat?.isFile() || stat.size < 45 || stat.size > 64 * 1024 * 1024) return
  const bytes = await readFile(file)
  if (bytes.toString('hex', 0, 8) !== '89504e470d0a1a0a' || bytes.toString('ascii', 12, 16) !== 'IHDR'
      || bytes.toString('hex', bytes.length - 12) !== '0000000049454e44ae426082') return
  const width = bytes.readUInt32BE(16), height = bytes.readUInt32BE(20)
  if (width && height) return { bytes, width, height }
}

// No arbitrary file, endpoint, conversation or command can be supplied by the model.
export async function doubaoImage(dataDir, args, signal, {
  connect = openDoubao, downloads = join(homedir(), 'Downloads'),
} = {}) {
  const { image_op: op, pet_reference: pet = false } = args
  if (!['doctor', 'start', 'list', 'generate', 'collect'].includes(op)) throw Error('请选择豆包图片操作。')
  if (typeof pet !== 'boolean' || (op !== 'generate' && (pet || args.prompt !== undefined))) {
    throw Error('只有 generate 接受提示词和参考图。')
  }
  signal.throwIfAborted()
  if (op === 'doctor' || op === 'start') {
    const app = await connect(op === 'start', signal)
    try { return { ok: true, connected: true, ...await app.inspect() } } finally { app.close() }
  }
  const dir = join(dataDir, 'doubao-image')
  const index = join(dir, 'session.json')
  const output = name => join(dir, name + '.png')
  if (op === 'list') {
    const { images } = await readIndex(index)
    return { ok: true, count: images.length, images: images.slice(-30).reverse().map(i => ({
      name: i.name, status: i.status, ...(i.status === 'saved' ? { file: output(i.name) } : {}),
    })) }
  }
  const name = args.label?.normalize('NFC').trim()
  if (!validName(name)) throw Error('图片名称请用 1 到 64 个汉字、字母、数字、下划线或短横线。')
  const text = typeof args.prompt === 'string' ? args.prompt.trim().replace(/[\r\n]+/g, ' ') : ''
  if (op === 'generate' && (!text || text.length > 4000 || text.includes('\0'))) throw Error('需要 1 到 4000 字的生图提示词。')
  const file = output(name)
  const fingerprint = hash(JSON.stringify([text, pet]))
  await mkdir(dir, { recursive: true, mode: 0o700 })
  const lock = join(dir, 'running.lock')
  try {
    await writeFile(lock, String(process.pid), { flag: 'wx', mode: 0o600 })
  } catch (error) {
    if (error.code === 'EEXIST') throw Error('知鲸已有生图任务，未重复提交。')
    throw error
  }
  let app
  try {
    const state = await readIndex(index)
    async function save() {
      const tmp = index + '.' + process.pid + '.tmp'
      await writeFile(tmp, JSON.stringify(state, null, 2), { mode: 0o600 })
      await rename(tmp, index)
    }
    let item = state.images.find(i => i.name === name)
    const existing = !!item
    if (!item && op === 'collect') throw Error('没有这个名称的知鲸生图请求。')
    if (item && op === 'generate' && item.fingerprint !== fingerprint) throw Error('该名称已有其他图片，请使用新的名称。')
    if (item && !item.request && op !== 'generate') throw Error('上次提交结果未知，请打开原对话，使用原名称、原提示词和原参考选项核对。相同请求不会重发。')
    const saved = await png(file)
    if (saved && item?.sha256 === hash(saved.bytes)) {
      return { ok: true, name, status: 'saved', file, width: saved.width, height: saved.height }
    }
    if (saved || await lstat(file).catch(e => { if (e.code !== 'ENOENT') throw e })) throw Error('同名文件已存在，未覆盖。')
    const folder = await realpath(downloads)
    await readdir(folder)
    app = await connect(false, signal)
    if ((await app.inspect()).loginRequired) throw Error('请先在豆包 App 登录。')
    if (!item?.request) {
      let reference
      if (!existing && pet) {
        const image = await png(character)
        if (!image || await realpath(character) !== character) throw Error('未找到有效的知鲸三视图。')
        reference = { path: character, size: image.bytes.length }
      }
      item ??= { name, fingerprint, pet, status: 'unconfirmed', request: null }
      const matched = existing ? await app.recover(state.chat, text, pet) : await app.submit(state.chat, text, reference, async () => {
        // Persist before the click. A lost acknowledgement must not trigger a second charge.
        state.images.push(item)
        await save()
      })
      if (!validId(matched.chat) || !validId(matched.request) || (state.chat && matched.chat !== state.chat)
          || state.images.some(i => i.request === matched.request)) {
        throw Error('豆包会话或请求编号异常，请核对原对话。')
      }
      state.chat = matched.chat
      item.request = matched.request
      item.status = 'pending'
      await save()
    }
    let before
    const result = await app.download(state.chat, item.request, existing, async () => {
      before = new Set(await readdir(folder))
    })
    if (!result) return { ok: true, name, status: 'pending', next: '用 collect 和原名称取回，不要重复生图。' }
    // Doubao replaces reserved filename characters (e.g. 16:9 → 16_9).
    const title = result.title.replace(/[\\/:*?"<>|]/g, '_').normalize('NFC')
    const image = await waitFor(async () => {
      const matches = (await readdir(folder)).filter(f => !before.has(f) && /\.png$/i.test(f)
        && basename(f, extname(f)).replace(/ ?\(\d+\)$/, '').normalize('NFC') === title)
      if (matches.length > 1) throw Error('多个同名下载，请在下载目录核对。')
      return matches.length ? png(join(folder, matches[0])) : undefined
    }, 20000, '未找到完整 PNG，请检查豆包下载目录，再按原名称 collect。', signal, 500)
    item.reply = result.reply
    item.sha256 = hash(image.bytes)
    await save()
    await writeFile(file, image.bytes, { flag: 'wx', mode: 0o600 })
    item.status = 'saved'
    await save()
    return { ok: true, status: 'saved', name, file, width: image.width, height: image.height }
  } finally {
    app?.close()
    await unlink(lock)
  }
}

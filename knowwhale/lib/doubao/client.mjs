// Image-only adapter for the local macOS Doubao desktop app (from doubao-cdp).
import { execFile } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, basename } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { promisify } from 'node:util'
import { chatUI } from './chat.mjs'

const run = promisify(execFile)
const app = '/Applications/Doubao.app'
const profile = join(homedir(), 'Library/Application Support/Doubao')

async function endpoint() {
  try {
    const [port, path] = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).trim().split('\n')
    if (!/^\d+$/.test(port) || !/^\/devtools\/browser\/[a-f0-9-]+$/i.test(path)) return
    const { stdout } = await run('/usr/sbin/lsof', ['-nP', '-a', '-iTCP:' + port, '-sTCP:LISTEN', '-Fpnc'])
    const pid = stdout.match(/^p(\d+)$/m)?.[1]
    if (!pid || !stdout.split('\n').includes('n127.0.0.1:' + port)) return
    const binary = await run('/bin/ps', ['-p', pid, '-o', 'comm='])
    if (binary.stdout.trim() !== app + '/Contents/Helpers/Doubao Browser.app/Contents/MacOS/Doubao Browser') return
    return { host: '127.0.0.1:' + port, path }
  } catch { return undefined }
}

export async function waitFor(fn, ms, message, signal, interval = 350) {
  const end = Date.now() + ms
  do {
    signal.throwIfAborted()
    const result = await fn()
    if (result) return result
    await sleep(interval, undefined, { signal })
  } while (Date.now() < end)
  if (message) throw Error(message)
}

async function findPage(start, signal) {
  if (process.platform !== 'darwin') throw Error('需要 macOS 豆包桌面版。')
  const running = await run('/usr/bin/pgrep', ['-x', 'Doubao']).then(() => true, e => {
    if (e.code === 1) return false
    throw e
  })
  if (!running) {
    if (!start) throw Error('豆包未运行，可用 start 启动。')
    signal.throwIfAborted()
    await run('/usr/bin/open', ['-a', app, '--args', '--remote-debugging-port=0',
      '--remote-debugging-address=127.0.0.1', '--saman-from-chat'])
  }
  const { host, path } = await waitFor(endpoint, start ? 12000 : 600,
    '未检测到豆包本机调试连接。若豆包已运行，请保留草稿，正常退出后用 start 启动。', signal)
  async function get(key) {
    const res = await fetch('http://' + host + '/json/' + key, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(3000)]), redirect: 'error',
    })
    return res.json()
  }
  if ((await get('version')).webSocketDebuggerUrl !== 'ws://' + host + path) throw Error('豆包调试端点不匹配。')
  return waitFor(async () => {
    const pages = (await get('list')).filter(t => t.type === 'page' && /^doubao:\/\/doubao-chat\/chat(?:[/?#]|$)/.test(t.url))
    if (pages.length > 1) throw Error('有多个豆包聊天页面，请仅保留一个。')
    const page = pages[0]
    if (!page) return
    if (page.webSocketDebuggerUrl !== 'ws://' + host + '/devtools/page/' + page.id) throw Error('豆包页面不匹配。')
    return page.webSocketDebuggerUrl
  }, 15000, '未找到豆包聊天页面。', signal)
}

export async function openDoubao(start, signal) {
  const url = await findPage(start, signal)
  signal.throwIfAborted()
  const socket = new WebSocket(url)
  let sequence = 0
  const pending = new Map()
  function close() {
    signal.removeEventListener('abort', close)
    for (const finish of pending.values()) finish({ error: true })
    socket.close()
  }
  signal.addEventListener('abort', close, { once: true })
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('豆包连接超时。')), 6000)
      socket.onopen = () => { clearTimeout(timer); resolve() }
      socket.onerror = () => { clearTimeout(timer); reject(Error('豆包连接失败。')) }
    })
    socket.onmessage = e => {
      const msg = JSON.parse(e.data)
      pending.get(msg.id)?.(msg)
    }
    await waitFor(() => page(() => !!document.querySelector('[contenteditable=true]')),
      15000, '等待豆包输入框超时。', signal)
    return { close, inspect, submit, download, recover }
  } catch (error) {
    close()
    throw error
  }

  function call(method, params) {
    signal.throwIfAborted()
    const id = ++sequence
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => finish({ error: true }), 8000)
      function finish(msg) {
        clearTimeout(timer)
        pending.delete(id)
        if (msg.error) reject(Error('豆包调用失败 ' + method))
        else resolve(msg.result)
      }
      pending.set(id, finish)
      socket.send(JSON.stringify({ id, method, params }))
    })
  }
  async function page(fn, ...params) {
    const result = await call('Runtime.evaluate', {
      expression: '(' + fn.toString() + ')(...' + JSON.stringify(params) + ')',
      returnByValue: true, awaitPromise: true, userGesture: true,
    })
    if (result.exceptionDetails) throw Error('豆包页面结构变化，请检查客户端。')
    if (result.result.value?.error) throw Error(result.result.value.error)
    return result.result.value
  }
  function inspect() {
    return page(() => ({
      loginRequired: !!document.querySelector('[data-testid=to_login_button]'),
      imageEntry: !!document.querySelector('[data-testid=skill_bar_button_3], [data-placeholder="描述你想要的图片"], [data-testid=skill_input_exit_button][data-value="3"]'),
    }))
  }
  async function openChat(chat) {
    await waitFor(() => page(chatUI, 'open', { chat }), 5000,
      chat ? '未找到知鲸专属对话，请在豆包中打开原对话。' : '无法打开新对话。', signal)
    await waitFor(() => page(chatUI, 'loaded', { chat }), 12000, '未核对到目标对话。', signal)
    await sleep(800, undefined, { signal })
  }
  async function submit(chat, text, reference, beforeSend) {
    await openChat(chat)
    const opts = { chat, text, keys: [] }
    const ui = op => page(chatUI, op, opts)
    await waitFor(() => ui('mode'), 8000, '无法打开图片生成入口。', signal)
    await waitFor(() => ui('focus'), 7000, '无法确认图片生成模式。', signal)
    if (reference) {
      const selector = await ui('file-input')
      if (!selector) throw Error('未找到唯一的图片上传控件。')
      const { root } = await call('DOM.getDocument')
      const { nodeId } = await call('DOM.querySelector', { nodeId: root.nodeId, selector })
      if (!nodeId || await ui('file-input') !== selector) throw Error('上传控件已变化。')
      await call('DOM.setFileInputFiles', { nodeId, files: [reference.path] })
      const key = { name: basename(reference.path), size: reference.size }
      opts.keys.push(key)
      const ack = await waitFor(() => ui('uploaded-file'), 30000, '未确认知鲸三视图附件，未发送。', signal)
      key.token = ack.token
      await waitFor(() => ui('refocus'), 6000, '无法回到图片输入框。', signal)
    }
    await call('Input.insertText', { text })
    await beforeSend()
    const { before } = await waitFor(() => ui('send'), 5000, '未核对到发送按钮，请检查豆包。', signal)
    return waitFor(() => page(chatUI, 'match', { chat, text, before, fresh: true, referenced: !!reference }),
      20000, '没有确认请求编号，请检查豆包原对话，勿自动重发。', signal)
  }
  async function recover(chat, text, referenced) {
    // Never type or click send when reconciling a lost acknowledgement.
    const matched = await page(chatUI, 'match', { chat, text, referenced })
    if (!matched) throw Error('请在豆包中打开原对话，未找到唯一匹配的提示词，未重新提交。')
    return matched
  }
  async function download(chat, request, reopen, snapshot) {
    if (reopen) await openChat(chat)
    return waitFor(async () => {
      await snapshot()
      return page(chatUI, 'download', { chat, request })
    }, 30000, null, signal, 1300)
  }
}

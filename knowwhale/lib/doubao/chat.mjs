// Adapted from doubao-cdp for the dedicated KnowWhale image conversation.
// Serialized by CDP. Every mutating action rechecks the route and rendered chat.
export function chatUI(op, opts = {}) {
  const { chat, text, request, reply, before = [] } = opts
  const query = (s, root = document) => root.querySelector(s)
  const all = (s, root = document) => [...root.querySelectorAll(s)]
  const route = location.pathname.replace(/\/$/, '')
  const id = /^\/chat\/([1-9]\d*)$/.exec(route)?.[1]
  const list =
    id && query('[data-message-list-conversation="' + id + '"] [data-testid=message-list]')
  const editor = all('[contenteditable=true]')
  const field = editor.length === 1 ? editor[0] : null
  const send = query('[data-testid=chat_input_send_button]')
  const cards = all('[data-testid=chat_input] [data-testid=attachment-image-card]')
  const active = query('[data-testid=chat_input] [data-testid=skill_input_exit_button][data-value]')
  const modeId = '3'
  const label = '图片生成'
  const rightMode = () =>
    active?.dataset?.value
      ? active.dataset.value === modeId
      : !!field?.querySelector?.(
          '[data-placeholder="描述你想要的图片"]'
        )
  const ready = field && !field.textContent && !send && cards.length === 0
  const fail = (error) => ({ error })
  const rows = () => all('[data-testid=send_message],[data-testid=receive_message]', list)
  const mid = (e) => query('[data-message-id]', e)?.dataset.messageId
  const isUser = (e) => e.dataset.testid === 'send_message'
  if (op === 'open') {
    if (chat && id === chat) return true
    if (!chat && route === '/chat' && ready) return true
    if (!ready) return fail('当前有草稿、附件或未就绪的输入框，请保留草稿并打开空白对话')
    if (chat) {
      const link = all('a[href]').find(
        (e) =>
          new URL(e.href, location.href).pathname === '/chat/' + chat &&
          new URL(e.href, location.href).host === location.host
      )
      if (!link) return false
      link.click()
    } else {
      const items = all('[role=button],button').filter(
        (b) => b.textContent.trim().startsWith('新对话') && b.textContent.includes('⌘')
      )
      if (items.length !== 1) return fail('找不到唯一的新对话入口，未发送')
      items[0].click()
    }
    return true
  }
  const keys = opts.keys || []
  const fileSelector = '[data-testid=chat_input] input[type=file][data-testid=upload-file-input]'
  // Each selection replaces input.files. Check the new file once, then keep checking
  // the ordered cards.
  const localCard = (card, key) => {
    if (query('[role=progressbar]', card)) return false
    return all('img', card).some((img) => {
      const name = card.getAttribute('aria-label') || img.alt
      const src = img.currentSrc || img.src
      if (
        name?.normalize('NFC') !== key.name.normalize('NFC') ||
        !img.complete ||
        !img.naturalWidth ||
        !/^(blob:|data:image[/])/.test(src)
      )
        return false
      if (!key.token) return true
      return token(src) === key.token
    })
  }
  // Keep thumbnail data inside the client. Distinguish equal basenames across directories.
  const token = (src) => {
    let h = 2166136261
    for (let j = 0; j < src.length; j++) h = Math.imul(h ^ src.charCodeAt(j), 16777619)
    return (h >>> 0).toString(16)
  }
  const verified = () =>
    cards.length === keys.length &&
    cards.every((card, i) =>
      localCard(card, keys[i])
    )
  if (op === 'match' || op === 'download') {
    if (chat && id !== chat)
      return fail('豆包已切换对话，已停止。回到项目对话后可用 collect 取回结果')
    if (!list) return false
    const messages = rows()
    const users = messages.filter(isUser)
    const matches = users.filter((e) => {
      if (request && !text) return mid(e) === request
      const value = query('[data-testid=message_text_content]', e)?.innerText.trim()
      return (
        value === '生成图片：' + text || (opts.referenced && value === text)
      )
    })
    // An existing request can only be collected by its exact ID. For legacy
    // chats without a saved ID, never guess between repeated prompts.
    if (!request && !opts.fresh && matches.length > 1)
      return fail('提示词对应多条消息，缺少资产记录，已停止取回结果')
    const target = request ? matches.find((e) => mid(e) === request) : matches.at(-1)
    if (!target) return false
    const key = mid(target)
    if (!/^[1-9]\d*$/.test(key || '')) return false
    if (!chat && users.length !== 1) {
      // Doubao can render the uploaded reference in a separate message
      // immediately before the text. No unrelated history is allowed.
      const attachment = opts.referenced && users.length === 2 && users[1] === target
        && messages[0] === users[0] && messages[1] === target
        && !query('[data-testid=message_text_content]', users[0])
        && query('[data-testid=edit_image_hover_tag_reference_btn]', users[0])
        && all('img', users[0]).length === 1
      if (!attachment) return fail('首次请求的对话已有其他消息，未自动绑定')
    }
    if (opts.fresh && (target !== users.at(-1) || before.includes(key))) return false
    if (op === 'match') return { chat: id, request: key }
    const answers = []
    for (const item of messages.slice(messages.indexOf(target) + 1)) {
      if (isUser(item)) break
      if (reply && mid(item) !== reply) continue
      const button = query(
        '[data-testid=message_image_content][data-finished=true] [data-testid=edit_image_hover_tag_download_btn]',
        item
      )
      if (!button && !item.querySelector('[data-finished=false]')) {
        const message = query('[data-testid=message_text_content]', item)?.innerText?.trim() || ''
        if (/^(?:图片生成失败|生成图片失败|图片生成被拒绝|图片生成已取消|本次图片生成失败)(?:[。！!，,：:\s]|$)/u.test(message))
          return fail(message.slice(0, 180))
      }
      if (button) answers.push({ button, key: mid(item) })
    }
    if (answers.length > 1) return fail('同一请求有多条媒体回复，无法唯一定位')
    const answer = answers[0]
    if (!answer || !/^[1-9]\d*$/.test(answer.key || '') || before.includes(answer.key)) return false
    const title = document.title.replace(/ - 豆包$/, '')
    answer.button.click()
    return { title, reply: answer.key }
  }
  if (chat ? !list || id !== chat || !rows().length : route !== '/chat') return false
  if (op === 'loaded') return true
  if (!field) return false
  if (['file-input', 'uploaded-file', 'refocus'].includes(op)) {
    if (field.textContent || !rightMode()) return fail('引用时生成模式或输入框已变化，未发送')
    if (op === 'file-input') {
      if (!verified()) return fail('上传前附件已变化，未发送')
      const inputs = all(fileSelector)
      return inputs.length === 1 && !inputs[0].disabled ? fileSelector : false
    }
    if (op === 'uploaded-file') {
      if (cards.length > keys.length) return fail('输入框有额外附件，未发送')
      const inputs = all(fileSelector),
        files = inputs[0]?.files,
        key = keys.at(-1)
      if (
        inputs.length !== 1 ||
        files?.length !== 1 ||
        files[0].name.normalize('NFC') !== key.name.normalize('NFC') ||
        files[0].size !== key.size ||
        !verified()
      )
        return false
      const img = all('img', cards.at(-1)).find((e) =>
        /^(blob:|data:image[/])/.test(e.currentSrc || e.src)
      )
      return { token: token(img.currentSrc || img.src) }
    }
    if (!verified()) return fail('参考图数量、顺序或内容不匹配，未发送')
    const scroller = query('.scroller', list)
    if (op === 'refocus') {
      if (scroller && scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop > 8) {
        scroller.scrollTop = scroller.scrollHeight
        return false
      }
      field.focus()
      return document.activeElement === field
    }
  }
  if (op === 'mode' || op === 'focus') {
    if (!ready) return fail('项目对话存在草稿、附件或未完成操作，未发送')
    if (op === 'mode' && list) {
      const scroller = query('.scroller', list)
      if (scroller && scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop > 8) {
        scroller.scrollTop = scroller.scrollHeight
        return false
      }
    }
    if (rightMode()) {
      if (op === 'focus') field.focus()
      return (
        document.body.innerText.match(/Seedream\s*[0-9.]+/)?.[0] ||
        label
      )
    }
    if (op === 'focus') return false
    if (active?.dataset?.value) {
      if (!['3', '17'].includes(active.dataset.value))
        return fail('当前处于其他技能，请先回到空白输入框')
      active.click()
      return false
    }
    const b = query('[data-testid=skill_bar_button_' + modeId + ']')
    if (b?.textContent.trim() !== label) return false
    b.click()
    return true
  }
  if (op === 'send') {
    if (!rightMode()) return fail('发送前生成模式已变化，未发送')
    if (!verified()) return fail('发送前参考图已变化，未发送')
    if (
      field.textContent !== text ||
      !send ||
      send.disabled ||
      send.getAttribute?.('aria-disabled') === 'true' ||
      send.ariaLabel !== '发送'
    )
      return false
    const ids = list ? rows().map(mid) : []
    if (ids.some((k) => !k)) return fail('无法识别历史消息，未发送')
    send.click()
    return { before: ids }
  }
  return fail('未知会话操作')
}

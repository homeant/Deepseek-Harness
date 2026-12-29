import { randomUUID } from 'node:crypto'
import path from 'node:path'

// Only describe known operations. Never read model-written reasons, paths,
// prompts or recalled notes aloud (the selected speaker may be remote).
function describe(exec, directory) {
  const args = exec.arguments ?? {}
  if (exec.name === 'skill' && args.name === 'doubao-image') return '要加载豆包画图技能吗？'
  if (exec.name === 'read_image' && typeof args.file_path === 'string'
      && path.dirname(args.file_path) === path.join(directory, 'doubao-image')
      && /^[\p{L}\p{N}_-]{1,64}\.png$/u.test(path.basename(args.file_path))) {
    return '要把这张豆包图片交给对话模型查看吗？'
  }
  if (exec.name !== 'knowwhale') return
  if (args.action === 'status') return '要查看知鲸的设置和探索概况吗？'
  if (args.action === 'recall') return '要查询知鲸的本机记忆和技能草稿吗？'
  if (args.action !== 'doubao_image') return
  switch (args.image_op) {
    case 'doctor': return '要检查豆包的生图连接吗？'
    case 'start': return '要启动豆包并开启本机调试连接吗？'
    case 'list': return '要查看最近的豆包图片清单吗？'
    case 'collect': return '要取回之前生成的豆包图片吗？'
    case 'generate': return args.pet_reference
      ? '要把绘图描述和知鲸三视图发给豆包生图吗？可能扣除额度。'
      : '要把绘图描述发给豆包生图吗？可能扣除额度。'
  }
}

// DSH retains its policy check and approval audit. Claim only prompts created
// by our own extra gate, for this agent's first (microphone) turn.
export function voiceApprovals({ agent, directory, conversation, signal, onApproval, inTurn }) {
  const requests = new Map()
  const outstanding = new Set()
  const lifetime = new AbortController()
  let current
  let tail = Promise.resolve()
  const reason = '请确认知鲸的语音工具请求。'
  function publish() {
    onApproval?.(outstanding.size > 0 || !!current, current)
  }
  function audit(event) {
    if (event.type === 'approval/asked') outstanding.add(event.data.id)
    else if (event.type === 'approval/decided') outstanding.delete(event.data.id)
    else return
    publish()
  }
  async function gate(exec, next) {
    const decision = await next()
    if (exec.agent !== agent || decision.kind !== 'allow'
        || ['web_search', 'web_fetch'].includes(exec.name)) return decision
    const line = describe(exec, directory)
    if (line && inTurn() && exec.callId && !exec.parent && onApproval) {
      requests.set(exec.callId, { name: exec.name, signal: exec.signal, line })
    }
    return { kind: 'ask', reason }
  }
  async function respond(req, next) {
    const entry = requests.get(req.callId)
    if (!entry || req.agent !== agent || req.toolName !== entry.name || req.signal !== entry.signal
        || req.reason !== reason || !inTurn()) return next()
    requests.delete(req.callId)
    const active = AbortSignal.any([signal, req.signal, lifetime.signal].filter(Boolean))
    // A single spoken answer must never release a batch of parallel calls.
    const ask = async () => {
      if (active.aborted || !inTurn()) return 'cancelled'
      const answer = await new Promise(resolve => {
        const abort = () => finish('cancelled')
        const timer = setTimeout(() => finish('manual'), 45000)
        function finish(value) {
          if (current?.finish !== finish) return
          clearTimeout(timer)
          active.removeEventListener('abort', abort)
          current = undefined
          publish()
          resolve(value)
        }
        active.addEventListener('abort', abort, { once: true })
        current = { id: randomUUID(), conversation, line: entry.line, finish }
        publish()
      })
      if (active.aborted || !inTurn()) return 'cancelled'
      if (answer === 'manual') return next()
      return answer === 'allow' ? 'allowed-once' : 'rejected'
    }
    const result = tail.then(ask)
    tail = result.catch(() => {})
    return result
  }
  return { gate, respond, audit, dispose: () => lifetime.abort() }
}

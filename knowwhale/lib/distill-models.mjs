import { request } from 'node:http'

// Addresses never come from a document, a model response or a browser request.
const LOCAL_MODELS = Object.freeze({
  q4: Object.freeze({ provider: 'llama.cpp', model: 'qwen3.5-27b', port: 8080 }),
  q5: Object.freeze({ provider: 'llama.cpp', model: 'qwen3.5-27b-uncensored-q5', port: 8081 }),
})

export function parseModelKey(key) {
  if (typeof key !== 'string' || key.length > 600) return null
  if (key === 'default') return { kind: 'default' }
  if (Object.hasOwn(LOCAL_MODELS, key)) return { kind: 'local', ...LOCAL_MODELS[key] }
  const m = /^dsh:([^/\s]+)\/([^\s]+)$/u.exec(key)
  return m ? { kind: 'dsh', provider: m[1], model: m[2] } : null
}

export async function withCatalogTimeout(promise) {
  let timer
  try {
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('读取 DSH 模型列表超时，请稍后重试。')), 10_000)
    })
    return await Promise.race([promise, timeout])
  } finally {
    clearTimeout(timer)
  }
}

export async function listDshModels(llm) {
  if (!llm?.listProviders || !llm?.listModels) throw new Error('无法读取 DSH 模型列表。')
  const providers = await llm.listProviders()
  const groups = await Promise.allSettled(providers.map(async ({ id }) => {
    const models = await withCatalogTimeout(llm.listModels(id))
    return models.map(({ id: model, name }) => ({
      key: `dsh:${id}/${model}`, provider: id, model, name,
    })).filter(item => parseModelKey(item.key)?.provider === id)
  }))
  return {
    choices: groups.flatMap(group => group.status === 'fulfilled' ? group.value : []),
    failed: groups.filter(group => group.status === 'rejected').length,
  }
}

// Connect directly to IPv4 loopback. Do not use proxy settings or follow redirects.
function localJson(port, path, body, signal) {
  const bytes = body ? Buffer.from(JSON.stringify(body)) : null
  return new Promise((resolve, reject) => {
    const req = request({
      hostname: '127.0.0.1', port, path, signal, agent: false,
      method: bytes ? 'POST' : 'GET',
      headers: bytes ? { 'Content-Type': 'application/json', 'Content-Length': bytes.length } : {},
    }, async res => {
      try {
        if (res.statusCode !== 200) throw new Error(`本机端口 ${port} 返回 HTTP ${res.statusCode}，请检查 llama-server。`)
        const chunks = []
        let length = 0
        for await (const chunk of res) {
          length += chunk.length
          if (length > 1024 * 1024) throw new Error('本机模型响应过大。')
          chunks.push(chunk)
        }
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')))
      } catch (error) {
        reject(error instanceof SyntaxError ? new Error('本机服务未返回有效 JSON。') : error)
        res.destroy()
      }
    })
    req.on('error', () => reject(new Error(`无法连接本机端口 ${port}，请检查 llama-server。`)))
    req.end(bytes)
  })
}

export async function checkLocal(key, signal, send = localJson) {
  const target = parseModelKey(key)
  if (target?.kind !== 'local') throw new Error('请先选择本机模型。')
  const { port, model } = target
  const result = await send(port, '/v1/models', null, signal)
  if (!Array.isArray(result?.data) || !result.data.some(entry => entry?.id === model)) {
    throw new Error(`端口 ${port} 未提供 ${model}，已停止发送摘录。`)
  }
  return { port, model }
}

export async function callLocal(key, system, prompt, signal, send = localJson) {
  const { port, model } = await checkLocal(key, signal, send)
  const response = await send(port, '/v1/chat/completions', {
    model, stream: false, temperature: 0.2, max_tokens: 1800,
    chat_template_kwargs: { enable_thinking: false },
    response_format: { type: 'json_object' },
    messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }],
  }, signal)
  if (response?.model !== model) throw new Error('本机返回的模型标识与所选模型不一致。')
  const choice = response.choices?.[0]
  if (choice?.finish_reason === 'length') throw new Error('模型输出被截断，请减少单次蒸馏的资料量。')
  const text = choice?.message?.content
  if (typeof text !== 'string' || !text.trim()) throw new Error('本机模型没有返回文字内容。')
  return text
}

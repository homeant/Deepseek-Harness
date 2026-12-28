// Only provider/model references are stored. DSH owns endpoints and credentials.
export function parseModelKey(key) {
  if (key === 'default') return { kind: 'default' }
  if (typeof key !== 'string' || /[\x00-\x1f\x7f]/u.test(key)) return null
  const match = /^dsh:([^/]+)\/(.+)$/u.exec(key)
  return match ? { kind: 'dsh', provider: match[1], model: match[2] } : null
}

export const MODEL_FIELDS = ['distillModel', 'desktopModel', 'chatterModel', 'voiceModel']

export function validSelection(field, key) {
  if (key === 'off') return field === 'desktopModel' || field === 'voiceModel'
  if (key === 'follow') return field === 'chatterModel'
  return Boolean(parseModelKey(key))
}

// Preserve exact legacy choices without guessing a provider from a model name.
// An unregistered route is shown as missing until explicitly reassigned.
export function migrateModels(settings) {
  const old = Array.isArray(settings.localModels) ? settings.localModels : [
    { key: 'q4', port: 8080, model: 'qwen3.5-27b' },
    { key: 'q5', port: 8081, model: 'qwen3.5-27b-uncensored-q5' },
  ]
  const legacy = new Map()
  for (const item of old) {
    if (!item || !/^(q[45]|local-[a-f0-9-]+)$/.test(item.key) || !Number.isInteger(item.port)
        || item.port < 1 || item.port > 65535 || typeof item.model !== 'string' || !item.model) continue
    legacy.set(item.key, 'dsh:local-llama-' + item.port + '/' + item.model)
  }
  if (!Object.hasOwn(settings, 'voiceModel')) {
    // Previously voice used the selected local chatter or story model.
    const key = settings.chatterModel && settings.chatterModel !== 'follow' ? settings.chatterModel : settings.desktopModel
    if (legacy.has(key)) settings.voiceModel = legacy.get(key)
    else if (settings.localModels && legacy.has('q4')) settings.voiceModel = legacy.get('q4')
  }
  for (const field of MODEL_FIELDS) {
    if (legacy.has(settings[field])) settings[field] = legacy.get(settings[field])
  }
  delete settings.localModels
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
  const providers = await withCatalogTimeout(llm.listProviders())
  const groups = await Promise.allSettled(providers.map(async ({ id, name }) => {
    const models = await withCatalogTimeout(llm.listModels(id))
    return models.map(item => ({
      key: 'dsh:' + id + '/' + item.id, provider: id, providerName: name || id,
      model: item.id, name: item.name || item.id,
    })).filter(item => parseModelKey(item.key)?.provider === id)
  }))
  return {
    choices: groups.flatMap(group => group.status === 'fulfilled' ? group.value : []),
    failed: groups.filter(group => group.status === 'rejected').length,
  }
}

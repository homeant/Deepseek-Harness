import { createHash } from 'node:crypto'
import { checkFetchUrl } from './web.mjs'

export function providerUrl(input) {
  const url = new URL(input)
  if (url.protocol !== 'https:' || !checkFetchUrl(url.href).ok ||
      url.username || url.password || url.search || url.hash || url.href.length > 512) {
    throw new Error('Invalid provider URL')
  }
  const root = url.pathname.replace(/\/+$/, '').replace(/\/audio\/speech$/, '')
  return url.origin + (root || '/v1')
}

export function providerModelId(address, name, provider = '') {
  return 'provider:' + createHash('sha256').update(JSON.stringify([providerUrl(address), name, provider])).digest('hex').slice(0, 24)
}

// A named DSH credential can only go to the URL from that same registered
// profile. Never accept an environment variable name or record key from the UI.
export function ttsProviders(ctx) {
  function profiles() {
    const llm = ctx.get('llm')
    const settings = ctx.get('settings')
    if (!llm?.listConfigurableProviders || !settings?.describe) return []
    const sections = settings.describe({ redactSecrets: true })
    const active = new Set(llm.listProviders().map(item => item.id))
    const profiles = []
    for (const entry of llm.listConfigurableProviders()) {
      if (!active.has(entry.provider) || entry.error) continue
      let profile = sections.find(item => item.ns === entry.settingsNs)?.value
      for (const key of entry.settingsPath) profile = profile?.[key]
      if (!profile || typeof profile.apiKeyEnv !== 'string' || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(profile.apiKeyEnv)) continue
      // An environment override could change the destination. Only use an
      // explicitly configured URL or an unambiguous provider default.
      const base = profile.baseURL || (!entry.baseURLEnv?.length && entry.defaultBaseURL)
      if (!base) continue
      try {
        profiles.push({ id: entry.provider, name: entry.displayName || entry.provider,
          address: providerUrl(base), ref: profile.apiKeyEnv })
      } catch { /* Local or unsupported provider. */ }
    }
    return profiles
  }

  function record(model) {
    const id = providerModelId(model.address, model.name, model.provider)
    if (model.provider || id !== model.id) throw new Error('Provider changed')
    return 'knowwhale/tts-' + id.slice('provider:'.length)
  }

  return {
    list: () => profiles().map(({ id, name, address }) => ({ id, name, address })),
    async resolve(model) {
      const store = ctx.get('credentials')
      if (model.provider) {
        const bound = profiles().find(item => item.id === model.provider && item.address === model.address)
        if (!bound) throw new Error('Provider changed')
        const key = (await store.resolve(bound.ref))?.value
        if (!key) throw new Error('Missing provider key')
        return key
      }
      if (!model.hasKey) return ''
      const key = (await store.readRecord(record(model)))?.key
      if (!key) throw new Error('Missing speech key')
      return key
    },
    async save(model, key) {
      await ctx.get('credentials').modifyRecord(record(model), async () => ({ kind: 'api-key', key }))
    },
    async remove(model) {
      if (!model.provider && model.hasKey) await ctx.get('credentials').deleteRecord(record(model))
    },
  }
}

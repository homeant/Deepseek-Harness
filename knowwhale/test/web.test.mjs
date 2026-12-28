import test from 'node:test'
import assert from 'node:assert/strict'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

import { ExplorerService, ExplorerError } from '../lib/explorer.mjs'
import { checkFetchUrl, htmlToText } from '../lib/web.mjs'
import { makeTool } from '../index.js'

const tempDirs = []

async function makeTemp(prefix) {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

test.after(async () => {
  for (const dir of tempDirs) await fsp.rm(dir, { recursive: true, force: true })
})

function fakeWeb() {
  return {
    calls: [],
    async search(request) {
      this.calls.push(['search', request])
      return {
        content: 'fish search summary',
        sources: [
          { url: 'https://docs.example/fish', title: 'Fish Docs', snippet: 's'.repeat(700), publishedAt: '2026-12-01' },
          { url: 'https://docs.example/fish', title: 'Duplicated', snippet: 'dup' },
          { url: 'https://docs.example/shark', title: 'Shark Docs', snippet: 'shark body', summary: 'm'.repeat(900) },
        ],
        truncated: false,
      }
    },
    async fetch(request) {
      this.calls.push(['fetch', request])
      return {
        url: request.url,
        statusCode: 200,
        body: {
          kind: 'html',
          content: '<html><head><title>Fishing Notes</title><style>p{color:red}</style></head><body><h1>Fishing</h1><p>Hello&nbsp;world</p><script>alert(1)</script></body></html>',
        },
        truncated: false,
      }
    },
  }
}

test('fetch url guard blocks local, private and non-http urls', () => {
  assert.equal(checkFetchUrl('https://example.com/a').ok, true)
  for (const bad of ['', 'not a url', 'file:///etc/passwd', 'javascript:alert(1)', 'http://localhost:8080', 'http://127.0.0.1/x', 'http://10.0.0.5', 'http://192.168.1.2', 'http://169.254.169.254/latest', 'http://[::1]/', 'http://[fd00::1]/', 'http://printer.local']) {
    assert.equal(checkFetchUrl(bad).ok, false, `should reject ${bad}`)
  }
})

test('htmlToText drops scripts, styles and tags', () => {
  const text = htmlToText('<html><head><title>T</title><style>x</style></head><body><p>Hello</p><script>alert(1)</script><p>World</p></body></html>')
  assert.match(text, /Hello/)
  assert.match(text, /World/)
  assert.equal(text.includes('alert(1)'), false)
  assert.equal(text.includes('color:red'), false)
})

test('searchWeb reuses the DSH web service and bounds results', async () => {
  const dataDir = path.join(await makeTemp('dyx-web-data-'), 'explorer')
  const skillsDir = await makeTemp('dyx-web-skills-')
  const web = fakeWeb()
  const service = new ExplorerService({
    dataDir,
    skillsDir,
    scheduler: false,
    services: { web: () => web, selection: () => ({ provider: 'mock', model: 'mock-1' }) },
  })
  await service.ready

  const result = await service.searchWeb({ query: '  fish   notes ', limit: 2 })
  assert.equal(result.ok, true)
  assert.equal(result.query, 'fish notes')
  assert.equal(result.sources.length, 2)
  assert.equal(result.truncated, true)
  assert.equal(web.calls[0][1].query, 'fish notes')
  assert.equal(web.calls[0][1].maxResults, 2)
  assert.equal(web.calls[0][1].llmProvider, 'mock')
  assert.ok(result.sources[0].snippet.length <= 500)

  await assert.rejects(() => service.searchWeb({ query: '   ' }), ExplorerError)

  const fetched = await service.fetchWeb({ url: 'https://example.com/page' })
  assert.equal(fetched.ok, true)
  assert.equal(fetched.statusCode, 200)
  assert.equal(fetched.title, 'Fishing Notes')
  assert.match(fetched.text, /Hello world/)
  assert.equal(fetched.text.includes('alert(1)'), false)

  await assert.rejects(() => service.fetchWeb({ url: 'http://127.0.0.1/secret' }), ExplorerError)
})

test('search and fetch fail softly without a web service or provider error', async () => {
  const dataDir = path.join(await makeTemp('dyx-web-data2-'), 'explorer')
  const skillsDir = await makeTemp('dyx-web-skills2-')
  const service = new ExplorerService({ dataDir, skillsDir, scheduler: false, services: {} })
  await service.ready
  await assert.rejects(() => service.searchWeb({ query: 'fish' }), error => error.code === 'WEB_UNAVAILABLE')
  await assert.rejects(() => service.fetchWeb({ url: 'https://example.com' }), error => error.code === 'WEB_UNAVAILABLE')

  const failing = { search: async () => { throw new Error('provider down') }, fetch: async () => { throw new Error('fetch down') } }
  const service2 = new ExplorerService({ dataDir: path.join(await makeTemp('dyx-web-data3-'), 'explorer'), skillsDir: await makeTemp('dyx-web-skills3-'), scheduler: false, services: { web: () => failing } })
  await service2.ready
  await assert.rejects(() => service2.searchWeb({ query: 'fish' }), error => error.code === 'WEB_SEARCH_FAILED' && /provider down/.test(error.message))
  await assert.rejects(() => service2.fetchWeb({ url: 'https://example.com' }), error => error.code === 'WEB_FETCH_FAILED')
})

test('knowwhale tool exposes search and fetch actions', async () => {
  const dataDir = path.join(await makeTemp('dyx-web-data4-'), 'explorer')
  const skillsDir = await makeTemp('dyx-web-skills4-')
  const web = fakeWeb()
  const service = new ExplorerService({ dataDir, skillsDir, scheduler: false, services: { web: () => web } })
  await service.ready
  const tool = makeTool(service)
  assert.equal(tool.name, 'knowwhale')
  assert.ok(tool.parameters.properties.action.enum.includes('search'))
  assert.ok(tool.parameters.properties.action.enum.includes('fetch'))
  const searched = await tool.execute({ action: 'search', query: 'fish', limit: 1 }, { signal: new AbortController().signal })
  assert.equal(searched.ok, true)
  assert.equal(searched.sources.length, 1)
  const fetched = await tool.execute({ action: 'fetch', url: 'https://example.com/page' }, { signal: new AbortController().signal })
  assert.equal(fetched.ok, true)
  assert.match(fetched.text, /Fishing/)
})

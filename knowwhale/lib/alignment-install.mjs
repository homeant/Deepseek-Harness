import { createHash } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import { mkdir, mkdtemp, rename, rm, stat } from 'node:fs/promises'
import { execFile } from 'node:child_process'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'

const run = promisify(execFile)
const tts = fileURLToPath(new URL('../tts/', import.meta.url))
export const modelName = 'Qwen3-ForcedAligner-0.6B-8bit'
const source = 'https://huggingface.co/mlx-community/' + modelName + '/resolve/0e1a68e91d815300c7c9754b2a7639378b23db15/'
export const files = [
  ['config.json', 6940, '8dc126e1a4ac001acb02f3a9ca6277c8a20a25485fde293bc99eeab3aedc604d'],
  ['merges.txt', 1671853, '8831e4f1a044471340f7c0a83d7bd71306a5b867e95fd870f74d0c5308a904d5'],
  ['model.safetensors.index.json', 79108, '766eb50873855eeb4d95ab92def358cfd173bfc8c7aabd8635ababa1edf6db79'],
  ['preprocessor_config.json', 330, '45e120a4eda2c20c5d7f2ea9354e63536bf35e27aa573fb7cdf78017b378770d'],
  ['tokenizer_config.json', 12666, '3ab80063f8511deb9566e6ad438d17b7a6277fcffd52d92854112f19d36bd81c'],
  ['vocab.json', 2776833, 'ca10d7e9fb3ed18575dd1e277a2579c16d108e32f27439684afa0e10b1440910'],
  ['model.safetensors', 1271924386, 'be19ef8ac4326d032e7673342930b14c2df30bd68c1632493b0f563e30829f91'],
]
export const totalBytes = files.reduce((sum, [, size]) => sum + size, 0)

export async function hasModel(dir) {
  for (const [name, size] of files) {
    const info = await stat(join(dir, name)).catch(() => null)
    if (!info?.isFile() || info.size !== size) return false
  }
  return true
}

async function matches(path, size, digest, signal) {
  const info = await stat(path).catch(() => null)
  if (!info?.isFile() || info.size !== size) return false
  const hash = createHash('sha256')
  for await (const block of createReadStream(path, { signal, highWaterMark: 1024*1024 })) hash.update(block)
  return hash.digest('hex') === digest
}

// Every URL, expected length and digest comes from this module. Requests from
// the panel can never choose an executable, download URL or write destination.
export async function download(url, destination, size, digest, signal, progress, request = fetch) {
  const response = await request(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(1800000)]) })
  if (!response.ok || !response.body || !response.url.startsWith('https://')) {
    await response.body?.cancel()
    throw new Error('download')
  }
  const hash = createHash('sha256')
  let received = 0
  await pipeline(response.body, async function* (source) {
    for await (const block of source) {
      received += block.length
      if (received > size) throw new Error('integrity')
      hash.update(block)
      progress(received)
      yield block
    }
  }, createWriteStream(destination, { flags: 'wx', mode: 0o600 }), { signal })
  if (received !== size || hash.digest('hex') !== digest) throw new Error('integrity')
}

export async function prepareModel(dir, installRoot, signal, report) {
  let complete = 0
  for (const [name, size, digest] of files) {
    signal.throwIfAborted()
    const file = join(dir, name)
    if (!await matches(file, size, digest, signal)) {
      if (!installRoot) throw new Error('invalid')
      report('download', complete)
      const staging = await mkdtemp(join(installRoot, '.download-'))
      try {
        const target = join(staging, name)
        await download(source+name, target, size, digest, signal, n => report('download', complete+n))
        signal.throwIfAborted()
        await rename(target, file)
      } finally {
        await rm(staging, { recursive: true, force: true })
      }
    }
    complete += size
    report('verify', complete)
  }
}

// When the user has no TTS environment, create an independent Python 3.12
// environment. Keep uv private to this install, without changing PATH or TTS.
export async function installRuntime(base, signal) {
  await mkdir(base, { recursive: true, mode: 0o700 })
  const tmp = await mkdtemp(join(base, '.tools-'))
  const options = { signal, timeout: 900000, cwd: tmp, env: { ...process.env, UV_NO_CONFIG: '1' } }
  try {
    const wheel = join(tmp,'uv.whl')
    const url = 'https://files.pythonhosted.org/packages/5a/cb/1dbd857137f9ecffad30f0c2349dfa21d9f54f2677c2f484770942578b68/uv-0.6.16-py3-none-macosx_11_0_arm64.whl'
    await download(url, wheel, 15301092, '64eb34dcb72fc4b97c634f6b0efea82efe0132ecb47aaebdda29d20befe40b83', signal, () => {})
    await run('/usr/bin/unzip', ['-j',wheel,'uv-0.6.16.data/scripts/uv'], options)
    const uv = join(tmp,'uv')
    const venv = join(base,'venv')
    const python = join(venv,'bin/python')
    if (!await stat(python).catch(() => null)) {
      await run(uv, ['venv','--python','3.12','--python-preference','only-managed',venv], options)
    }
    await run(uv, ['pip','install','--only-binary',':all:','--python',python,'-r',join(tts,'requirements.lock')], options)
    return python
  } finally {
    await rm(tmp, { recursive: true, force: true })
  }
}

export async function checkRuntime(python, dir, signal) {
  const { stdout } = await run(python, ['-I',join(tts,'align.py'),dir,'--check'], {
    signal, timeout: 60000, env: { ...process.env, HF_HUB_OFFLINE: '1', TRANSFORMERS_OFFLINE: '1' },
  })
  if (!stdout.trim().endsWith('ready')) throw new Error('runtime')
}

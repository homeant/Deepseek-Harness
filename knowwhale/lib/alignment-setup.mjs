import { access, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { constants, existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { isAbsolute, join, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import { modelName, totalBytes, hasModel, prepareModel, installRuntime, checkRuntime } from './alignment-install.mjs'
import { startAligner } from '../desktop/alignment.cjs'

const executable = path => access(path, constants.X_OK).then(() => true, () => false)
const badRequest = message => Object.assign(new Error(message), { code: 'BAD_REQUEST' })
const supported = process.platform === 'darwin' && process.arch === 'arm64'

export class AlignmentSetup {
  constructor(dataDir, options = {}) {
    this.home = options.home ?? homedir()
    this.supported = options.supported ?? supported
    this.file = join(dataDir,'alignment.json')
    this.base = join(this.home,'.local/share/knowwhale-alignment')
    this.managed = join(this.base,modelName)
    this.defaultDir = join(this.home,'Models',modelName)
    this.ttsPython = join(this.home,'.local/share/knowwhale-tts/venv/bin/python')
    this.python = join(this.base,'venv/bin/python')
    this.ops = { prepareModel, installRuntime, checkRuntime, hasModel, startAligner, ...options.ops }
    this.config = { enabled: true }
  }

  async load() {
    if (!this.supported) return
    try {
      const { dir, enabled, dedicated } = JSON.parse(await readFile(this.file,'utf8'))
      if (typeof enabled === 'boolean' && (!dir || typeof dir === 'string' && isAbsolute(dir))) {
        this.config = { dir, enabled, dedicated: dedicated === true }
      }
    } catch (err) {
      if (err.code !== 'ENOENT') this.config.enabled = false
    }
    await this.inspect()
    // Only auto-enable the legacy installation. A cancelled download may
    // have left all managed files on disk without passing the runtime test.
    if (!this.config.dir && this.dir === this.managed) this.config.enabled = false
  }

  async inspect() {
    const config = this.config
    let dir = config.dir || this.defaultDir
    let installed = await this.ops.hasModel(dir)
    if (!config.dir && !installed) {
      dir = this.managed
      installed = await this.ops.hasModel(dir)
    }
    const runtime = config.dedicated ? this.python : this.ttsPython
    const runtimeReady = await executable(runtime)
    if (config !== this.config) return
    if (dir !== this.dir || !installed || !runtimeReady) {
      this.worker?.close()
      this.verified = null
    }
    this.dir = dir
    this.installed = installed
    this.runtime = runtime
    this.runtimeReady = runtimeReady
  }

  async save(config, signal) {
    const temp = this.file+'.'+randomUUID()
    try {
      await writeFile(temp, JSON.stringify(config), { mode: 0o600, flag: 'wx', signal })
      signal?.throwIfAborted()
      await rename(temp,this.file)
    } finally {
      await rm(temp,{force:true})
    }
    this.worker?.close()
    this.config = config
    this.failure = null
    await this.inspect()
  }

  warm() {
    if (!this.supported || !this.config.enabled || !this.installed || !this.runtimeReady || this.disposed) return
    if (this.failure === 'invalid') return
    if (this.worker) return this.worker
    if (!existsSync(join(this.dir,'model.safetensors')) || !existsSync(this.runtime)) return
    const onClose = failed => {
      this.worker = null
      if (failed) {
        this.failure = 'runtime'
        this.verified = null
      }
    }
    try { this.worker = this.ops.startAligner(this.runtime, this.dir, onClose) }
    catch { onClose(true) }
    return this.worker
  }

  status() {
    const state = !this.supported ? 'unsupported' : !this.installed ? 'missing'
      : !this.runtimeReady ? 'needsRuntime' : !this.config.enabled ? 'disabled'
      : ['invalid','runtime'].includes(this.failure) ? 'fault'
      : this.worker?.ready ? 'running' : this.worker ? 'loading' : 'standby'
    return { state, enabled: this.config.enabled && !!this.installed && !!this.runtimeReady,
      dir: this.dir, defaultDir: this.defaultDir, managed: this.managed, totalBytes,
      runtimeReady: this.runtimeReady, dedicated: !!this.config.dedicated,
      error: this.failure, verified: this.verified === this.dir && !!this.installed,
      progress: this.job?.progress }
  }

  async action({ operation, directory }) {
    if (!this.supported || this.disposed) return this.status()
    if (operation === 'status') {
      if (!this.job) await this.inspect()
      return this.status()
    }
    if (operation === 'cancel') {
      if (this.job?.progress.phase !== 'saving') this.job?.controller.abort()
      return this.status()
    }
    if (this.job) return this.status()
    if (!['install','select','verify','enable','disable'].includes(operation)) throw badRequest('无效的口型设置操作')
    let dir = this.dir
    if (operation === 'select') {
      if (typeof directory !== 'string' || !directory.trim() || directory.length > 1024 ||
          /[\x00-\x1f]/.test(directory) || !/^(~\/|\/)/.test(directory.trim())) {
        throw badRequest('请输入模型文件夹的绝对路径或以 ~/ 开头的路径。')
      }
      dir = resolve(directory.trim().replace(/^~\//, () => this.home+'/'))
    }
    const previousFailure = this.failure
    const repair = previousFailure === 'runtime'
    const replaceModel = previousFailure === 'invalid'
    const job = this.job = { controller: new AbortController() }
    const { signal } = job.controller
    const report = (phase, bytes = 0) => { job.progress = { phase, bytes } }
    report('verify')
    job.done = (async () => {
      if (operation === 'disable') {
        report('saving')
        return this.save({ ...this.config, enabled: false },signal)
      }
      const install = operation === 'install'
      if (install && (!this.installed || replaceModel)) dir = this.managed
      const download = install && dir === this.managed
      if (download) await mkdir(dir,{recursive:true,mode:0o700})
      await this.ops.prepareModel(dir, download ? this.base : null, signal, report)
      signal.throwIfAborted()
      let python = this.runtime
      if (!await executable(python) || (install || operation === 'select') && repair) {
        if (!install && operation !== 'select') throw new Error('runtime')
        report('runtime')
        python = await this.ops.installRuntime(this.base, signal)
      }
      report('test')
      await this.ops.checkRuntime(python, dir, signal)
      signal.throwIfAborted()
      if (operation !== 'verify') {
        report('saving')
        await this.save({ enabled: true, dir, dedicated: python === this.python },signal)
      }
      this.failure = null
      this.verified = dir
    })().catch(error => {
      if (signal.aborted) {
        this.failure = previousFailure
      } else {
        this.failure = error.code === 'ENOSPC' ? 'space' : ['invalid','integrity','runtime'].includes(error.message)
          ? error.message : ({ test: 'runtime', runtime: 'runtime', download: 'download', saving: 'save' })[job.progress.phase] || 'invalid'
        if (operation === 'select' && dir !== this.dir && this.failure === 'invalid') this.failure = 'selection'
        if (dir === this.dir) {
          this.verified = null
          if (this.failure === 'invalid') this.worker?.close()
        }
      }
    }).finally(() => { this.job = null })
    return this.status()
  }

  async dispose() {
    this.disposed = true
    this.worker?.close()
    this.job?.controller.abort()
    await this.job?.done
  }
}

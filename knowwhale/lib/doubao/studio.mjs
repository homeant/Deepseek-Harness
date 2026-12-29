import { randomUUID } from 'node:crypto'
import { constants, lstat, mkdir, open, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { doubaoImage } from './image.mjs'
import { checkEncoder, makeMotion } from './matte.mjs'

const day = 24 * 60 * 60 * 1000
const props = ['小海螺', '小鲸鱼玩偶', '奶茶', '星星灯', '粉色花束', '贝壳包', '小布熊', '红苹果', '纸船', '小雪球']
const sequences = [
  ['抱着', '摇摆', '双手捧在腰间，收进怀里，向左倾身，歪头闭眼抱紧'],
  ['举起', '欢呼', '捧在胸前，稍稍屈膝，双手举至额前，踮脚高举欢笑'],
  ['捧着', '鞠躬', '捧在胸前，低头微笑，上身前倾，闭眼深鞠躬'],
  ['拿着', '招手', '左手抱好道具右手垂下，右手抬到肩旁，手心靠向脸颊，向外挥手眨眼'],
  ['抱着', '躲猫猫', '捧在胸前，抬到下巴，遮住嘴巴，遮住一只眼睛偷看'],
  ['捧着', '送给你', '藏在身侧，转到身前，捧至胸口，双手向观众递出微笑'],
  ['抱着', '踢腿', '双脚并拢，重心移向左脚，屈右膝，向右前方踢出小靴子'],
  ['举着', '转身', '面向观众，向左转四十五度，向左侧身，略背对观众回头笑'],
]
const designs = sequences.flatMap(([start, end, poses]) => props.map(prop => ({
  name: start + prop + end, prop, poses,
})))

function storyboard({ prop, poses }) {
  return '只生成一张正方形 1:1 的二维逐帧动画精灵图。参考图只用于锁定知鲸的长相、比例、服饰、发饰和画风，不要画三视图。' +
    '画面严格按田字形分成等大的 2 行 2 列，不画分隔线。每格中央一个完整的知鲸，四个角色等高，头到脚占格高约 76%，鞋底距格底 10%，四周留绿边，绝不跨格。' +
    '背景全部是纯亮绿 #00ff00，不要阴影、文字、边框、地面、装饰或飘散特效。角色和道具不用绿色。' +
    '四格是同一个动作的四种明显不同的连续姿势，始终手持同一个' + prop + '，道具接触身体。左上、右上、左下、右下依次为：' + poses + '。'
}

export class MotionStudio {
  constructor(dataDir, clock, { image = doubaoImage, encode = makeMotion, check = checkEncoder } = {}) {
    this.dataDir = dataDir
    this.dir = join(dataDir, 'motions')
    this.index = join(this.dir, 'library.json')
    this.clock = clock
    this.image = image
    this.encode = encode
    this.check = check
    this.items = []
    this.nextAsk = 0
    this.writes = Promise.resolve()
  }

  file(id) { return join(this.dir, id + '.webm') }

  async load() {
    const raw = await readFile(this.index, 'utf8').catch(error => {
      if (error.code !== 'ENOENT') throw error
    })
    if (raw === undefined) return
    const { nextAsk, last, items } = JSON.parse(raw)
    if (!Array.isArray(items) || !Number.isSafeInteger(nextAsk)) throw Error('动作索引异常')
    this.nextAsk = nextAsk
    this.last = last
    for (const item of items) {
      if (typeof item?.id !== 'string' || !/^[a-f0-9-]{36}$/.test(item.id) || !designs.some(d => d.name === item.name)) continue
      const stat = await lstat(this.file(item.id)).catch(() => null)
      if (stat?.isFile() && stat.size) this.items.push({
        id: item.id, name: item.name,
        learnedAt: Number.isSafeInteger(item.learnedAt) ? item.learnedAt : Math.round(stat.mtimeMs),
      })
    }
  }

  clips() {
    return this.items.map(({ id, name }) => ({ id, name, url: pathToFileURL(this.file(id)).href }))
  }

  async preview(id) {
    if (!this.items.some(item => item.id === id)) return null
    let handle
    try {
      handle = await open(this.file(id), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
      const stat = await handle.stat()
      if (!stat.isFile() || !stat.size || stat.size > 16 * 1024 * 1024) return null
      return await handle.readFile()
    } catch (error) {
      if (['ENOENT', 'ELOOP'].includes(error.code)) return null
      throw error
    } finally {
      await handle?.close()
    }
  }

  // Queue only the index changes. A slow drawing must not block deletion,
  // or put a removed item back when its own encode completes.
  edit(change) {
    const result = this.writes.then(change)
    this.writes = result.catch(() => {})
    return result
  }

  remove(id) {
    return this.edit(async () => {
      const previous = this.items
      if (!previous.some(item => item.id === id)) return false
      await this.save(previous.filter(item => item.id !== id))
      try {
        await unlink(this.file(id))
      } catch (error) {
        if (error.code !== 'ENOENT') {
          await this.save(previous)
          throw error
        }
      }
      return true
    })
  }

  async save(items = this.items) {
    await mkdir(this.dir, { recursive: true, mode: 0o700 })
    const temp = this.index + '.' + randomUUID()
    await writeFile(temp, JSON.stringify({ nextAsk: this.nextAsk, last: this.last, items }), { mode: 0o600 })
    await rename(temp, this.index)
    this.items = items
  }

  async offer(key, manual, signal) {
    if (this.disabled || this.busy || (!manual && this.clock() < this.nextAsk)) return null
    this.busy = true
    this.pending = null
    try {
      const unseen = designs.filter(d => !this.items.some(i => i.name === d.name))
      const choices = unseen.length > 1 ? unseen.filter(d => d.name !== this.last) : unseen
      if (!choices.length) return null
      await this.check(signal)
      const design = choices[Math.floor(Math.random() * choices.length)]
      this.last = design.name
      this.nextAsk = this.clock() + day
      await this.edit(() => this.save())
      signal.throwIfAborted()
      const id = randomUUID()
      this.pending = { id, key, design, expires: this.clock() + 120000 }
      return { id, line: '我想学' + design.name + '。能发三视图给豆包画一张吗？可能扣额度。' }
    } finally {
      this.busy = false
    }
  }

  async answer({ id, expectedModel, answer }, signal) {
    const task = this.pending
    if (!task || id !== task.id || expectedModel !== task.key || this.clock() >= task.expires) throw Error('动作提议已失效')
    this.pending = null // consume synchronously, before any external call
    if (answer !== 'allow') return null
    signal.throwIfAborted()
    this.busy = true
    const { design } = task
    const label = '动作_' + id
    const target = this.file(id)
    const temp = target + '.part'
    let stage = 'image'
    try {
      let result = await this.image(this.dataDir, {
        image_op: 'generate', label, pet_reference: true, prompt: storyboard(design),
      }, signal)
      for (let i = 0; i < 4 && result.status === 'pending'; i++) {
        signal.throwIfAborted()
        result = await this.image(this.dataDir, { image_op: 'collect', label }, signal)
      }
      if (result.status !== 'saved') return { line: '还没取到动作图，请查看豆包原对话。我不会重复提交。' }
      stage = 'matte'
      await this.encode(result, temp, signal)
      signal.throwIfAborted()
      await rename(temp, target)
      await this.edit(() => this.save([...this.items, { id, name: design.name, learnedAt: this.clock() }]))
      return { saved: true, line: '我学会了' + design.name + '，下次表演给你看！' }
    } catch {
      await unlink(temp).catch(() => {})
      return { line: stage === 'image' ? '没能取回图片，请检查豆包连接和原对话。不会重发。'
        : '这张图没能做成合格的透明动画。已保留原图，不会重画。' }
    } finally {
      this.busy = false
    }
  }
}

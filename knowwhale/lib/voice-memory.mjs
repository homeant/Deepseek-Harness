import { oneLine, redactSecrets } from './text.mjs'

const segmenter = new Intl.Segmenter('zh', { granularity: 'word' })
const filler = new Set((
  '我 你 他 它 我们 你们 我的 你的 这个 那个 哪个 这些 那些 什么 怎么 怎么样 如何 为什么 多少 哪些 哪里 有没有 可以 能不能 ' +
  '的 了 过 是 在 有 和 对 给 把 帮 请 吗 呢 吧 啊 还 都 想 我想 说 讲 问 看 一下 说说 讲讲 看看 告诉 介绍 知道 了解 ' +
  '今天 现在 最近 之前 上次 记得 回忆 记忆 探索 关于 有关 项目 资料 内容 文件 笔记 情况 相关 问题 你好 谢谢 ' +
  '的是 过的 说的 见过 请问 刚才 东西 帮忙 查 查查 查找 聊聊 到 里 那 能 要 用 该 下 ' +
  'a an the of my your do you about what how is are tell me remember please hi hello'
).split(' '))
const secondary = new Set(['部署', '安装', '启动', '配置', '使用', '功能', '步骤', '流程', '方式', '时间', '文档'])

function normalize(text) {
  return text.normalize('NFKC').toLowerCase()
}

function keywords(question) {
  const terms = new Set()
  // ICU often splits project names like 知鲸 and 小红书 into single characters.
  let phrase = ''
  for (const { segment, isWordLike } of segmenter.segment(normalize(question))) {
    if (!isWordLike || filler.has(segment) || /^\d+$/.test(segment)) {
      phrase = ''
      continue
    }
    const han = /^\p{Script=Han}+$/u.test(segment)
    phrase = han ? (phrase + segment).slice(-12) : ''
    if (segment.length > 1) terms.add(segment)
    if (phrase.length > 1) terms.add(phrase)
    if (phrase.length > 2 && segment.length === 1) terms.add(phrase.slice(-2))
  }
  return [...terms].slice(0, 32)
}

function contains(text, term) {
  // Avoid matching AI in "mail", or Go in "Google".
  if (/^[a-z]{2,3}$/.test(term)) return new RegExp('\\b' + term + '\\b').test(text)
  return text.includes(term)
}

function excerpt(value, limit, terms) {
  const text = redactSecrets(value).replace(/\s+/g, ' ').trim()
  if (text.length <= limit) return text
  const normalized = normalize(text)
  for (const term of terms) {
    const index = normalized.indexOf(term)
    if (index < 0) continue
    if (index + term.length <= limit - 1) break
    return oneLine('…' + text.slice(index - Math.floor(limit / 3)), limit)
  }
  return oneLine(text, limit)
}

function asksForRecentNotes(question) {
  const topic = question.replace(/[\s\p{P}]/gu, '').replace(/^(?:请|给我|说说|讲讲|你|今天|最近|都|又)+/u, '')
  return /^(?:探索|学|读|看|发现|记住|整理)(?:到|过|了|些)*(?:什么|哪些)(?:新|东西|内容|资料|文件|记忆|知识|项目|啊|呢|吗|呀)*$/u.test(topic)
    || /^有(?:什么|哪些)新?(?:记忆|探索记录|散步笔记)[啊呢吗呀]?$/u.test(topic)
}

// Read only the distilled text. Never forward source records, file excerpts or skill steps.
export function voiceMemories(question, memories) {
  const recent = asksForRecentNotes(question)
  const terms = recent ? [] : keywords(question).sort((a, b) => b.length - a.length)
  const topics = terms.filter(term => !secondary.has(term))
  if (!recent && !topics.length) return []

  function score(text) {
    const normalized = normalize(text)
    let total = 0
    for (const word of terms) {
      if (contains(normalized, word)) total += secondary.has(word) ? 1 : Math.min(word.length, 8)
    }
    return total
  }

  const matches = []
  for (const memory of memories) {
    if (typeof memory?.title !== 'string' || (recent && memory.origin === 'voice')) continue
    const summary = typeof memory.summary === 'string' ? memory.summary : ''
    const details = (Array.isArray(memory.points) ? memory.points : [])
      .filter(point => typeof point === 'string' && !point.startsWith('这轮翻到的文件：'))
    if (topics.length) {
      const text = normalize([memory.title, summary, ...details].join('\n'))
      if (!topics.some(term => contains(text, term))) continue
    }
    const points = details
      .map(text => ({ text, score: score(text) }))
      .sort((a, b) => b.score - a.score)
    const rank = recent ? 1 : 2 * score(memory.title) + score(summary) + (points[0]?.score || 0)
    if (rank) matches.push({ title: memory.title, summary, points, rank, updatedAt: memory.updatedAt || memory.createdAt || 0 })
  }
  matches.sort((a, b) => b.rank - a.rank || b.updatedAt - a.updatedAt)
  if (!matches.length) return []
  const minimum = matches[0].rank / 2
  return matches.slice(0, recent ? 3 : 5).filter(item => item.rank >= minimum)
    .map(({ title, summary, points }) => ({
      title: excerpt(title, 80, terms),
      summary: excerpt(summary, 180, terms),
      points: points.slice(0, 2).map(point => excerpt(point.text, 120, terms)),
    }))
}

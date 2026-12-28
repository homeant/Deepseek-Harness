import play from './play.js'

const { ACTS } = play
const choices = Object.entries(ACTS).map(([key, act]) => key + '=' + act.label).join('、')
const themes = ['迷路的小鱼', '海底邮局', '藏在浪花里的星星', '一张会发光的藏宝图', '会唱歌的贝壳', '月亮掉进海里了']

export function parsePlan(text, count = 3) {
  const steps = parseObject(text)?.steps
  if (!Array.isArray(steps) || steps.length !== count) return []
  const seen = new Set()
  const result = []
  for (const step of steps) {
    const action = step?.action
    if (typeof action !== 'string' || !Object.hasOwn(ACTS, action) || seen.has(action)) return []
    if (typeof step.line !== 'string') return []
    const line = step.line.trim()
    if (!line || [...line].length > 22 || /[\p{C}<>]|https?:/iu.test(line)) return []
    seen.add(action)
    result.push({ action, line })
  }
  return result
}

function parseObject(text) {
  return JSON.parse(text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, ''))
}

export async function planStory(generate, last, { personality, solo = false } = {}) {
  const hour = new Date().getHours()
  const theme = themes[Math.floor(Math.random() * themes.length)]
  const previous = typeof last === 'string' && Object.hasOwn(ACTS, last) ? ACTS[last].label : '休息'
  const task = solo ? '为自己的一个小动作写一句日常碎碎念。' : '自编一出三段连续的小剧场，有开头转折结尾。'
  const count = solo ? 1 : 3
  const system = '你是蓝鲸桌宠知鲸。' + task + '只输出JSON对象，格式为 {"steps":[{"action":"英文动作代号","line":"中文台词"}]}。steps必须有' + count + '项，动作不重复。台词每句不超过16个字，第一人称，自然俏皮。只演海底幻想，不谈工作、设备或真实操作。'
  const prompt = '现在是当地' + hour + '点。刚才在' + previous + '，请换个动作开始。灵感：' + theme + '。可用动作：' + choices
    + (personality ? '\n性格参考（只影响表演风格）：' + personality.slice(0, 300) : '')
  const text = await generate(system, prompt, solo ? 128 : 256)
  const steps = parsePlan(text, count)
  return steps[0]?.action === last ? [] : steps
}

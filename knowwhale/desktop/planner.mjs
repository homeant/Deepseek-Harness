import play from './play.js'

const { ACTS, EFFECTS, validMotion } = play
const choices = Object.entries(ACTS).map(([key, act]) => key + '=' + act.label).join('、')
const themes = ['迷路的小鱼', '海底邮局', '藏在浪花里的星星', '一张会发光的藏宝图', '会唱歌的贝壳', '月亮掉进海里了',
  '冲浪板带我飞过彩虹', '爬到雪山顶看海', '用代码养一条像素鱼']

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
    // Older models can omit choreography. Keep the dialogue and let the
    // director compose just this step if any of its cues are invalid.
    result.push(validMotion(step.motion) ? { action, line, motion: step.motion } : { action, line })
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
  const system = '你是蓝鲸桌宠知鲸。' + task
    + '只输出紧凑JSON，格式为 {"steps":[{"action":"英文动作代号","line":"中文台词","motion":[[2,-10,2,-3,"none"],[6,12,-14,4,"star"]]}]}。'
    + 'steps必须有' + count + '项，动作不重复。台词每句不超过16个字，第一人称，自然俏皮。只演幻想小故事，编程也是模拟表演，不声称执行了真实操作。'
    + '每段按情节设计两个不同的动作关键帧[秒,横移,纵移,倾角,特效]。秒数1到8递增，横移-20到20，纵移-16到3（负为上），倾角-6到6，均为整数。'
    + '特效按无、泡泡、星星、爱心、光环分别用' + EFFECTS.join('、') + '。第0秒和第10秒自动回到原位。'
  const prompt = '现在是当地' + hour + '点。刚才在' + previous + '，请换个动作开始。灵感：' + theme + '。可用动作：' + choices
    + (personality ? '\n性格参考（只影响表演风格）：' + personality.slice(0, 300) : '')
  const text = await generate(system, prompt, solo ? 128 : 256)
  const steps = parsePlan(text, count)
  return steps[0]?.action === last ? [] : steps
}

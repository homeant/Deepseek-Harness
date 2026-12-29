// The host may load this file before the playback module has finished
// initializing. Timing a cue only requires the list of known action IDs.
const REACTIONS = require('./reaction-catalog.json')
// [aperture, form]. Negative forms round the lips, positive forms spread them.
const poses = {
  a: [1,.32], o: [.82,-.68], e: [.61,.22], i: [.32,.98], u: [.46,-.95], ü: [.32,-.81],
  closed: [0,0], teeth: [.15,.68], hiss: [.24,.33], nasal: [.28,.12], neutral: [.62,0],
}
const digits = '零一二三四五六七八九'
function spokenNumbers(text) {
  return text.replace(/[0-9]+/g, number => {
    if (number.length === 2 && !number.startsWith('0')) {
      return (number[0] === '1' ? '' : digits[number[0]]) + '十' + (number[1] !== '0' ? digits[number[1]] : '')
    }
    return Array.from(number, n => digits[n]).join('')
  })
}

function trajectory(initial, final) {
  const stages = []
  if (/^[bpm]$/.test(initial)) stages.push([.2,'closed'])
  else if (initial === 'f') stages.push([.2,'teeth'])
  else if (/^(zh?|ch?|sh?|r|x|j|q)$/.test(initial)) stages.push([.22,'hiss'])
  if (/^[jqxy]$/.test(initial)) final = final.replace(/^u/,'ü')
  const vowels = [...final.replace('iu','iou').replace('ui','uei').replace('ong','o')].filter(c => poses[c])
  if (vowels.length > 1) stages.push([.36,vowels[0]])
  const core = vowels.find(c => 'aoe'.includes(c)) || vowels.at(-1) || 'neutral'
  stages.push([.72,core])
  stages.push([1,/ng?$/.test(final) ? 'nasal' : vowels.at(-1) || core])
  return stages
}

function syllables(text) {
  const { pinyin } = require('./vendor/pinyin-pro.cjs')
  const words = []
  let cursor = .06
  for (const item of pinyin(spokenNumbers(text), { type: 'all', toneType: 'none' })) {
    if (!/\p{Script=Han}/u.test(item.origin)) {
      if (/\p{P}/u.test(item.origin)) cursor += .19
      else if (/\p{L}/u.test(item.origin)) cursor += .09
      continue
    }
    words.push({ char: item.origin, stages: trajectory(item.initial, item.final), start: cursor, end: cursor+.21 })
    cursor += .21
  }
  return words
}

function mouthAt(words, time, level) {
  if (!level) return { open: 0, form: 0 }
  const word = words.find(w => w.start <= time && time < w.end)
  if (!word) return { open: level*.72, form: 0 }
  const progress = (time-word.start)/(word.end-word.start)
  const [,key] = word.stages.find(([end]) => progress <= end) || word.stages.at(-1)
  const [open,form] = poses[key]
  return { open: open*(.33+.67*level), form }
}

function speechTrack(text, rate, signal, submit, cues) {
  const words = syllables(text)
  const mixed = /[a-z]/i.test(text)
  // Only the conversation model chooses gestures. Anchor them to the same
  // spoken syllables as the mouth, including numbers expanded by the TTS.
  const gestures = []
  if (Array.isArray(cues)) {
    for (const cue of cues.slice(0,2)) {
      if (!cue || typeof cue.name !== 'string' || !Object.hasOwn(REACTIONS,cue.name) ||
          !Number.isSafeInteger(cue.at) || cue.at < 0 || cue.at >= text.length ||
          cue.at < (gestures.at(-1)?.id ?? -6)+6) continue
      const index = (spokenNumbers(text.slice(0,cue.at)).match(/\p{Script=Han}/gu) || []).length
      const item = { name: cue.name, id: cue.at }
      gestures.push(item)
      if (!mixed && words[index]) words[index].cue = item
    }
  }
  let timed = [], chunks = [], size = 0, threshold = 2, duration = 0
  // Start with phonetic timing, then refine from prefixes and the final PCM.
  function push(chunk) {
    if (chunk) size += chunk.length
    const seconds = size/(rate*2)
    if (!chunk) duration = seconds
    if (!submit || mixed || !words.length || !size) return
    if (seconds > 50) { chunks = []; submit = null; return }
    if (chunk) chunks.push(chunk)
    if (chunk && seconds < threshold) return
    threshold = seconds + Math.max(3, seconds*.65)
    const prefix = chunk ? words.slice(0, Math.ceil(seconds*5.2)) : words
    const pcm = Buffer.concat(chunks, size).subarray(0, size - size%2)
    if (!chunk) chunks = []
    submit({ text: prefix.map(w => w.char).join(''), rate, pcm, signal, apply(times) {
      if (!Array.isArray(times) || times.length !== prefix.length) return
      const updated = []
      for (let i = 0; i < times.length; i++) {
        let [start, end] = times[i]
        if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end > seconds+.25 || end < start) return
        if (chunk && end > seconds-.35) break
        const last = updated.at(-1)
        if (last && start < last.start) return
        if (end === start) {
          start = Math.max(last ? (last.start+last.end)/2 : 0, start-.08)
          end = Math.min(seconds, end+.05)
        }
        if (last && last.end > start) last.end = Math.max(last.start, start)
        if (end <= start) continue
        updated.push({ ...prefix[i], start, end })
      }
      timed = updated
    } })
  }
  function at(seconds, level) {
    const aligned = timed.length && seconds < timed.at(-1).end
    const scale = duration && words.length ? words.at(-1).end/duration : 1
    const sequence = aligned ? timed : words
    const time = aligned ? seconds : seconds*scale
    const mouth = mouthAt(sequence, time, level)
    // Hold a cue over several clock ticks so a dropped frame cannot skip it.
    let cue
    if (gestures.length && (mixed || !words.length)) {
      const length = duration || text.length*.12
      cue = gestures.findLast(g => seconds >= length*g.id/text.length-.08 && seconds < length*g.id/text.length+.65)
    } else if (gestures.length) {
      cue = sequence.findLast(w => w.cue && w.start <= time+.08 && time < w.end+.45)?.cue
    }
    if (cue) mouth.cue = cue
    return mouth
  }
  return { push, at }
}

module.exports = { speechTrack, syllables, mouthAt }

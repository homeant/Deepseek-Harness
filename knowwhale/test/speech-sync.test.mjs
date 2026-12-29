import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { Readable } from 'node:stream'
import { buffer } from 'node:stream/consumers'
import test from 'node:test'
import { makeDesktopStateHandler } from '../index.js'
import { optionalTrack, speechMeter } from '../desktop/qwen-tts.cjs'
import { runInNewContext } from 'node:vm'
import { createRequire } from 'node:module'
import { readSpeechResponse } from '../desktop/voice.cjs'

test('mouth follows the playback clock, including silence, odd chunks and partial windows', async () => {
  for (const rate of [8000, 22050, 24000, 48000]) {
    const meter = speechMeter(rate)
    const size = Math.round(rate * .025)
    const pcm = Buffer.alloc(6 * size + 12)
    for (let i = 0; i < size; i++) {
      pcm.writeInt16LE(-800, i * 2)
      pcm.writeInt16LE(7000, (size + i) * 2)
    }
    pcm.writeInt16LE(-30000, 6 * size)
    const chunks = [pcm.subarray(0, 1), pcm.subarray(1, size * 2 + 3), pcm.subarray(size * 2 + 3)]
    assert.deepEqual(await buffer(Readable.from(chunks).pipe(meter.stream)), pcm)
    assert.equal(meter.levelAt(-.01), 0)
    const quiet = meter.levelAt(.01)
    const loud = meter.levelAt(.04)
    assert.ok(quiet > 0 && quiet < loud && loud <= 1)
    assert.equal(meter.levelAt(.06), 0)
    assert.ok(meter.levelAt(size * 3 / rate + .00001) > 0)
    assert.equal(meter.levelAt(.2), 0)
  }
})

test('desktop sends levels during playback and keeps JSON clients and playback errors intact', async t => {
  const waiting = Promise.withResolvers()
  const resume = Promise.withResolvers()
  const service = {
    async desktopTurn({ text }, signal, report) {
      report?.(.456)
      if (text === 'fail') throw new Error('internal')
      if (report) await resume.promise
      report?.(0)
      return true
    },
  }
  const server = createServer(makeDesktopStateHandler(service, { token: 'test' }))
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => { resume.resolve(); server.close(); server.closeAllConnections() })
  const post = (text, accept = 'application/x-ndjson') => fetch('http://127.0.0.1:' + server.address().port + '/?token=test', {
    method: 'POST', headers: { 'Content-Type': 'application/json', accept },
    body: JSON.stringify({ purpose: 'synthesize', text }), signal: AbortSignal.timeout(3000),
  })
  const levels = []
  const response = await post('speech')
  const done = readSpeechResponse(response, value => { levels.push(value); waiting.resolve() })
  await Promise.race([waiting.promise, done])
  assert.deepEqual(levels, [.46])
  resume.resolve()
  assert.equal(await done, true)
  assert.deepEqual(levels, [.46, 0])
  assert.deepEqual(await (await post('speech', 'application/json')).json(), { ok: true, result: true })
  await assert.rejects(readSpeechResponse(await post('fail'), () => {}), /Speech failed/)
  await assert.rejects(readSpeechResponse(new Response('{"level":0.3}\n'), () => {}), /Incomplete/)
})

import { syllables, mouthAt, speechTrack } from '../desktop/visemes.cjs'
import { readFileSync } from 'node:fs'

test('Mandarin articulation moves from closures to vowels, rounding and spreading', () => {
  const words = syllables('妈，你说我，风。')
  const shape = (index, progress) => mouthAt(words, words[index].start+progress*.21, 1)
  assert.equal(shape(0,.07).open, 0)
  assert.equal(shape(0,.6).open, 1)
  assert.ok(shape(1,.6).form > .9)
  assert.ok(shape(2,.3).form < -.8)
  assert.ok(shape(3,.6).form < -.5)
  assert.ok(shape(4,.1).open < .2)
  assert.equal(mouthAt(words,.18,0).open, 0)
  assert.equal(syllables('12月29日，6到23度').map(item => item.char).join(''), '十二月二十九日六到二十三度')
  assert.deepEqual(syllables('重庆')[0].stages, syllables('虫')[0].stages)
})

test('word boundaries override estimates, including collapsed characters and missing aligner', () => {
  let job
  const signal = new AbortController().signal
  const track = speechTrack('我你爸', 24000, signal, next => { job = next })
  track.push(Buffer.alloc(48000))
  track.push(null)
  assert.equal(job.text,'我你爸')
  assert.equal(job.rate,24000)
  assert.equal(job.signal,signal)
  job.apply([[0,.5],[.5,.5],[.5,.85]])
  assert.ok(track.at(.24,1).form < 0)
  assert.ok(track.at(.48,1).form > .8)
  assert.equal(track.at(.51,1).open,0)
  assert.equal(track.at(.7,1).open,1)
  job.apply([[0,99],[1,2],[3,4]])
  assert.equal(track.at(.51,1).open,0)
  const estimated = speechTrack('我在',24000,signal)
  assert.ok(estimated.at(.16,1).form < 0)
  assert.equal(estimated.at(.16,0).open,0)
})

test('desktop propagates valid form alongside opening and falls back on invalid shapes', async () => {
  const data = [{ level: .8, mouth: { open: .4, form: -.85 } },
    { level: .3, mouth: { open: 8, form: 2 } }, { ok: true, result: true }]
  const shapes = []
  await readSpeechResponse(new Response(data.map(x=>JSON.stringify(x)+'\n').join('')), (...args) => shapes.push(args))
  assert.deepEqual(shapes, [[.4,-.85,{energy:.8}],[.3]])
})

test('KnowWhale model ships with the texture, lip, blink and pose controls', () => {
  const read = file => readFileSync(new URL('../assets/live2d/'+file, import.meta.url))
  const model = JSON.parse(read('KnowWhale.model3.json'))
  const refs = model.FileReferences
  assert.equal(read(refs.Moc).subarray(0,4).toString(),'MOC3')
  assert.equal(read(refs.Textures[0]).subarray(1,4).toString(),'PNG')
  const controls = JSON.parse(read(refs.DisplayInfo)).Parameters.map(p => p.Id)
  for (const id of ['MouthOpenY','MouthForm','EyeLOpen','EyeROpen','EyeBallX','HairSwing','FrontHair','AngleX','AngleZ','Breath','ArmL','ArmR','Step','BodyAngleY','BodyAngleZ','TearL','TearR','EyeSmile','Blush']) {
    assert.ok(controls.includes('Param'+id))
  }
  assert.deepEqual(model.Groups.find(g=>g.Name==='LipSync').Ids,['ParamMouthOpenY'])
})

import { REACTIONS, reactionPose } from '../desktop/reactions.js'

test('the speech host times gesture cues before the desktop animation module is available', () => {
  const file = new URL('../desktop/visemes.cjs', import.meta.url)
  const local = createRequire(file)
  const host = { module: {}, require(name) {
    if (name==='./reactions.js') return {}
    return local(name)
  } }
  runInNewContext(readFileSync(file,'utf8'), host)
  for (const name of Object.keys(REACTIONS)) {
    const track = host.module.exports.speechTrack('知鲸你好。',24000,new AbortController().signal,undefined,[{name,at:0}])
    assert.equal(track.at(.08,.65).cue?.name,name)
  }
})

test('failed animation setup, alignment or sampling leaves PCM and volume metering intact', async () => {
  const fail = () => { throw Error('animation unavailable') }
  const pcm = Buffer.alloc(4800,42)
  for (const create of [fail, ()=>({push:fail}), ()=>({push() {},at:fail})]) {
    const track = optionalTrack(create)
    const meter = speechMeter(24000,track)
    assert.deepEqual(await buffer(Readable.from([pcm]).pipe(meter.stream)), pcm)
    assert.ok(meter.levelAt(.03)>0)
    assert.equal(track?.at(.03,.6),undefined)
  }
})

test('voice gestures use aligned syllable time and keep speech energy through closed lips', async () => {
  let job
  const track = speechTrack('好呀，哈哈！', 24000, new AbortController().signal, j => { job = j }, [{name:'laugh',at:3}])
  track.push(Buffer.alloc(96000))
  track.push(null)
  job.apply([[0,.3],[.32,.6],[1.2,1.4],[1.45,1.75]])
  assert.equal(track.at(.65,.9).cue, undefined)
  assert.deepEqual(track.at(1.25,.9).cue, { id: 3, name: 'laugh' })
  const messages = [{level: .8, mouth: {open: 0, form: 0, cue: track.at(1.25,.9).cue}},
    {level: .5, mouth: {open: .4, form: -.8, cue: {id: 0, name:'constructor'}}}, {ok: true}]
  const beats = []
  await readSpeechResponse(new Response(messages.map(x=>JSON.stringify(x)+'\n').join('')), (...args)=>beats.push(args))
  assert.deepEqual(beats, [[0,0,{energy:.8,cue:{id:3,name:'laugh'}}],[.4,-.8,{energy:.5}]])
  const negative = speechTrack('不要哭泣',24000,new AbortController().signal)
  assert.equal(negative.at(.55,.8).cue,undefined)
})

test('daily actions have distinct poses, finite joint targets and fade to rest', () => {
  assert.ok(reactionPose('surprise',.35).eye > 1)
  assert.equal(reactionPose('laugh',.45).eye,0)
  assert.ok(reactionPose('cry',.55).tearR>0)
  assert.ok(reactionPose('exercise',.2).step * reactionPose('exercise',.5).step < 0)
  assert.ok(reactionPose('wave',.5).left > .5)
  for (const [name, {seconds}] of Object.entries(REACTIONS)) {
    assert.equal(reactionPose(name,0).weight,0)
    assert.equal(reactionPose(name,seconds),null)
    for (let i = 0; i/60 < seconds; i++) {
      const pose = reactionPose(name,i/60)
      assert.ok(Object.values(pose).every(Number.isFinite))
      assert.ok(pose.weight >= 0 && pose.weight <= 1)
      assert.ok([pose.left,pose.right].every(x => x >= (name === 'bow' ? -1 : -.25) && x<=1))
      assert.ok(pose.lift >= 0 && pose.lift <= 1)
    }
  }
})

test('shake turns only the head, bow folds hands before the waist bends and releases them last', () => {
  const shake = Array.from({length:Math.ceil(REACTIONS.shake.seconds*60)}, (_,i) => reactionPose('shake',i/60))
  const yaw = shake.map(p=>p.turn*p.weight)
  assert.ok(Math.min(...yaw) < -16 && Math.max(...yaw) > 16)
  assert.ok(yaw.every(x=>Math.abs(x)<=20))
  const peaks = yaw.filter((x,i)=>Math.abs(x)>Math.abs(yaw[i-1]) && Math.abs(x)>=Math.abs(yaw[i+1]))
  assert.deepEqual(peaks.map(Math.sign), [-1,1,-1])
  assert.ok(Math.abs(peaks[2]) < 4)
  assert.ok(shake.every(p=>Math.abs(p.turn)<.2 || p.gazeX*p.turn<=0))
  assert.ok(Math.abs(yaw.at(-1)) < .1)
  assert.ok(shake.every(p=>!p.left && !p.right && !p.step && !p.lean && Math.abs(p.tilt)<=4 && !p.bend))
  const bow = t => reactionPose('bow',t)
  assert.ok(bow(.33).left < -.5 && bow(.33).bend === 0)
  assert.ok(bow(.7).bend > 0 && bow(.7).bend < 1)
  assert.equal(bow(1.4).bend,1)
  assert.equal(bow(1.4).left,-1)
  assert.equal(bow(1.4).right,-1)
  assert.equal(bow(2.56).bend,0)
  assert.ok(bow(2.56).right < -.5)
  assert.equal(Math.abs(bow(3).left),0)
  assert.equal(Math.abs(bow(3).right),0)
  assert.equal(reactionPose('nod',.5).bend,undefined)
})

test('emotion words alone never trigger an action, and identical replies can carry different direction', () => {
  const ac = new AbortController()
  const unmarked = speechTrack('哈哈，我没想到运动也会哭泣。',24000,ac.signal)
  for (let i=0; i<80; i++) assert.equal(unmarked.at(i/25,.9).cue,undefined)
  const make = (cues, text = '原来是这样。') => speechTrack(text,24000,ac.signal,undefined,cues)
  for (const name of ['nod','comfort','shy']) {
    assert.deepEqual(make([{name,at:0}]).at(.07,.5).cue, { name, id: 0 })
  }
  for (const cues of [null, {}, [null], [{name:'toString',at:0}], [{name:'cry',at:-1}], [{name:'wave',at:99}]]) {
    assert.equal(make(cues).at(.12,.5).cue,undefined)
  }
  const line = '12月的大事，告诉你吧。'
  const numbered = make([{name:'nod',at:0},{name:'wink',at:7}],line)
  assert.equal(numbered.at(.12,.5).cue.name,'nod')
  assert.equal(numbered.at(1.56,.5).cue.name,'wink')
  assert.equal(make([{name:'wave',at:0}],'Hello!').at(.12,.7).cue.name,'wave')
})

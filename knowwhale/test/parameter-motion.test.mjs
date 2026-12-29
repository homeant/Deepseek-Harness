import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { REACTIONS, reactionPose, installShakeMotion } from '../desktop/reactions.js'
import { compileMotion } from '../tools/live2d/motion.mjs'

const json = path => JSON.parse(readFileSync(new URL('../'+path,import.meta.url)))
const source = json('tools/live2d/doubao/shake.json')
const refs = json('assets/live2d/KnowWhale.model3.json').FileReferences
const motion = json('assets/live2d/'+refs.Motions.Shake[0].File)

test('Doubao keyframes reproduce the shipped Cubism performance without lip or body tracks', () => {
  assert.deepEqual(compileMotion(source),motion)
  const {Meta,Curves}=motion
  assert.equal(REACTIONS.shake.seconds,Meta.Duration)
  assert.equal(Meta.TotalSegmentCount,(source.length-1)*Curves.length)
  assert.equal(Meta.TotalPointCount,Curves.length+3*Meta.TotalSegmentCount)
  const ids=json('assets/live2d/'+refs.DisplayInfo).Parameters.map(p=>p.Id)
  for (const c of Curves) {
    assert.ok(ids.includes(c.Id))
    assert.doesNotMatch(c.Id,/Mouth|Arm|Body|Step|Breath/)
  }
  const left=reactionPose('shake',.5), right=reactionPose('shake',1.1)
  assert.equal(left.turn,-18.8)
  assert.equal(right.turn,16.4)
  assert.ok(left.frontHair<0 && right.frontHair<0 && reactionPose('shake',1.2).frontHair>0)
  assert.equal(reactionPose('shake',.7).eyeL,0)
  assert.equal(reactionPose('shake',.7).eyeR,0)
})

test('continuous cubic playback stays between adjacent keys and crosses center without a stop', () => {
  const s=motion.Curves.find(c=>c.Id==='ParamAngleX').Segments
  for(let i=0;i<s.length-2;i+=7) {
    const a=s[i+1], b=s[i+8]
    for(let j=0;j<20;j++) {
      const t=s[i]+(s[i+7]-s[i])*j/20
      const p=reactionPose('shake',t)
      assert.ok(p.turn>=Math.min(a,b)-1e-6 && p.turn<=Math.max(a,b)+1e-6)
      assert.ok(p.eyeL>=0 && p.eyeL<=1+1e-8)
    }
  }
  assert.ok(reactionPose('shake',.82).turn-reactionPose('shake',.78).turn>2)
})

test('invalid timing, out-of-range inputs and unexpected tracks cannot replace the working motion', () => {
  for(const [idx,value] of [[0,.08],[1,42],[2,NaN],[3,'0'],[4,-1],[8,1]]) {
    const rows=structuredClone(source)
    rows[2][idx]=value
    assert.throws(()=>compileMotion(rows))
  }
  for(const edit of [c=>c.Id='ParamMouthOpenY',c=>c.Segments[2]=0,c=>c.Segments[3]=9]) {
    const copy=structuredClone(motion)
    edit(copy.Curves[0])
    assert.throws(()=>installShakeMotion(copy))
  }
  assert.equal(reactionPose('shake',.5).turn,-18.8)
})

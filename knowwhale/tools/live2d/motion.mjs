// Convert a Doubao numeric head performance to Cubism restricted Bezier curves.
import { readFile, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

const limits = [[-20,20],[-9,4],[-4,4],[0,1],[-.65,.65],[-.65,.65],[-.65,.65],[-.65,.65]]
const neutral = [0,0,0,1,0,0,0,0]
const channels = {
  AngleX:1, AngleY:2, AngleZ:3, EyeLOpen:4, EyeROpen:4,
  EyeBallX:5, EyeBallY:6, BrowLY:7, BrowRY:7, FrontHair:8,
}

function prepare(rows) {
  if (!Array.isArray(rows) || rows.length < 3 || rows.length > 120) throw Error('关键帧数量异常')
  for (const [i,row] of rows.entries()) {
    if (!Array.isArray(row) || row.length !== 9 || !row.every(Number.isFinite)
        || limits.some(([lo,hi],j)=>row[j+1]<lo || row[j+1]>hi)) throw Error('第 '+(i+1)+' 帧参数异常')
    if (i === 0 ? row[0] !== 0 : row[0]-rows[i-1][0] < .04-1e-8) throw Error('关键帧时间异常')
  }
  const end = rows.at(-1)[0]
  if (end < .4 || end > 6 || [rows[0],rows.at(-1)].some(row=>neutral.some((v,i)=>v!==row[i+1])))
    throw Error('时长或首尾姿势异常')
  const frames = rows.map(row=>row.slice())
  for (let i=1;i<rows.length-1;i++) {
    const f = frames[i], a = rows[i-1], b = rows[i+1]
    // Let a near-closed blink reach the lash line. Soften jumps in the tuft
    // without changing the head timing or smoothing away the blink.
    if (f[4] < .12) f[4] = 0
    f[8] = .25*a[8]+.5*f[8]+.25*b[8]
    // Discard a tiny extra change of direction immediately before rest.
    if (i===rows.length-2 && Math.abs(f[1])<1.5 && f[1]*a[1]<0) {
      for (const j of [1,3,5]) f[j] = a[j]*(end-f[0])/(end-a[0])*.5
    }
  }
  return frames
}

function bezier(frames, column) {
  const t = frames.map(r=>r[0]), y = frames.map(r=>r[column])
  const h = t.slice(1).map((v,i)=>v-t[i])
  const slope = h.map((dt,i)=>(y[i+1]-y[i])/dt)
  // Shape-preserving Hermite tangents. Stop at extrema, not at every sample.
  const m = y.map((_,i)=>{
    if (!i || i===y.length-1 || slope[i-1]*slope[i]<=0) return 0
    const w1=2*h[i]+h[i-1], w2=h[i]+2*h[i-1]
    return (w1+w2)/(w1/slope[i-1]+w2/slope[i])
  })
  const segments = [t[0],y[0]]
  h.forEach((dt,i)=>{
    const r=dt/3
    segments.push(1,t[i]+r,y[i]+r*m[i],t[i+1]-r,y[i+1]-r*m[i+1],t[i+1],y[i+1])
  })
  return segments.map(v=>Number(v.toFixed(7)))
}

export function compileMotion(rows) {
  const frames=prepare(rows)
  const Curves=Object.entries(channels).map(([key,column])=>({
    Target:'Parameter', Id:'Param'+key, Segments:bezier(frames,column),
  }))
  const count=Curves.length, segments=count*(frames.length-1)
  return { Version:3, Meta:{
    Duration:frames.at(-1)[0], Fps:60, Loop:false, AreBeziersRestricted:true,
    CurveCount:count, TotalSegmentCount:segments, TotalPointCount:count+3*segments,
    UserDataCount:0, TotalUserDataSize:0,
  }, Curves }
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const [, , input, output] = process.argv
  if (!input || !output?.endsWith('.motion3.json') || input===output)
    throw Error('用法：node tools/live2d/motion.mjs 关键帧.json 动作.motion3.json')
  const motion=compileMotion(JSON.parse(await readFile(input,'utf8')))
  await writeFile(output,JSON.stringify(motion)+'\n')
  console.log(output, motion.Meta.Duration+'s', motion.Meta.CurveCount+' curves')
}

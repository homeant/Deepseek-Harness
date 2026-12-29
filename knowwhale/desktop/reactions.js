// The host, preload and renderer can load modules in different orders.
// Only this playback instance may update durations from motion metadata.
const REACTIONS = structuredClone(typeof module !== 'undefined'
  ? require('./reaction-catalog.json') : window.dyxDesktop.reactions)

// Read only the restricted cubic format produced by tools/live2d/motion.mjs.
// Speech owns the lips and the support pose never comes from generated data.
const headTracks = new Map([
  ['ParamAngleX','turn'], ['ParamAngleY','nod'], ['ParamAngleZ','tilt'],
  ['ParamEyeLOpen','eyeL'], ['ParamEyeROpen','eyeR'],
  ['ParamEyeBallX','gazeX'], ['ParamEyeBallY','gazeY'],
  ['ParamBrowLY','brow'], ['ParamBrowRY','browR'], ['ParamFrontHair','frontHair'],
])
let shakeTracks
function installShakeMotion({ Version, Meta, Curves }) {
  const duration = Meta.Duration
  if (Version!==3 || Meta.AreBeziersRestricted!==true || !Number.isFinite(duration)
      || duration<.4 || duration>6 || !Array.isArray(Curves) || Curves.length!==headTracks.size)
    throw Error('摇头动作格式异常')
  const tracks = new Map()
  for (const {Target,Id,Segments:s} of Curves) {
    const key = headTracks.get(Id)
    if (Target!=='Parameter' || !key || tracks.has(key) || !Array.isArray(s)
        || s.length<9 || s.length>842 || (s.length-2)%7 || !s.every(Number.isFinite)
        || s[0]!==0 || s.at(-2)!==duration) throw Error('摇头参数异常')
    for (let i=0; i<s.length-2; i+=7) {
      const dt = s[i+7]-s[i]
      if (s[i+2]!==1 || dt<=0 || Math.abs(s[i+3]-s[i]-dt/3)>1e-6
          || Math.abs(s[i+5]-s[i]-2*dt/3)>1e-6) throw Error('摇头曲线异常')
    }
    tracks.set(key,s)
  }
  shakeTracks = tracks
  REACTIONS.shake.seconds = duration
}

function sampleHead(tracks, age, pose) {
  for (const [key,s] of tracks) {
    let i=0
    while (i+9<s.length && age>s[i+7]) i+=7
    const u=(age-s[i])/(s[i+7]-s[i]), v=1-u
    pose[key] = v*v*v*s[i+1]+3*v*v*u*s[i+4]+3*v*u*u*s[i+6]+u*u*u*s[i+8]
  }
  return pose
}

function reactionPose(name, age) {
  const duration = REACTIONS[name]?.seconds
  if (!duration || age < 0 || age >= duration) return null
  const ease = t => { const x = Math.min(1,Math.max(0,t)); return x*x*(3-2*x) }
  const weight = ease(age/(name === 'surprise' ? .09 : .22)) * ease((duration-age)/.42)
  const cycle = hz => Math.sin(age*2*Math.PI*hz)
  const frame = { weight, lean: 0, tilt: 0, turn: 0, nod: 0, left: 0, right: 0,
    step: 0, lift: .5, eye: 1, brow: .2, open: 0, form: .4, tearL: 0, tearR: 0 }
  switch (name) {
    case 'surprise': {
      const startle = Math.exp(-4*age)*Math.sin(13*age)
      const check = ease((age-.55)/.5)
      return { ...frame, eye: 1.16, brow: 1, open: .87-.31*check, form: -.86,
        lift: Math.min(1,.82+startle*.48), nod: 17+startle*15-18*check, tilt: -14*check,
        lean: -.52*check, left: .68+startle*.45-.36*check, right: Math.min(1,.78+startle*.36-.18*check) }
    }
    case 'cry': {
      const sob = (1+cycle(2.65))*.5
      return { ...frame, eye: .06+.27*ease((age-2.35)/.42), brow: .93, open: .36+.31*sob, form: -.48,
        lift: .11+.24*sob, nod: -21+7*sob, tilt: 7*cycle(.56), lean: .23*cycle(.56),
        left: -.21+.065*sob, right: -.21+.08*sob,
        tearL: (age*1.6)%1, tearR: Math.max(0,age-.28)*1.6%1 }
    }
    case 'laugh': {
      const bounce = Math.pow((1+cycle(3.1))*.5, .72)
      return { ...frame, eye: 0, brow: .45, form: 1, open: .55+.45*bounce,
        lift: .23+.75*bounce, nod: 24*bounce-5, lean: .45*cycle(.76), tilt: 13*cycle(.76),
        left: .16+.39*bounce, right: .2+.42*bounce }
    }
    case 'exercise': {
      const stride = cycle(1.48)
      return { ...frame, step: stride, left: .31-.54*stride, right: .31+.54*stride,
        lean: -.57*stride, turn: 14*stride, tilt: -9*stride, nod: -6+11*Math.abs(stride),
        lift: .08+.91*Math.abs(stride), open: .28+.27*Math.abs(stride), form: .7, brow: -.12 }
    }
    case 'nod': {
      const dip = (1-Math.cos(age*2*Math.PI*1.6))*.5
      return { ...frame, nod: 8-33*dip, lift: .72-.54*dip, eye: 1-.41*dip, form: .78, gazeY: -.45*dip }
    }
    case 'shake': {
      if (!shakeTracks) return { ...frame, turn: -12*cycle(1/duration) }
      // Short blends preserve the authored rebound close to the end.
      frame.weight = ease(age/.13)*ease((duration-age)/.16)
      frame.form = .08
      return sampleHead(shakeTracks,age,frame)
    }
    case 'curious': {
      const peek = ease((age-.26)/.55)
      return { ...frame, tilt: 25*peek, turn: -13, nod: 6, lean: .64*peek, left: .34*peek,
        eye: 1.09, brow: .82, browR: -.35, form: -.7, open: .33, gazeX: -.73, gazeY: .65 }
    }
    case 'wink': {
      const close = ease((age-.15)/.18)*ease((1.03-age)/.23)
      return { ...frame, eyeL: 1-close, smile: close, brow: .5, tilt: 18*close, lean: .46,
        left: .55+.32*close, right: -.14, open: .52, form: .94, blush: .55 }
    }
    case 'shy': {
      const peek = ease((age-1.32)/.51)
      return { ...frame, turn: -23+18*peek, tilt: -14, nod: -21+14*peek, lean: -.42,
        eye: .16+.72*peek, gazeX: .85, gazeY: -.8+1.4*peek, form: .74, blush: 1,
        left: -.23, right: -.23, lift: .28+.12*cycle(1.5) }
    }
    case 'bow': {
      // Gather hands, hinge at the waist, hold, then rise before releasing.
      const hands = ease(age/.53)*ease((2.97-age)/.56)
      const bend = ease((age-.34)/.76)*ease((2.53-age)/.91)
      const dip = ease((age-.42)/.74)*ease((2.62-age)/.87)
      return { ...frame, nod: -23*dip, bend, eye: 1-ease((age-.33)/.35)*ease((2.46-age)/.43),
        lift: .5-.4*bend, left: -hands, right: -hands, form: .66 }
    }
    case 'cheer': {
      const beat = cycle(1.55)
      return { ...frame, left: .55+.43*beat, right: .55-.43*beat, tilt: 13*beat, lean: .45*beat,
        nod: 14*Math.abs(beat), lift: .22+.76*Math.abs(beat), eye: .04, smile: 1, form: 1, open: .84 }
    }
    case 'comfort': {
      const reach = ease(age/.72)*ease((3.28-age)/1.05)
      return { ...frame, left: .59*reach, right: .59*reach, tilt: -11, lean: .3*cycle(.47),
        nod: -9+4*cycle(.9), eye: .81, brow: .72, gazeY: -.5, form: .7, blush: .42, lift: .39 }
    }
    case 'sleepy': {
      const yawn = ease((age-.36)/.6)*ease((2.64-age)/.68)
      return { ...frame, left: .9*yawn, right: .79*yawn, tilt: -13+16*yawn, nod: -18+39*yawn,
        eye: .58*(1-yawn), open: yawn, form: -.65, lift: .16+.8*yawn, brow: .4 }
    }
    case 'wave':
      return { ...frame, left: .78+.22*cycle(1.95), right: -.09, lean: -.52, tilt: -16,
        turn: 10, nod: 8*cycle(1.2), lift: .6+.21*cycle(1.2), form: .95, open: .46 }
  }
}

if (typeof module !== 'undefined') {
  try {
    installShakeMotion(require('../assets/live2d/motions/shake.motion3.json'))
  } catch (error) {
    console.warn('知鲸摇头曲线不可用，使用简易动作', error.message)
  }
  module.exports = { REACTIONS, reactionPose, installShakeMotion }
}

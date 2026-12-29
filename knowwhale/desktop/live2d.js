// Fixed local KnowWhale model: one premultiplied atlas, normal blending,
// no drawable masks. All vertex deformation is evaluated by Cubism Core.
async function loadWhale(canvas) {
  const core = window.Live2DCubismCore
  const root = '../assets/live2d/'
  const manifest = await (await fetch(root + 'KnowWhale.model3.json')).json()
  const refs = manifest.FileReferences
  const texture = new Image()
  texture.src = root + refs.Textures[0]
  const shake = refs.Motions?.Shake?.[0]?.File
  const [bytes] = await Promise.all([
    fetch(root + refs.Moc).then(r => r.arrayBuffer()), texture.decode(),
    shake && fetch(root + shake).then(r => r.json()).then(installShakeMotion)
      .catch(error => console.warn('知鲸摇头曲线加载失败，使用简易动作', error)),
  ])
  if (!core.Moc.prototype.hasMocConsistency(bytes)) throw new Error('Invalid KnowWhale model')
  const moc = core.Moc.fromArrayBuffer(bytes)
  const model = moc && core.Model.fromMoc(moc)
  if (!model) throw new Error('Could not load KnowWhale')
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true })
  if (!gl) throw new Error('WebGL unavailable')
  const program = gl.createProgram()
  function shader(type, source) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader))
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  shader(gl.VERTEX_SHADER, `
    attribute vec2 position, uv;
    varying vec2 tex;
    varying float light;
    uniform vec2 halfSize;
    uniform float yaw;
    void main() {
      tex = vec2(uv.x, 1.0-uv.y);
      // Soft falloff across the far cheek, side lock and fin in atlas space.
      float side = yaw * (tex.x * 1024.0 - 288.0) / 180.0;
      light = 1.0 - .12*smoothstep(.0,1.15,side) + .05*smoothstep(.0,1.1,-side);
      gl_Position = vec4(position / halfSize, 0.0, 1.0);
    }`)
  shader(gl.FRAGMENT_SHADER, `
    precision mediump float;
    varying vec2 tex;
    varying float light;
    uniform sampler2D atlas;
    void main() {
      vec4 color = texture2D(atlas, tex);
      gl_FragColor = vec4(min(color.rgb * light, vec3(color.a)), color.a);
    }`)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  const info = model.canvasinfo
  gl.uniform2f(gl.getUniformLocation(program,'halfSize'),info.CanvasWidth/2,info.CanvasHeight/2)
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, texture)
  gl.generateMipmap(gl.TEXTURE_2D)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  const d = model.drawables
  const headIndex = d.ids.indexOf('ArtFringeFace')
  const yaw = gl.getUniformLocation(program,'yaw')
  const xyz = gl.getAttribLocation(program, 'position')
  const uv = gl.getAttribLocation(program, 'uv')
  gl.enableVertexAttribArray(xyz)
  gl.enableVertexAttribArray(uv)
  function buffer(target, data, usage = gl.STATIC_DRAW) {
    const value = gl.createBuffer()
    gl.bindBuffer(target, value)
    gl.bufferData(target, data, usage)
    return value
  }
  model.update()
  const meshes = d.ids.map((_, i) => ({
    i, indices: buffer(gl.ELEMENT_ARRAY_BUFFER, d.indices[i]),
    tex: buffer(gl.ARRAY_BUFFER, d.vertexUvs[i]),
    positions: buffer(gl.ARRAY_BUFFER, d.vertexPositions[i], gl.DYNAMIC_DRAW),
  })).sort((a,b) => d.drawOrders[a.i] - d.drawOrders[b.i])
  function draw() {
    model.update()
    gl.clear(gl.COLOR_BUFFER_BIT)
    for (const mesh of meshes) {
      gl.uniform1f(yaw, mesh.i === headIndex ? values[ids.get('AngleX')]/30 : 0)
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.tex)
      gl.vertexAttribPointer(uv, 2, gl.FLOAT, false, 0, 0)
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.positions)
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, d.vertexPositions[mesh.i])
      gl.vertexAttribPointer(xyz, 2, gl.FLOAT, false, 0, 0)
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.indices)
      gl.drawElements(gl.TRIANGLES, d.indices[mesh.i].length, gl.UNSIGNED_SHORT, 0)
    }
  }

  const ids = new Map(model.parameters.ids.map((id,i) => [id.slice(5), i]))
  const values = model.parameters.values
  let frame, pose, previous = 0, blink = 0, nextBlink = 1.9
  let goal = 0, form = 0, energy = 0, emphasis = 0, hair = 0, velocity = 0
  let lookX = 0, lookY = 0, glance = 0
  let action, started = 0, lastCue = -1
  let beat = -10, lastSound = -10, side = 1, strength = 0
  function trigger(name, now) {
    // Finish releasing a preceding bow or stride before holding the body.
    const recover = name === 'shake' && ['BodyAngleY','BodyAngleZ','ArmL','ArmR','Step']
      .some(id => Math.abs(values[ids.get(id)]) > .2)
    action = name
    started = now + (recover ? .2 : 0)
  }
  function animate(ms) {
    frame = requestAnimationFrame(animate)
    if (ms - previous < (pose === 'speaking' || action ? 15 : 31)) return
    const dt = Math.min(.08, (ms - previous) / 1000)
    previous = ms
    const t = ms / 1000
    const recovering = action === 'shake' && t < started
    const acting = action && reactionPose(action, Math.max(0,t-started))
    if (!acting) action = null
    const weight = acting?.weight || 0
    const mix = (base, key, fallback = base) => acting ? base+((acting[key] ?? fallback)-base)*weight : base
    function move(id, target, speed = acting ? 20 : 10) {
      const index = ids.get(id)
      if (index === undefined) return
      target = Math.max(model.parameters.minimumValues[index], Math.min(model.parameters.maximumValues[index], target))
      // These channels already have continuous time curves. Extra low-pass
      // filtering delays gaze and prevents brief blinks from closing.
      const curveWeight = acting?.frontHair !== undefined && !id.startsWith('Mouth') ? weight : 0
      values[index] += (target - values[index]) * (1 - (1-curveWeight)*Math.exp(-speed*dt))
    }
    if (t > nextBlink) {
      blink = t
      nextBlink = t + 2.6 + Math.random()*3.1
    }
    const eye = Math.min(1, Math.abs(t-blink-.092)/.091)
    move('EyeLOpen', mix(eye,'eyeL',acting?.eye), 83)
    move('EyeROpen', mix(eye,'eyeR',acting?.eye), 83)
    move('EyeSmile', mix(0,'smile',action === 'laugh' ? 1 : 0), 42)
    move('Blush', mix(0,'blush'), 9)
    // Reset falling drops instantly between cycles so they never run uphill.
    for (const key of ['TearL','TearR']) {
      const p = acting?.[key === 'TearL' ? 'tearL' : 'tearR'] || 0
      if (ids.has(key)) values[ids.get(key)] = weight > .08 ? p : 0
    }
    const thinking = pose === 'thinking', listening = pose === 'listening', talking = pose === 'speaking'
    if (t > glance) {
      lookX = Math.random()*.8-.4
      lookY = Math.random()*.5-.25
      glance = t + 1.3 + Math.random()*2.2
    }
    move('EyeBallX', mix(thinking ? -.75 : lookX,'gazeX',0), 14)
    move('EyeBallY', mix(thinking ? .85 : lookY,'gazeY',0), 14)
    emphasis += ((talking ? energy : 0)-emphasis)*(1-Math.exp(-dt*8))
    // Audio owns the mouth, including closures and rests during an expression.
    move('MouthOpenY', talking ? goal : mix(0,'open'), talking ? 48 : 24)
    move('MouthForm', talking && goal ? form : mix(thinking ? -.25 : .3,'form'), 33)
    move('BrowLY', mix(thinking ? -.42 : .12+emphasis*.67,'brow'))
    move('BrowRY', mix(thinking ? .55 : .06+emphasis*.78,'browR',acting?.brow))
    // A single stress produces a quick nod, a slower hand gesture and recoil.
    const age = t-beat
    const pulse = (peak, width) => talking ? strength*Math.exp(-(((age-peak)/width)**2)) : 0
    const accent = pulse(.105,.105) - .47*pulse(.31,.15)
    const reach = pulse(.24,.29)
    const lean = mix(.12*Math.sin(t*1.21)+side*.62*reach,'lean')
    const tilt = mix((listening ? 13 : thinking ? -15 : 0)+5*Math.sin(t*1.5)+side*11*reach,'tilt')
    // Keep conversational glances small compared with a deliberate head shake.
    const turn = mix((thinking ? -8 : listening ? 4 : 0)+2*Math.sin(t*1.25)-side*5*reach,'turn')
    move('AngleX', turn)
    move('AngleY', mix((thinking ? 11 : listening ? -6 : -3)+4*Math.sin(t*2.25)+10*emphasis-16*accent,'nod'))
    move('AngleZ', tilt)
    // Keep the support pose unchanged throughout a head shake, including
    // its fades. Speech accents and idle sway must not pull the shoulders.
    if (action === 'shake') {
      move('FrontHair', mix(hair,'frontHair',0), 15)
      if (recovering) {
        for (const joint of ['BodyAngleY','BodyAngleZ','ArmL','ArmR','Step']) move(joint, 0, 26)
      }
      draw()
      return
    }
    move('Breath', mix(.47+.25*Math.sin(t*1.91)+.3*accent,'lift'))
    move('BodyAngleZ', lean)
    move('BodyAngleY', mix(0,'bend'))
    // Hair lags behind changes of direction, then settles with a damped spring.
    velocity += (55*(tilt/29-.58*lean-hair)-10*velocity)*dt
    hair += velocity*dt
    move('HairSwing', hair+.2*Math.sin(t*2.5))
    move('FrontHair', hair+.2*Math.sin(t*2.5))
    const swing = .055*Math.sin(t*1.8)
    move('ArmL', mix(swing+(side > 0 ? .62 : .1)*reach,'left'))
    move('ArmR', mix(-swing+(side < 0 ? .62 : .1)*reach,'right'))
    move('Step', mix(0,'step'), 29)
    draw()
  }
  window.addEventListener('pagehide', () => {
    cancelAnimationFrame(frame)
    model.release()
    moc._release()
  }, { once: true })
  return {
    pose(next, reaction) {
      if (next !== pose) {
        if (next !== 'listening' || pose !== 'speaking') action = null
        lastCue = -1
        beat = lastSound = -10
        goal = energy = 0
      }
      if (reaction && next === 'reaction') trigger(reaction,performance.now()/1000)
      pose = next
      canvas.hidden = !next
      if (!next) {
        cancelAnimationFrame(frame)
        frame = null
      } else if (!frame) animate(performance.now())
    },
    speak(open, shape, motion) {
      const t = performance.now()/1000
      goal = open
      form = shape
      const old = energy
      energy = motion?.energy ?? open
      if (pose !== 'speaking') return
      const cue = motion?.cue
      if (cue && cue.id > lastCue && energy > .05) {
        lastCue = cue.id
        trigger(cue.name,t)
      }
      if (energy < .1) return
      const phrase = t-lastSound > .23
      if (t-beat > .65 && (phrase || energy > .62 && (energy-old > .14 || t-beat > 1.15))) {
        side *= -1
        strength = Math.min(1, .43+.56*energy+(phrase ? .15 : 0))
        beat = t
      }
      lastSound = t
    },
  }
}

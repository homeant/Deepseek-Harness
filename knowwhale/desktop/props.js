// The transparent clips stand at (115, 268) in the 230 × 276 desktop window.
// Keep the video between two painted layers, anchored at the soles.
const PropScenes = (() => {
  const ink = '#293963'
  const white = '#fffefa'
  const rad = Math.PI / 180
  const { sin, cos } = Math
  const clamp = t => Math.max(0, Math.min(t, 1))
  const mix = (a, b, f) => a + (b - a) * f
  const smooth = t => clamp(t) ** 2 * (3 - 2 * clamp(t))
  const arc = t => 4 * clamp(t) * (1 - clamp(t))
  const steps = [[55, 230], [90, 216], [126, 201], [161, 186]]

  function pose(action, t, cues, duration) {
    const fade = smooth(Math.min(t, duration - t) / .72)
    const next = cues.findIndex(([at]) => at > t)
    const a = (next < 0 ? cues.at(-1) : cues[next - 1]) || [0, 0, 0, 0]
    const b = cues[next] || [duration, 0, 0, 0]
    const cue = i => mix(a[i], b[i], smooth((t - a[0]) / (b[0] - a[0])))
    let x, y, angle, scale
    if (action === 'surf') {
      const swell = 2.7 * t
      const jump = (t - 4.45) / 1.1
      x = 115 + 22 * sin(t * 1.65) + cue(1) * .32
      y = 212 + 8 * sin(swell) - (26 - cue(2) * .35) * arc(jump)
      angle = 8 * cos(swell) + cue(3) * .65 - 14 * sin(2 * Math.PI * clamp(jump))
      scale = .73
    } else if (action === 'climb') {
      const i = Math.min(2, Math.max(0, Math.floor((t - 1.45) / 2)))
      const flight = clamp((t - 1.45 - i * 2) / .86)
      x = mix(steps[i][0], steps[i + 1][0], smooth(flight)) + cue(1) * .14 * arc(flight)
      y = mix(steps[i][1], steps[i + 1][1], flight) - (18 - cue(2) * .4) * arc(flight)
      angle = 7 * sin(2 * Math.PI * flight) + cue(3) * .45
      scale = .62
    } else {
      const typing = t < 7.1 ? sin(t * 17) : 0
      x = 76 + cue(1) * .22
      y = 236 + typing * 1.5 + cue(2) * .45
      angle = 4 + 1.4 * sin(t * 3) + cue(3) * .35
      scale = .81
    }
    return { x: mix(115, x, fade), y: mix(268, y, fade), angle: mix(0, angle, fade), scale: mix(1, scale, fade), fade }
  }

  function path(c, d, fill, stroke, width = 1.5) {
    const p = new Path2D(d)
    if (fill) { c.fillStyle = fill; c.fill(p) }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(p) }
  }

  function oval(c, x, y, w, h, fill, stroke) {
    c.beginPath()
    c.ellipse(x, y, w, h, 0, 0, Math.PI * 2)
    c.fillStyle = fill
    c.fill()
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = 1.5; c.stroke() }
  }

  function gradient(c, y, end, ...colors) {
    const g = c.createLinearGradient(0, y, 0, end)
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color))
    return g
  }

  function sparkle(c, x, y, r) {
    c.save()
    c.translate(x, y)
    c.scale(r, r)
    path(c, 'M0 -1 Q.12 -.16 .8 0 Q.12 .16 0 1 Q-.12 .16 -.8 0 Q-.12 -.16 0 -1', '#ffef90', white, .17)
    c.restore()
  }

  function cloud(c, x, y, s) {
    c.save()
    c.translate(x, y)
    c.scale(s, s)
    path(c, 'M-21 0 Q-27 -10 -14 -10 C-11 -26 8 -26 10 -11 Q23 -13 21 0Z', gradient(c, -16, 0, white, '#c2eaff'), '#79b4dc')
    c.restore()
  }

  function surf(back, front, t, p) {
    const c = back
    const bob = 5 * sin(2.7 * t)
    oval(c, 48, 118, 21, 21, gradient(c, 99, 139, '#fff59b', '#ff9859'), '#ffbc5e')
    cloud(c, 38 + 8 * sin(t), 138, .87)
    for (let i = 0; i < 2; i++) {
      c.save()
      c.translate(182 + i * 21 + 9 * cos(t), 112 - i * 14 + 3 * sin(t * 2))
      const wing = -5 + 4 * sin(7 * t + i)
      path(c, `M-9 ${wing} Q-3 -5 0 0 Q3 -5 9 ${wing}`, null, ink, 2)
      c.restore()
    }

    // The lip of the breaker rolls forward while the board crosses the swell.
    c.save()
    c.translate(0, bob)
    path(c, 'M7 223 C36 212 10 133 84 157 C55 156 54 196 97 194 C144 192 167 224 215 183 Q227 228 193 232 L28 233Z',
      gradient(c, 154, 230, '#95fbf8', '#20bce0', '#3973d7'), '#2878ba', 2)
    path(c, 'M16 211 C30 192 13 160 53 152 Q68 143 87 158 Q90 164 84 165 Q69 155 60 169 Q51 164 46 178 Q35 174 30 193Z', '#edffff', '#70dce9')
    path(c, 'M39 200 Q42 177 57 172 M70 187 Q77 203 106 198 M164 211 Q190 211 211 191', null, '#a1ffff', 3)
    c.restore()

    c.save()
    c.translate(p.x, p.y)
    c.rotate(p.angle * rad)
    if (t > 4.45 && t < 5.55) {
      const fin = 8 + 16 * arc((t - 4.45) / 1.1)
      path(c, `M-55 8 L-44 ${fin} L-33 8Z`, '#ff8055', ink)
    }
    path(c, 'M-69 -3 C-47 -10 33 1 68 -13 Q81 -17 72 -6 C53 15 -35 17 -64 7 Q-73 4 -69 -3Z',
      gradient(c, -6, 11, '#fff598', '#ffa643', '#fa6063'), ink, 2)
    path(c, 'M-58 -4 L-48 -4 L-40 10 L-51 8Z M38 -6 L46 -7 L39 8 L30 9Z', '#ff6261')
    path(c, 'M-65 0 Q21 10 69 -9', null, white, 2.5)
    oval(c, 0, 1, 23, 3, '#ac484966')
    c.restore()

    const crest = 221 + bob
    path(front, `M8 221 Q34 ${crest - 15} 72 ${crest} T141 ${crest} Q184 ${crest - 15} 221 220 C210 244 37 258 8 221Z`,
      gradient(front, 211, 241, '#dfffff', '#56dbeb', '#3194dc'), '#d8ffff', 2)
    for (let i = 0; i < 15; i++) {
      const u = (t * 1.65 + i / 15) % 1
      const side = i % 2 ? 1 : -1
      const height = 18 + 19 * (i % 4) + 35 * arc((t - 5.48) / .65)
      const size = 1 + 2.6 * (1 - u)
      oval(front, p.x + side * (36 + 43 * u), crest - height * arc(u), size, size * 1.35, '#89f4ff', white)
    }
    for (let i = 0; i < 4; i++) {
      const x = 51 + i * 41 + 10 * cos(t * 4 + i)
      oval(front, x, 231 + 3 * sin(t * 6 + i), 8, 1.3, white)
    }
  }

  function climb(c, front, t) {
    cloud(c, 83 - t * 5, 111, .82)
    cloud(c, 148 - t * 3, 133, .54)
    c.save()
    c.translate(5 - t, 0)
    path(c, 'M10 228 L57 141 L78 169 L110 114 L173 212 L97 235Z', gradient(c, 123, 227, '#abd9fb', '#7b99d3'), '#6686c2')
    path(c, 'M57 141 L52 195 L72 179 L63 207 L110 114 L108 170 L150 211 L173 212 L110 114 L78 169Z', '#668ac6')
    path(c, 'M37 179 L57 141 L79 171 L61 162 L55 172 L52 165Z M87 154 L110 114 L138 157 L114 141 L110 153 L104 144Z', white)
    c.restore()
    for (const [x, y, s] of [[23, 236, .68], [51, 224, .83], [78, 215, .46], [209, 222, .6]]) {
      c.save()
      c.translate(x, y)
      c.scale(s, s)
      path(c, 'M-3 0 V-15 H3 V0Z', '#ac6f54', ink)
      path(c, 'M0 -58 L-12 -35 H-7 L-18 -14 Q0 -7 18 -14 L7 -35 H12Z', '#329d88', ink, 2)
      path(c, 'M0 -58 L-9 -40 L0 -44 L9 -40Z M-15 -20 L0 -29 L14 -20 L0 -24Z', '#cbfff0')
      c.restore()
    }
    // Wide, overlapping ledges share their coordinates with each landing.
    for (let i = steps.length - 1; i >= 0; i--) {
      const [x, y] = steps[i]
      c.save()
      c.translate(x, y)
      const w = i === 3 ? 42 : 23
      const h = 244 - y
      path(c, `M-24 2 L${w} 2 L${w + 8} ${h - 8} Q${w} ${h} 0 ${h} H-31Z`,
        gradient(c, 5, h, '#959ac5', '#535783'), ink)
      path(c, `M0 3 L-12 ${h} L7 ${h - 2} L16 4Z`, '#494d7e')
      if (h > 22) path(c, `M${w} 7 l-10 15 13 -6Z`, '#494d7e')
      path(c, `M-26 2 Q-25 -4 -13 -3 H${w - 5} Q${w + 7} -4 ${w + 4} 6 Q${w - 4} 11 ${w - 9} 5 Q4 5 0 9 Q-8 14 -10 6 Q-30 12 -26 2Z`,
        gradient(c, 0, 10, white, '#a0ddff'), '#3c5686')
      c.restore()
    }
    const raise = smooth((t - 6.18) / .77)
    if (raise) {
      front.save()
      front.translate(137, 186)
      front.scale(raise, raise)
      path(front, 'M0 0 V-103', null, ink, 4)
      path(front, 'M0 0 V-103', null, '#fff8c8', 1.6)
      oval(front, 0, -104, 3.3, 3.3, '#ffbf4c', ink)
      const flap = 4 * sin(t * 9)
      path(front, `M0 -100 C-14 ${-107 + flap} -23 ${-92 - flap} -41 -99 L-33 ${-87 + flap} L-41 -76 C-23 ${-69 - flap} -14 ${-84 + flap} 0 -77Z`,
        gradient(front, -100, -73, '#ff9c5c', '#ff415a'), ink)
      sparkle(front, -17, -89 + flap * .33, 8)
      front.restore()
      for (let i = 0; i < 4; i++) sparkle(front, 92 + 39 * i, 72 + 6 * cos(i * 2), raise * (4 + 3 * sin(t * 6 + i)))
    }
    for (let i = 1; i < steps.length; i++) {
      const u = (t - (.31 + i * 2)) / .51
      if (u <= 0 || u >= 1) continue
      const [x, y] = steps[i]
      for (let j = -3; j <= 3; j++) {
        oval(front, x + j * (4 + 7 * u), y - arc(u) * (18 - Math.abs(j) * 4), 4 * (1 - u), 3 * (1 - u), white)
      }
    }
  }

  function terminal(c, t) {
    c.save()
    c.translate(125, 83 + 2 * sin(t * 3))
    path(c, 'M9 0 H89 Q98 0 98 9 V71 Q98 80 89 80 H9 Q0 80 0 71 V9 Q0 0 9 0Z',
      gradient(c, 0, 80, '#33417c', '#141e42'), ink, 2)
    path(c, 'M1 14 V9 Q1 1 9 1 H89 Q97 1 97 9 V14Z', '#92a8f2')
    for (const [i, color] of ['#ff6e78', '#ffdc6c', '#65ffcf'].entries()) oval(c, 9 + i * 8, 8, 2.5, 2.5, color)
    if (t < 7.1) {
      let chars = Math.floor(44 * clamp((t - .72) / 6))
      c.font = 'bold 10px monospace'
      for (const [i, line] of ['let fish = {', '  x: 0,', '  y: 8', '}', 'swim(fish)'].entries()) {
        c.fillStyle = ['#d9b5ff', '#70edff', '#70edff', '#d9b5ff', '#ffe68e'][i]
        c.fillText(line.slice(0, chars), 8, 26 + 11 * i)
        if (chars <= line.length) {
          if (Math.floor(t * 4) % 2) c.fillRect(9 + c.measureText(line.slice(0, chars)).width, 18 + 11 * i, 4, 9)
          break
        }
        chars -= line.length + 1
      }
    } else {
      // The little fish from the code swims across the terminal.
      path(c, 'M10 26 l4 4 7 -8', null, '#6fffd9', 2.5)
      c.fillStyle = '#6fffd9'
      c.font = 'bold 10px monospace'
      c.fillText('RUN OK', 28, 30)
      c.save()
      c.translate(32 + (t - 7.1) * 14, 53 + 4 * sin(t * 5))
      c.scale(3, 3)
      path(c, 'M-4 -2 H-2 V-3 H2 V-2 H4 V-1 H5 V2 H3 V3 H-2 V2 H-4Z', '#ffbc59')
      path(c, 'M-4 -1 H-6 V-2 H-7 V2 H-6 V1 H-4Z M-2 -3 V-4 H1 V-3Z M-2 2 V4 H1 V2Z', '#ff7b59')
      c.fillStyle = ink
      c.fillRect(2, -1, 1, 1)
      c.restore()
      for (let i = 0; i < 3; i++) oval(c, 86 - i * 3, 63 - ((t * 19 + i * 11) % 32), i + 1, i + 1, '#9defff')
    }
    c.restore()
  }

  function code(back, c, t, p) {
    terminal(back, t)
    path(c, 'M16 215 L203 215 L220 230 Q223 240 211 241 H19 Q7 240 10 230Z', '#bd7257', ink, 2)
    path(c, 'M10 230 L22 211 H203 L220 230Z', gradient(c, 211, 230, '#ffe9ae', '#ffba78'), ink)
    // Keyboard and alternating cuffs disappear behind the tilted display.
    path(c, 'M54 223 L65 207 H148 L154 223Z', '#8496c5', ink)
    for (let j = 0; j < 3; j++) {
      for (let i = 0; i < 8; i++) {
        c.fillStyle = t < 7.1 && i === Math.floor(t * 9 + j) % 8 ? '#69faff' : white
        c.fillRect(66 + i * 9 - 2 * j, 209 + j * 5, 7, 3)
      }
    }
    for (const side of [-1, 1]) {
      const lift = t < 7.1 ? 4 * Math.max(0, side * sin(t * 17)) : 2
      const x = 83 + side * 16
      const shoulder = p.x + 4 + side * 23
      const sleeve = `M${shoulder} ${p.y - 56} Q${shoulder + side * 12} 201 ${x} ${205 - lift}`
      path(c, sleeve, null, '#22243c', 16)
      path(c, sleeve, null, gradient(c, 178, 204, '#292b46', '#474b6e', '#2c2c4a'), 13)
      path(c, `M${x - 6} ${201 - lift} q6 -5 12 0`, null, '#e0b785', 1.4)
      oval(c, x, 205 - lift, 9, 6, '#fff2e5', ink)
      oval(c, x + 1, 209 - lift, 6.5, 5, '#ffe3cf', ink)
    }
    path(c, 'M73 222 H189 Q190 229 182 229 H81 Q73 229 73 222Z', '#9bb0dc', ink, 2)
    path(c, 'M106 222 L117 173 Q118 169 124 169 H192 Q200 169 198 176 L187 222Z',
      gradient(c, 169, 222, '#859cee', '#46529d'), ink, 2)
    path(c, 'M110 219 L120 175 Q121 172 126 172 H192', null, '#c4dcff', 2)
    path(c, 'M145 190 l-7 6 6 5 M156 188 l-7 16 M162 190 l6 6 -7 5', null, t < 7.1 ? white : '#71ffde', 3)
    path(c, 'M29 202 Q11 200 18 212 Q20 216 29 216', null, ink, 6)
    path(c, 'M29 202 Q11 200 18 212 Q20 216 29 216', null, '#ffad80', 3)
    path(c, 'M25 198 H51 L49 218 Q38 225 27 218Z', gradient(c, 198, 220, '#ffbd84', '#ff7072'), ink)
    oval(c, 38, 198, 13, 3.6, '#79453b', ink)
    sparkle(c, 38, 210, 5)
    for (let i = 0; i < 2; i++) {
      const x = 33 + i * 9
      const drift = 7 * sin(4 * t + i)
      path(c, `M${x} 191 q${drift} -5 0 -10 t0 -11`, null, '#fffcf2db', 2.3)
    }
  }

  const scenes = { surf, climb, code }

  function start(stage, action, cues, duration) {
    const ratio = Math.min(2, window.devicePixelRatio || 1)
    function layer() {
      const canvas = document.createElement('canvas')
      canvas.className = 'props'
      canvas.setAttribute('aria-hidden', 'true')
      canvas.width = 230 * ratio
      canvas.height = 276 * ratio
      const c = canvas.getContext('2d')
      c.scale(ratio, ratio)
      c.lineJoin = c.lineCap = 'round'
      return c
    }
    const back = layer()
    const front = layer()
    stage.before(back.canvas)
    stage.after(front.canvas)
    stage.style.transformOrigin = '50% 185px'
    const startTime = performance.now()
    let pending, last = -1
    function tick(now) {
      const t = (now - startTime) / 1000
      if (t < duration) pending = requestAnimationFrame(tick)
      if (Math.floor(t * 30) === last) return
      last = Math.floor(t * 30)
      const p = pose(action, t, cues, duration)
      stage.style.transform = `translate(${p.x - 115}px,${p.y - 268}px) rotate(${p.angle}deg) scale(${p.scale})`
      for (const c of [back, front]) {
        c.clearRect(0, 0, 230, 276)
        c.canvas.style.opacity = smooth((p.fade - .25) / .75)
      }
      scenes[action](back, front, t, p)
    }
    tick(startTime)
    return {
      cancel() {
        cancelAnimationFrame(pending)
        back.canvas.remove()
        front.canvas.remove()
        stage.style.transformOrigin = stage.style.transform = ''
      },
    }
  }

  return { start, pose }
})()

if (typeof module !== 'undefined') module.exports = PropScenes

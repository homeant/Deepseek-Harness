import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { unlink } from 'node:fs/promises'
import { promisify } from 'node:util'

const run = promisify(execFile)
const ffmpeg = ['/opt/homebrew/bin/ffmpeg', '/usr/local/bin/ffmpeg'].find(existsSync) || 'ffmpeg'
const side = 512
const size = side * side
const invalid = () => { throw Error('四格绿幕动作图不符合要求') }

// Keep one connected full-body silhouette per quadrant. Loose specks,
// borders and unrelated marks outside that silhouette are not poses.
function pose(rgb, index) {
  const offset = (index % 2 + Math.floor(index / 2) * side * 2) * side
  const rgba = Buffer.alloc(size * 4)
  const components = new Uint32Array(size)
  const queue = new Uint32Array(size)
  let green = 0
  for (let p = 0; p < size; p++) {
    const i = (offset + p + Math.floor(p / side) * side) * 3
    const r = rgb[i], g = rgb[i + 1], b = rgb[i + 2]
    const excess = g - Math.max(r, b)
    if (excess > 75 && g > 120) green++
    const alpha = Math.max(0, Math.min(1, (88 - excess) / 66))
    rgba[p * 4] = r
    rgba[p * 4 + 1] = Math.min(g, Math.max(r, b) + 12)
    rgba[p * 4 + 2] = b
    rgba[p * 4 + 3] = Math.round(alpha * 255)
  }
  if (green < size * .28) invalid()
  let largest = 0, second = 0, main = 0
  for (let start = 0; start < size; start++) {
    if (components[start] || !rgba[4 * start + 3]) continue
    let count = 0
    const visit = p => {
      if (components[p] || !rgba[4 * p + 3]) return
      components[p] = start + 1
      queue[count++] = p
    }
    visit(start)
    for (let k = 0; k < count; k++) {
      const p = queue[k]
      if (p % side) visit(p - 1)
      if (p % side !== side - 1) visit(p + 1)
      if (p >= side) visit(p - side)
      if (p < size - side) visit(p + side)
    }
    if (count > largest) {
      second = largest
      largest = count
      main = start + 1
    } else second = Math.max(second, count)
  }
  if (largest < size * .08 || second > largest * .22) invalid()
  let left = side, top = side, right = 0, bottom = 0
  for (let p = 0; p < size; p++) {
    if (components[p] !== main) { rgba.writeUInt32LE(0, p * 4); continue }
    const x = p % side, y = Math.floor(p / side)
    left = Math.min(x, left)
    right = Math.max(x, right)
    top = Math.min(y, top)
    bottom = Math.max(y, bottom)
  }
  const w = right - left + 1, h = bottom - top + 1
  if (Math.min(left, top, side - right - 1, side - bottom - 1) < 3 ||
      h < 220 || w < 110 || w > h * 1.35 || Math.abs(left + right - side) > 160) invalid()
  return { rgba, left, top, w, h }
}

// Normalize to the bundled clips' foot line and framing. Scale all four
// drawings together so a crouch or a raised hand retains its displacement.
export function cutPoses(rgb, aspect = 1) {
  if (rgb.length !== size * 12) invalid()
  const poses = [0, 1, 2, 3].map(i => pose(rgb, i))
  const height = Math.max(...poses.map(p => p.h))
  // Undo the decode to a square grid if Doubao returned a landscape sheet.
  const scale = Math.min(266 / height, 264 / Math.max(...poses.map(p => p.w * aspect)))
  const horizontal = scale * aspect
  const frames = []
  for (const { rgba, left, top, w, h } of poses) {
    if (h < height * .69) invalid()
    const frame = Buffer.alloc(640 * 360 * 4)
    const width = Math.round(w * horizontal), rows = Math.round(h * scale)
    for (let y = 0; y < rows; y++) {
      const row = (top + Math.floor(y / scale)) * side + left
      const out = (330 - rows + y) * 640 + 320 - Math.floor(width / 2)
      for (let x = 0; x < width; x++) {
        const src = row + Math.floor(x / horizontal)
        frame.writeUInt32LE(rgba.readUInt32LE(src * 4), (out + x) * 4)
      }
    }
    frames.push(frame)
  }
  const distinct = []
  for (const frame of frames) {
    if (distinct.every(other => {
      let changes = 0
      for (let p = 0; p < frame.length; p += 4) {
        if (Math.abs(frame[p + 3] - other[p + 3]) > 96 ||
            Math.abs(frame[p] - other[p]) + Math.abs(frame[p + 2] - other[p + 2]) > 110) changes++
      }
      return changes > 1200
    })) distinct.push(frame)
  }
  if (distinct.length < 3) invalid()
  return frames
}

export async function checkEncoder(signal) {
  const { stdout } = await run(ffmpeg, ['-hide_banner', '-encoders'], { timeout: 5000, signal })
  if (!stdout.includes('libvpx-vp9')) throw Error('需要 FFmpeg 的 libvpx-vp9 编码器')
}

export async function makeMotion(image, target, signal) {
  if (image.width < 768 || image.height < 768 || image.width * image.height > 24e6) invalid()
  const { stdout } = await run(ffmpeg, ['-v', 'error', '-f', 'png_pipe', '-i', image.file,
    '-frames:v', '1', '-vf', 'scale=1024:1024:flags=lanczos', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'],
  { encoding: 'buffer', maxBuffer: size * 13, timeout: 15000, signal })
  const frames = cutPoses(stdout, image.width / image.height)
  // Each 2.5 s phrase has anticipation, a quick reach, a hold and a return.
  const beats = [0, 0, 0, 1, 1, 2, 2, 3, 3, 3, 3, 3, 2, 2, 1, 1, 0, 0, 0, 0]
  const job = run(ffmpeg, ['-v', 'error', '-f', 'rawvideo', '-pixel_format', 'rgba',
    '-video_size', '640x360', '-framerate', '8', '-i', '-', '-an', '-c:v', 'libvpx-vp9',
    '-pix_fmt', 'yuva420p', '-auto-alt-ref', '0', '-threads', '2', '-speed', '4',
    '-crf', '22', '-b:v', '0', '-f', 'webm', '-n', target], { timeout: 45000, signal })
  const input = job.child.stdin
  input.on('error', () => {}) // The child reports failure through job.
  let i = 0
  function pump() {
    while (i < beats.length * 4) if (!input.write(frames[beats[i++ % beats.length]])) return input.once('drain', pump)
    input.end()
  }
  pump()
  try {
    await job
  } catch (error) {
    await unlink(target).catch(() => {})
    throw error
  }
}

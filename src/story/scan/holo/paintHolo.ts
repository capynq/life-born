import { clamp, mix, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { Line, P } from './lines'

const PALE: RGB = [240, 252, 255]
const SCAR: RGB = [255, 150, 74]
const BACK: RGB = [8, 14, 26]

/* How a drawing stands: its middle on the screen, its size, how far it is turned and leans, and how much of it is built, 0 to 1 from the ground up. */
export interface Pose {
  x: number
  y: number
  size: number
  turn: number
  tilt: number
  show: number
  t: number
}

/* A little dark behind it, so that light can be seen as light. */
function paintBack(p: Screen, { x, y, size, show }: Pose): void {
  const w = size * 1.5
  const deep = size > 30 ? 0.5 : 0.62
  for (let j = Math.floor(-w); j <= w; j++) {
    for (let i = Math.floor(-w); i <= w; i++) {
      const d = Math.hypot(i, j * 1.15) / w
      if (d < 1) {
        p.ink(x + i, y + j, BACK, deep * clamp((1 - d) * 2.2) * show)
      }
    }
  }
}

/* One stroke between two points of the drawing, as `turned` gives them: right, down, nearer, and how high it is. */
type Turned = readonly [number, number, number, number]

function stroke(p: Screen, a: Turned, b: Turned, ink: RGB, { x, y, size, show, t }: Pose): void {
  const cut = mix(-1.3, 1.3, show)
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) * size))
  for (let q = 0; q < n; q++) {
    const f = q / n
    if (mix(a[3], b[3], f) <= cut) {
      const Y = Math.round(y + mix(a[1], b[1], f) * size)
      const row = (((Y + Math.floor(t * 7)) % 5) + 5) % 5 === 0 ? 0.6 : 1
      p.add(Math.round(x + mix(a[0], b[0], f) * size), Y, ...ink, clamp(0.66 + mix(a[2], b[2], f) * 0.46, 0.26, 1) * row)
    }
  }
}

export function paintHolo(p: Screen, lines: readonly Line[], c: RGB, pose: Pose): void {
  const co = Math.cos(pose.turn)
  const si = Math.sin(pose.turn)
  const { tilt } = pose
  const rise = Math.sqrt(1 - tilt * tilt)
  const turned = ([x, y, z]: P): Turned => {
    const near = z * co - x * si
    return [x * co + z * si, -y * rise + near * tilt, near, y]
  }
  paintBack(p, pose)
  for (const l of lines) {
    const ink = l.c === 0 ? c : l.c === 1 ? PALE : SCAR
    let last = turned(l.p[0])
    for (let k = 1; k < l.p.length; k++) {
      const next = turned(l.p[k])
      stroke(p, last, next, ink, pose)
      last = next
    }
  }
}

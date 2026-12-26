import type { RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { GAP } from '../things/inks.constants'

/* Half as wide as the open gap and the warmth in it are, in cells. */
const OPEN = { r: 0.68, light: 0.46, c: [255, 110, 50] } as const
const BEAD = { r: 0.98, rim: 0.2, top: 0.42, aside: 0.26 } as const
const HOT: RGB = [255, 170, 80]
const EDGE: RGB = [30, 20, 32]

interface Place {
  x: number
  y: number
}

/* A seam from near, all round about (x, y): `bead` tells place by place how hot it is, 0 where it is open. What is open is one dark cleft with the warmth of the work in it; what is closed lies drop over drop, the scales of a weld. */
export function nearSeam(p: Screen, way: readonly Place[], bead: Float32Array, { x, y, t, show }: Place & { t: number; show: number }, inkOf: (hot: number) => RGB): void {
  const n = way.length
  const at = way.map((k, q) => {
    const [a, b] = [way[(q + n - 1) % n], way[(q + 1) % n]]
    return { x: x + (a.x + k.x * 2 + b.x) / 4, y: y + (a.y + k.y * 2 + b.y) / 4 }
  })
  const open = at.flatMap((k, q) => (bead[q] === 0 ? [{ a: k, b: at[(q + 1) % n], warm: 0.5 + 0.25 * Math.sin(t * 3 + q * 0.3) }] : []))
  for (const { a, b } of open) {
    p.veil(...about(a, b), GAP, (u, v) => (off(u, v, a, b) < OPEN.r ? 1 : 0))
  }
  for (const { a, b, warm } of open) {
    p.veil(...about(a, b), OPEN.c, (u, v) => warm * Math.max(0, 1 - off(u, v, a, b) / OPEN.light))
  }
  at.forEach((k, q) => {
    if (bead[q] > 0 && show > 0) {
      drop(p, k, inkOf(bead[q]), bead[q], show)
    }
  })
}

const about = (a: Place, b: Place): [number, number, number, number] => [Math.min(a.x, b.x) - 1, Math.min(a.y, b.y) - 1, Math.max(a.x, b.x) + 1, Math.max(a.y, b.y) + 1]

/* How far a place is from the line between two others. */
function off(x: number, y: number, a: Place, b: Place): number {
  const [i, j] = [b.x - a.x, b.y - a.y]
  const f = Math.max(0, Math.min(1, ((x - a.x) * i + (y - a.y) * j) / (i * i + j * j || 1)))
  return Math.hypot(x - a.x - i * f, y - a.y - j * f)
}

function drop(p: Screen, { x, y }: Place, c: RGB, hot: number, show: number): void {
  const { r, rim, top, aside } = BEAD
  p.oval(x, y + 0.15, r + rim, r + rim, 0.8, EDGE, 0.55 * show)
  p.oval(x, y, r, r, 0.85, c, show)
  p.oval(x - aside, y - aside, top, top, 0.7, [255, 255, 255], 0.5 * show)
  if (hot > 0.3) {
    p.glow(x, y, 3.2, HOT, 0.3 * hot, 4)
  }
}

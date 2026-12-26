import { clamp, hash, mix, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'

/* An upright stone: its foot, how high and how half as wide, how far it leans for each cell up. */
interface Needle {
  x: number
  y: number
  high: number
  half: number
  lean: number
}

const DARK: RGB = [14, 14, 30]
const RIM = 0.34
/* A lump runs out to a point so far beyond its first and last row. */
const TIP = 1.2

const lit = (c: RGB, f: number): RGB => [Math.min(255, c[0] * f), Math.min(255, c[1] * f), Math.min(255, c[2] * f)]

/* One needle of a rare stone from near: three clean faces up to its point, with the light in it. */
export function nearNeedle(p: Screen, { x, y, high, half, lean }: Needle, c: RGB, glows: number): void {
  const top = y - high
  p.spread(Math.min(x, x + lean * high) - half - 1, top - 1, Math.max(x, x + lean * high) + half + 1, y + 1, 1, (u, v) => {
    const up = y + 0.4 - v
    const wide = half * clamp((high - up) / (half * 1.9))
    const i = u - x - lean * up
    if (Math.abs(i) > wide + RIM || up < -RIM || up > high + RIM) {
      return null
    }
    if (Math.abs(i) > wide || up < 0) {
      return DARK
    }
    const ridge = i + wide * 0.35
    const face = Math.abs(ridge) < 0.1 ? 1.5 : ridge < 0 ? 1.12 : i > wide * 0.45 ? 0.5 : 0.8
    const vein = hash(Math.floor(up * 1.7 + i * 1.2) + Math.floor(x) * 13, 5) < 0.12 ? 0.22 : 0
    return lit(c, (face + vein) * glows * (0.66 + (0.46 * up) / high))
  })
}

/* A lump from the outline of its rows, in planes: `STONE` from dark to light. */
export function nearLump(p: Screen, x: number, y: number, rows: readonly number[], stone: readonly RGB[], t: number): void {
  const widest = Math.max(...rows)
  const at = (v: number): number => {
    const j = v - y + rows.length / 2
    const k = Math.floor(j)
    return j < -TIP || j > rows.length - 1 + TIP ? -1 : mix(rows[k] ?? 0, rows[k + 1] ?? 0, j - k) + 0.3 * clamp(Math.min(j, rows.length - 1 - j) + 1)
  }
  p.spread(x - widest - 1, y - rows.length / 2 - 1, x + widest + 1, y + rows.length / 2 + 1, 1, (u, v, grain) => {
    const w = at(v)
    const i = u - x
    if (w < 0 || Math.abs(i) > w + RIM) {
      return null
    }
    if (Math.abs(i) > w) {
      return [20, 12, 34]
    }
    const j = v - y
    const [a, b] = [i + w * 0.35 + j * 0.12, i - w * 0.3 + j * 0.2]
    const crown = j + 2.6 - Math.abs(i) * 0.35
    const face = crown < 0 ? 2 : a < 0 ? 1 : b < 0 ? 2 : 0
    if (Math.min(Math.abs(a), Math.abs(b), Math.abs(crown)) < 0.12) {
      return stone[Math.min(3, face + 1)]
    }
    const turns = Math.sin(t * 1.3 + face * 2.1 - j * 0.35) * 0.9 + grain * 0.55
    return stone[clamp(face + (turns > 0.95 ? 1 : turns < -0.6 ? -1 : 0), 0, 3)]
  })
}

/* A mote of light with a soft rim. */
export function nearMote(p: Screen, x: number, y: number, r: number, c: RGB, a: number): void {
  p.shed(x - r - 1, y - r - 1, x + r + 1, y + r + 1, c, (u, v) => a * clamp((r - Math.hypot(u - x, v - y)) / r) ** 0.6)
}

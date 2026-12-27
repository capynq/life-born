import { hash, type RGB } from '../../base/math'
import { paintCut } from '../../land/near/fineCut'
import type { NearScreen } from '../../land/near/nearScreen'
import { BALLS, CORK, LEVEL, LINE, LUMPS, PLATES, SHAPE_INKS, SHAPES, WARE_INKS, WARES } from './inks.constants'
import type { Ball } from './load'
import type { Ware } from './wares'

const GLASS: RGB = [214, 232, 240]
const AIR: RGB = [210, 235, 245]
const WHITE: RGB = [255, 255, 255]
const ROUND = 5.25
const WALL = 0.7
const LIVES = 9

/* Plates and lumps from near: rivets, brushed steel, rust with ragged rims. */
export function nearIron(p: NearScreen, X: number, Y: number, shape: number): void {
  const k = shape % SHAPES.length
  const plate = k < PLATES || k >= PLATES + LUMPS
  paintCut(p, `iron${k}`, { rows: SHAPES[k], inks: SHAPE_INKS, flip: shape % 2 === 1, grain: plate ? 0.16 : 0.34, ragged: plate ? 0.35 : 0.7, knob: 'o' }, X - 7, Y - 6)
}

/* A small star of thin light runs over it. */
export function nearGlint(p: NearScreen, x: number, y: number, c: RGB, a: number): void {
  p.shed(x - 4, y - 4, x + 4, y + 4, c, (u, v) => {
    const [i, j] = [Math.abs(u - x), Math.abs(v - y)]
    const far = 1 - Math.max(i, j) / 4
    return far > 0 && Math.min(i, j) < 0.1 + 0.42 * far * far ? a * far : 0
  })
}

function nearCork(p: NearScreen, X: number, Y: number): void {
  p.spread(X - 3, Y - 8, X + 3, Y - 4, 1, (x, y) => {
    const [i, j] = [Math.abs(x - X), y - Y + 5.9]
    const half = 1.7 - j * 0.25
    return Math.abs(j) > 1 || i > half ? null : Math.abs(j) > 0.72 || i > half - 0.3 ? LINE : j > 0.3 ? [150, 68, 40] : x < X - 0.4 && j < -0.2 ? [240, 150, 104] : CORK
  })
}

/* A ball of glass from near: its wall, the water swaying in it, and whatever lives there. */
export function nearBall(p: NearScreen, kind: Ball, X: number, Y: number, t: number, full = 1): void {
  const inks = BALLS[kind]
  const low = LEVEL.empty + (LEVEL.full - LEVEL.empty) * full
  const box = [X - 6, Y - 6, X + 6, Y + 6] as const
  const inner = ROUND - WALL
  const level = (x: number): number => Y + low + Math.sin(t * 2.2 + (x - X) * 0.7) * 0.5
  const lives = Array.from({ length: kind === 'green' ? LIVES : 3 }, (_, k) => ({
    x: X + Math.sin(t * (0.3 + hash(k, 3) * 0.5) + k * 2.1) * 3.2,
    y: Y + 1.4 + Math.cos(t * (0.25 + hash(k, 5) * 0.4) + k * 1.3) * 2,
    r: 0.22 + hash(k, 7) * (kind === 'green' ? 0.42 : 0.14),
  }))
  p.veil(...box, LINE, (x, y) => (Math.hypot(x - X, y - Y) < ROUND + 0.35 ? 0.6 : 0))
  p.spread(...box, 0.92, (x, y, grain) => {
    if (Math.hypot(x - X, y - Y) > ROUND) {
      return null
    }
    const deep = y - level(x)
    if (deep < 0) {
      return deep > -0.12 ? AIR : inks[1]
    }
    if (deep < 0.32 || lives.some((k) => Math.hypot(x - k.x, y - k.y) < k.r)) {
      return inks[3]
    }
    const k = deep / 6 + grain * 0.22
    return inks[k > 0.75 ? 0 : k > 0.35 ? 1 : 2]
  })
  p.veil(...box, AIR, (x, y) => (Math.hypot(x - X, y - Y) < inner && y < level(x) ? 0.45 : 0))
  p.veil(...box, GLASS, (x, y) => {
    const d = Math.hypot(x - X, y - Y)
    return d > ROUND || d < inner ? 0 : (x - X + y - Y < 0 ? 0.92 : 0.4) * (d > ROUND - WALL * 0.6 ? 1 : 0.55)
  })
  p.veil(...box, WHITE, (x, y) => {
    const [i, j] = [x - X, y - Y]
    const d = Math.hypot(i, j)
    const way = Math.abs(Math.atan2(j, i) + 2.35)
    return (d > 3 && d < 3.7 && way < 0.42) || Math.hypot(i - 2.3, j - 2.6) < 0.4 ? 0.9 : 0
  })
  nearCork(p, X, Y)
}

/* What the peoples make, from near: a jar with its painted band, or a sheaf of single stalks. */
export function nearWare(p: NearScreen, kind: Ware, x: number, y: number): void {
  if (kind !== 'sheaf') {
    paintCut(p, kind, { rows: WARES[kind], inks: WARE_INKS, grain: 0.1, ragged: 0.12 }, x, y)
  } else {
    nearSheaf(p, x + 5, y + 6)
  }
}

const STALKS = 9
const { y: PALE, Y: RIPE, g: STRAW, G: DARK, r: BAND } = WARE_INKS

/* Each stalk leans out from the band at (X, Y), above to its ear and below to its foot. */
function nearSheaf(p: NearScreen, X: number, Y: number): void {
  const at = (x: number, y: number): RGB | null => {
    const j = y - Y
    if (Math.abs(j) < 0.75 && Math.abs(x - X) < 2.8) {
      return j < -0.35 ? [206, 84, 70] : BAND
    }
    for (let k = STALKS - 1; k >= 0; k--) {
      const n = (k * 4) % STALKS
      const lean = (n - (STALKS - 1) / 2) / ((STALKS - 1) / 2)
      const high = 4.6 - hash(n, 11) * 1.3
      const i = x - X - lean * (1.9 + (j < 0 ? -j * 0.55 : j * 0.65))
      if (j > 0 ? j < 3.8 && Math.abs(i) < 0.36 : -j < high - 1 && Math.abs(i) < 0.32) {
        return i < -0.05 ? STRAW : DARK
      }
      const e = (j + high) / 1.7
      const wide = 0.62 * Math.sqrt(Math.max(0, 1 - e * e))
      if (Math.abs(i) < wide) {
        return Math.abs(((j * 1.6 + Math.abs(i) * 1.4 + 40) % 1) - 0.5) > 0.36 ? DARK : i < 0 ? PALE : RIPE
      }
    }
    return null
  }
  const near = (x: number, y: number): boolean => at(x - 0.3, y) !== null || at(x + 0.3, y) !== null || at(x, y - 0.3) !== null || at(x, y + 0.3) !== null
  p.spread(X - 6, Y - 8, X + 6, Y + 5, 1, (x, y) => at(x, y) ?? (near(x, y) ? LINE : null))
}

import { bayer } from '../../base/math'
import { FORE } from '../ground/ground.constants'
import { puff } from './puff'

/* Where the ground lies on the screen: the picture's point (cx, cy) stands at (sx, sy), `z` cells to a pixel of it. */
export interface View {
  cx: number
  cy: number
  sx: number
  sy: number
  z: number
}

/* A round of green that has spread from where the boots left life; `r` in cells of the ground. */
export interface Patch {
  col: number
  row: number
  r: number
  /* The world's own mats keep to no round: they lie wherever life takes sooner than this, 0 to 255. */
  least?: number
}

/* Waves are seen this near the shore. */
export const SURF = 24
const FOAM = [246, 240, 226] as const

/* Light laid over a colour of the picture. */
export function lift(c: number, a: number): number {
  const r = c & 255
  const g = (c >> 8) & 255
  const b = (c >> 16) & 255
  return (0xff000000 | ((b + (FOAM[0] - b) * a) << 16) | ((g + (FOAM[1] - g) * a) << 8) | (r + (FOAM[2] - r) * a)) >>> 0
}

/* Low waves come in and end as foam on the shore; far out only a glint here and there. */
export function surf(ink: number, d: number, col: number, row: number, t: number): number {
  if (d < SURF) {
    const k = (d + puff(col * 2, row * 3) * 9 + t * 3.2) % 17
    if (k < 1.1 && 1 - d / SURF > bayer(col, row) * 0.9 - 0.05) {
      return lift(ink, d < 4 ? 0.5 : 0.22)
    }
    return d < 1.4 ? lift(ink, 0.3) : ink
  }
  return ((col * 7 + row * 131) & 1023) === ((Math.floor(t * 0.8 + row * 0.37) * 37) & 1023) ? lift(ink, 0.3) : ink
}

/* How far into the green a cell lies: its own readiness against its way from where life began. */
export function isGreen(patches: readonly Patch[], soon: number, col: number, row: number): boolean {
  for (const p of patches) {
    if (p.least !== undefined) {
      if (soon > p.least) {
        return true
      }
      continue
    }
    const dx = col - p.col
    const dy = (row - p.row) / FORE
    const r = p.r * (soon / 255)
    if (dx * dx + dy * dy < r * r) {
      return true
    }
  }
  return false
}

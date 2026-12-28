import type { Screen } from '../../../base/screen'
import { BODY, LEGS as STANDS } from '../../../land/pilot/pilot.constants'
import type { Hide } from '../homes.constants'
import { HIDDEN } from './body.constants'
import { paintLegs, type Drifting } from './legs'

const ROWS = [...BODY.side, ...STANDS.side[0]]
const WIDE = ROWS[0].length
const GLASS = 'gGl'

const isHim = (i: number, j: number): boolean => (ROWS[j]?.[i] ?? '.') !== '.'

/* Of him as he stands the cells that `is` tells, from the middle of his soles. */
function cells(is: (i: number, j: number) => boolean): readonly (readonly [number, number])[] {
  const out: [number, number][] = []
  for (let j = -1; j < ROWS.length; j++) {
    for (let i = -1; i <= WIDE; i++) {
      if (is(i, j)) {
        out.push([i - WIDE / 2, j - ROWS.length])
      }
    }
  }
  return out
}

const LINE = cells((i, j) => !isHim(i, j) && (isHim(i - 1, j) || isHim(i + 1, j) || isHim(i, j - 1) || isHim(i, j + 1)))
const VISOR = cells((i, j) => isHim(i, j) && GLASS.includes(ROWS[j][i]))

/* It is dark behind it: what of his suit one sees in the gaps does not shine. */
export function shadeOf({ px, w, h }: Screen, X: number, Y: number, { x }: Hide, floor: number): void {
  const left = 1 - HIDDEN.shade
  for (let y = Math.max(0, Y + floor - ROWS.length - 3); y < Math.min(h, Y + floor); y++) {
    for (let i = Math.max(0, X + x - HIDDEN.half); i < Math.min(w, X + x + HIDDEN.half); i++) {
      const q = (y * w + i) * 4
      px[q] *= left
      px[q + 1] *= left
      px[q + 2] *= left
    }
  }
}

/* He behind it, over all that covers him: the line about him, his visor, and the legs that drift out. */
export function paintHidden(s: Screen, X: number, Y: number, v: Drifting & { left: boolean }): void {
  const { hide: { x }, sole, left } = v
  const [cx, cy] = [X + x, Y + Math.floor(sole)]
  const across = (i: number): number => cx + (left ? -1 - i : i)
  for (const [i, j] of LINE) {
    s.ink(across(i), cy + j, HIDDEN.line, HIDDEN.much)
  }
  for (const [i, j] of VISOR) {
    s.ink(across(i), cy + j, HIDDEN.glass, HIDDEN.shine)
  }
  const [gi, gj] = VISOR[VISOR.length >> 1]
  s.glow(across(gi), cy + gj, HIDDEN.glow, HIDDEN.glass, 0.4, 4)
  paintLegs(s, X, Y, v)
}

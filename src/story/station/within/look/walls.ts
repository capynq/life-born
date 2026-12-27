import { hash, type RGB } from '../../../base/math'
import { rim } from '../../look/cut'
import { FRAME, SEAM } from '../../look/look.constants'
import type { Plate } from '../../look/plate'
import { bar, flat, shadeOf } from '../../look/shapes'
import { WHITE, type Dyes } from '../../look/yard/inks'
import type { Box } from '../../plans/plan'
import { INNER, MOUTH, SEEN, WAYS } from '../../plans/yardRooms.constants'

/* So many columns of a wall are laid in one step. */
const SLICE = 24
const CREAM: readonly RGB[] = [[142, 140, 146], [162, 158, 160], [178, 172, 170], [190, 184, 178]]

/* What the wall of a room is made of: how far apart its hoops stand, from which row down it wears their colour. */
export interface Papered { hoop: number; dado: number; dyes: Dyes; salt: number }

/* The far wall of a room that is looked after: hoops, light panels between them, and their colour along the floor. */
export function* wall(p: Plate, { x0, y0, x1, y1 }: Box, { hoop, dado, dyes, salt }: Papered): Generator<void> {
  const mid = (y0 + y1) / 2
  for (let x = x0; x < x1; x++) {
    const at = (x - x0 + 6) % hoop
    const n = Math.floor((x - x0 + 6) / hoop)
    for (let y = y0; y < y1; y++) {
      const v = (y - mid) / (y1 - y0)
      if (at < 4) {
        p.put(x, y, FRAME[at === 0 ? 1 : 2], at === 0 ? -0.7 : at === 3 ? 0.7 : 0, -v, 0.8)
        continue
      }
      const row = Math.floor((y - y0) / 22)
      const seam = at === 4 || (y - y0) % 22 === 0
      const c = y === dado ? dyes.pale : y > dado ? (hash(n * 7 + row, salt) > 0.5 ? dyes.mid : dyes.deep) : shadeOf(CREAM, n * 13 + row, salt, 0)
      p.put(x, y, seam && y !== dado ? SEAM : c, 0, -v * 1.1, 0.75)
    }
    if ((x - x0) % SLICE === SLICE - 1) {
      yield
    }
  }
  yield
}

/* What one walks on, its edge toward us. */
export function floorOf(p: Plate, x0: number, x1: number, y: number): void {
  flat(p, { x0, y0: y - 2, x1, y1: y }, (x) => (x % 9 === 0 ? FRAME[0] : FRAME[2]), 0, -0.8)
}

/* The edge of all that is cut open. */
export const cutOf = (p: Plate): void => rim(p, { rooms: SEEN, doors: [MOUTH, INNER, ...WAYS] })

/* A frame about a way through. */
export function frameOf(p: Plate, { x0, y0, x1, y1 }: Box, c: RGB): void {
  for (let x = x0; x < x1; x++) {
    for (let y = y0; y < y1; y++) {
      p.put(x, y, x === x0 || x === x1 - 1 ? FRAME[3] : c, 0, 0, 1)
    }
  }
}

/* A shelf with what stands on it: books, jars and a cup or two, no two alike. */
export function shelf(p: Plate, x0: number, x1: number, y: number, salt: number, dyes: Dyes): void {
  const inks: readonly RGB[] = [dyes.fill, dyes.pale, [178, 98, 70], [206, 172, 98], [96, 132, 128], WHITE[1]]
  for (let x = x0 + 1, k = 0; x < x1 - 4; k++) {
    const wide = 2 + Math.floor(hash(k, salt) * 3)
    const high = 5 + Math.floor(hash(k, salt + 1) * 6)
    if (hash(k, salt + 2) > 0.24) {
      const c = inks[Math.floor(hash(k, salt + 3) * inks.length)]
      flat(p, { x0: x, y0: y - high, x1: x + wide, y1: y }, (_, j) => (j === y - high + 2 && wide > 2 ? WHITE[2] : c))
    }
    x += wide + (hash(k, salt + 4) > 0.7 ? 2 : 0)
  }
  flat(p, { x0, y0: y, x1, y1: y + 2 }, () => [126, 84, 58], 0, -0.6)
  bar(p, x0 + 3, y + 2, x0 + 3, y + 5, 1, FRAME[1])
  bar(p, x1 - 4, y + 2, x1 - 4, y + 5, 1, FRAME[1])
}

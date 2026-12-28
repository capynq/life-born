import { clamp } from '../../base/math'
import { SLANT } from '../../land/near/figure/figure.constants'
import type { Corner, Place, Puppet } from '../../land/near/figure/puppet'
import type { Stuff } from '../../land/near/figure/stuff'
import { clothAt, GRID, isHole, type Cloth } from './cloth'

/* What the cloth is sewn from, near. */
export interface Stuffs {
  cloth: readonly Stuff[]
  thread: Stuff
}

/* So many folds a patch is wide, how broad a seam is and how long its stitches, in patches; how far the light takes it. */
const SEWN = { folds: 2, seam: 0.09, stitch: 5, from: 0.5, k: 0.42 } as const

/* The cloth from near: a sheet between places, `a` -1 to 1 across and `b` 0 to 1 down, sewn from patches; `puff`: how round it stands between its cords, of its light. */
export function sheet(k: Puppet, suit: Cloth, { cloth, thread }: Stuffs, place: (a: number, b: number) => Place, puff = 0): void {
  const across = GRID.across * SEWN.folds
  const down = suit.torn > 0 ? GRID.down * 2 : GRID.down
  const at = Array.from({ length: down + 1 }, (_, j) => Array.from({ length: across + 1 }, (_, i) => place((i / across) * 2 - 1, j / down)))
  const lit = at.map((row, j) => row.map((_, i) => lightOf(k, at, i, j)))
  const seams = (s: number, t: number): Stuff | null => {
    const [x, y] = [s % 1, t % 1]
    return (s > 1 && x < SEWN.seam && (y * SEWN.stitch) % 1 < 0.6) || (t > 1 && y < SEWN.seam && (x * SEWN.stitch) % 1 < 0.6) ? thread : null
  }
  for (let j = 0; j < down; j++) {
    for (let i = 0; i < across; i++) {
      if (isHole(suit, ((i + 0.5) / across) * 2 - 1, (j + 1) / down)) {
        continue
      }
      const corner = (x: number, y: number): Corner => ({
        ...at[y][x], light: clamp(lit[y][x] + (x % SEWN.folds === 0 ? -puff : puff)), s: x / SEWN.folds, t: (y * GRID.down) / down,
      })
      const [a, b, c, d] = [corner(i, j), corner(i + 1, j), corner(i + 1, j + 1), corner(i, j + 1)]
      const [m, n] = [Math.floor(i / SEWN.folds), Math.floor((j * GRID.down) / down)]
      const stuff = cloth[clothAt(suit, m, n) % cloth.length]
      const sewn = (m > 0 && i % SEWN.folds === 0) || n > 0 ? seams : null
      k.cloth(a, b, c, stuff, sewn)
      k.cloth(a, c, d, stuff, sewn)
    }
  }
}

/* By how the sheet leans there; whichever side of it one sees. */
function lightOf(k: Puppet, at: readonly (readonly Place[])[], i: number, j: number): number {
  const [l, r] = [at[j][Math.max(0, i - 1)], at[j][Math.min(at[j].length - 1, i + 1)]]
  const [o, u] = [at[Math.max(0, j - 1)][i], at[Math.min(at.length - 1, j + 1)][i]]
  const [ax, au, ad, bx, bu, bd] = [r.x - l.x, r.u - l.u, r.d - l.d, u.x - o.x, u.u - o.u, u.d - o.d]
  const [x, y, d] = [au * bd - ad * bu, ad * bx - ax * bd, ax * bu - au * bx]
  const seen = d + y * SLANT < 0 ? -1 : 1
  return SEWN.from + SEWN.k * k.lit(x * seen, y * seen, d * seen)
}

import { clamp, type RGB } from '../../../base/math'
import { Plate } from '../../look/plate'
import { touches } from '../../look/yard/clip'
import type { Hard } from '../../plans/plan'
import { SHIP_BOX } from '../../plans/yard.constants'
import type { Hull } from '../../yard/growth'
import type { SeatBox } from '../make'
import type { Body } from './body'
import { DEPTH, REACH, type Thing } from './draft'

const { left: LEFT, w: WIDE } = SHIP_BOX
/* So steep a ridge can still be walked, in cells down or up per column. */
const STEEP = 5
/* How thick the beam under her back is, and how far apart its joints. */
const BEAM = { thick: 8, joint: 24 } as const
/* So much of a plate on her back may lie behind something else at most. */
const COVERED = 0.3

/* The way along her back, column by column, with the beam that carries it: what one can stand on is what is painted, for both come from here. */
export class Ridge {
  /* From here on it is no steeper than one can walk. */
  readonly from: number
  private readonly to: number
  private readonly z: number
  private readonly tops = new Float32Array(WIDE)

  constructor(main: Body) {
    this.to = main.x1
    this.z = main.z + DEPTH.ribs + 1
    this.tops.fill(main.topAt(main.x1), 0)
    let from = main.x1 - 1
    for (let x = main.x1 - 1; x >= main.x0; x--) {
      this.tops[x - LEFT] = main.topAt(x)
      if (from === x + 1 && Math.abs(main.topAt(x) - main.topAt(x + 1)) <= STEEP) {
        from = x
      }
    }
    this.tops.fill(main.topAt(main.x0), 0, main.x0 - LEFT)
    this.from = from
  }

  at(x: number): number {
    return this.tops[clamp(Math.floor(x) - LEFT, 0, WIDE - 1)]
  }

  /* Its lower edge in a column, as far as the ribs stand that carry it; else its upper one. */
  private foot(x: number, end: number): number {
    return this.at(x) + (x < end ? BEAM.thick : 0)
  }

  hard(end: () => number): Hard {
    return { x0: this.from, x1: this.to, top: (x) => this.at(x), foot: (x) => this.foot(x, end()) }
  }

  beam(ink: readonly RGB[], end: (hull: Hull) => number): Thing {
    const { from: x0, to: x1 } = this
    const seen = this.tops.slice(x0 - LEFT, x1 - LEFT)
    return { x0, x1, y0: Math.min(...seen), y1: Math.max(...seen) + BEAM.thick, z: this.z, lay: (p, hull) => {
      const till = end(hull)
      const { left, w } = p.box
      for (let x = Math.max(x0, left); x < Math.min(x1, left + w); x++) {
        const joint = (x - x0) % BEAM.joint
        const top = Math.floor(this.at(x))
        for (let y = top; y < this.foot(x, till); y++) {
          const e = y - top
          p.put(x, y, ink[joint < 2 || e > 6 ? 1 : e < 2 ? 3 : 2], joint === 2 ? -0.4 : 0, (e - 3) * 0.2, 0.75)
        }
      }
    } }
  }
}

/* Of plates on her back: whether something of her that is set before her skin hides so much of one, or she is so thin there, that one would not see it sit there. All of them are looked at on one picture, for to paint her for each is dear. */
export function covered(main: Body, things: readonly Thing[], done: Hull, seats: readonly SeatBox[]): boolean[] {
  const rows = seats.map(({ x0, x1, top, foot }) => [Math.floor(Math.min(top(x0), top(x1 - 1))), Math.ceil(Math.max(foot(x0), foot(x1 - 1)))] as const)
  const [left, high] = [Math.min(...seats.map(({ x0 }) => x0)), Math.min(...rows.map(([y0]) => y0))]
  const p = new Plate({ left, top: high, w: Math.max(...seats.map(({ x1 }) => x1)) - left, h: Math.max(...rows.map(([, y1]) => y1)) - high })
  for (const one of things) {
    if (one.z > main.z + DEPTH.skin && touches(p, one.x0, one.y0, one.x1, one.y1, REACH)) {
      one.lay(p, done)
    }
  }
  return seats.map(({ x0, x1, top, foot }, k) => {
    let [all, hidden] = [0, 0]
    for (let x = x0; x < x1; x++) {
      for (let y = Math.ceil(top(x)); y < Math.min(rows[k][1], foot(x)); y++) {
        all++
        hidden += y < main.footAt(x) ? p.there[(y - high) * p.box.w + x - left] : 1
      }
    }
    return hidden > all * COVERED
  })
}

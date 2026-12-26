import { M } from '../../../render/closer/mats.constants'
import { hash, TAU } from '../../base/math'
import type { Blow } from '../../force/force'
import { FORE } from '../../land/ground/ground.constants'
import type { Cell, Here } from '../../land/here'
import type { Brush } from '../run/brush'
import type { Steam } from './steam'
import { EARTHS, FURROW, SANDS, STEAMS } from '../river.constants'

/* Bare earth, and its answer to strong heat: it is scored by a furrow, and water likes to run in one. */
export class Earth {
  readonly track: Cell[] = []
  private n = 0

  constructor(private readonly here: Here, private readonly steam: Steam) {}

  heat({ at, strength }: Blow, brush: Brush): void {
    if (strength < FURROW.from) {
      return
    }
    for (let q = 0; q < FURROW.strikes; q++) {
      const k = this.n++
      const a = hash(k, 87) * TAU
      const r = Math.sqrt(hash(k, 88)) * FURROW.r
      const o = this.here.at(at.col + Math.cos(a) * r, at.row + Math.sin(a) * r * FORE)
      const m = o < 0 ? -1 : brush.matAt(o)
      if (EARTHS.has(m) || SANDS.has(m)) {
        brush.put(o, SANDS.has(m) ? M.sandDark : M.mud)
      }
    }
    const last = this.track.at(-1)
    if (last === undefined || Math.hypot(last.col - at.col, (last.row - at.row) / FORE) > FURROW.every) {
      this.track.push({ col: at.col, row: at.row })
      this.steam.heat(at, FURROW.r, STEAMS.each)
    }
  }
}

import { M } from '../../../render/closer/mats.constants'
import { hash, TAU } from '../../base/math'
import type { Blow } from '../../force/force'
import { FORE } from '../../land/ground/ground.constants'
import type { Cell, Here } from '../../land/here'
import { ICE, SNOWS, STEAMS } from '../river.constants'
import { bareOf, raggedAt } from '../run/bank'
import type { Brush } from '../run/brush'
import type { Steam } from './steam'

/* Snow and ice, and their answer to heat: they grow grey, then they are water, and steam goes up. */
export class Ice {
  /* Water that was made and has not run yet, and where it stands. */
  made = 0
  pool: Cell | null = null
  /* How far the water stands about it. */
  core: number = ICE.core
  private n = 0
  private due = 0

  constructor(private readonly here: Here, private readonly steam: Steam) {}

  clear(): void {
    this.made = 0
    this.pool = null
  }

  heat({ at, reach, strength }: Blow, dt: number, brush: Brush): void {
    if (this.off(at) > ICE.off) {
      this.core = ICE.core
    }
    this.core = Math.min(reach * ICE.whole, this.core + strength * dt * ICE.grows)
    this.due += dt * ICE.strikes * strength
    let hit = 0
    for (; this.due >= 1; this.due--) {
      const k = this.n++
      const a = hash(k, 81) * TAU
      const r = hash(k, 82) ** 0.7 * reach
      hit += this.melt(this.here.at(at.col + Math.cos(a) * r, at.row + Math.sin(a) * r * FORE), r, reach, brush) ? 1 : 0
    }
    this.made += hit * ICE.gives
    if (hit > 0 && this.pool === null) {
      this.pool = { col: Math.round(at.col), row: Math.round(at.row) }
    }
    if (this.pool !== null && this.off(at) < ICE.off && strength > 0) {
      this.steam.heat(this.pool, this.core + STEAMS.wide, STEAMS.pool)
    }
  }

  /* How far a place is from the water that stands. */
  off(at: Cell): number {
    return this.pool === null ? Infinity : Math.hypot(at.col - this.pool.col, (at.row - this.pool.row) / FORE)
  }

  /* All that was made is a stream's now. */
  take(): number {
    const { made } = this
    this.clear()
    return made
  }

  /* Whether there is any within `reach` of a place, for heat to work on. */
  lies(at: Cell, reach: number, brush: Brush): boolean {
    let n = 0
    for (let k = 0; k < 12; k++) {
      const a = k * 2.4
      const r = (k / 12) * reach
      const o = this.here.at(at.col + Math.cos(a) * r, at.row + Math.sin(a) * r * FORE)
      n += o >= 0 && SNOWS.has(brush.matAt(o)) ? 1 : 0
    }
    return n > 7
  }

  private melt(o: number, r: number, reach: number, brush: Brush): boolean {
    const m = o < 0 ? -1 : brush.matAt(o)
    const snow = SNOWS.has(m)
    if (r < this.core && (snow || (m === M.mud && this.pool !== null))) {
      brush.water(o, 0.8 + (this.core - r) * 0.3)
    } else if (snow) {
      const { w } = brush.g
      const bare = m === M.snowDark && r < reach * (ICE.bares + raggedAt(o, w) * ICE.frays)
      brush.put(o, bare ? bareOf(o, w, 0) : M.snowDark)
    }
    return snow
  }
}

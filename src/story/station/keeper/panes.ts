import { smooth } from '../../base/math'
import type { Home } from './homes.constants'
import { PASSES } from './keeper.constants'

/* Where its light is seen from outside: in which porthole, how far across it, 0 to 1, and how bright. */
export interface Seen { x: number; y: number; r: number; across: number; a: number }

/* Its pale light goes from porthole to porthole, stops in the one by his ship, and goes out. */
export class Panes {
  /* The light of its house is back. */
  warm = false
  private t: number = -PASSES.first
  private over = false
  private readonly held: Seen = { x: 0, y: 0, r: 0, across: 0, a: 0 }

  constructor(private readonly panes: Home['panes']) {}

  private get lastFrom(): number {
    return (this.panes.length - 1) * (PASSES.in + PASSES.between)
  }

  /* `out`: he has stepped out of her. Then it ends what it began, and does not begin again. */
  step(dt: number, out: boolean): void {
    const ends = this.lastFrom + PASSES.last + PASSES.out
    const was = this.t
    this.t += dt
    if (out && (was < 0 || was >= ends)) {
      this.over = true
    }
    if (!out && this.over) {
      this.over = false
      this.t = -PASSES.first
    }
    if (this.t > ends + PASSES.gone) {
      this.t = -PASSES.first
    }
  }

  get now(): Seen | null {
    const { t, panes, lastFrom, held } = this
    if (this.over || t < 0) {
      return null
    }
    const each = PASSES.in + PASSES.between
    const k = Math.min(panes.length - 1, Math.floor(t / each))
    const last = k === panes.length - 1
    const s = t - (last ? lastFrom : k * each)
    const lasts = last ? PASSES.last : PASSES.in
    const a = smooth(0, 0.5, s) * (1 - (last ? smooth(lasts, lasts + PASSES.out, s) : smooth(lasts - 0.5, lasts, s)))
    if (a <= 0) {
      return null
    }
    return Object.assign(held, panes[k], { a, across: last ? 0.5 * smooth(0, 1.4, s) : s / lasts })
  }
}

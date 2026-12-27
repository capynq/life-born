import { clamp, mix, smooth, type RGB } from '../base/math'
import type { Cell, Here } from '../land/here'
import type { Near } from '../land/near/near'
import { apart } from '../village/lay/lie'
import { EdgeMark } from '../village/edgeMark'
import { rowsOf } from './emblem'
import { EDGE, SMALL } from './wish.constants'
import type { WishId } from './wishes'

/* What he wishes for lies out of the picture he walks in: a small mark at its very edge on that side, larger the nearer it is. */
export class Edge extends EdgeMark {
  private at: Cell | null = null
  private id: WishId = 'mend'
  private size = 1
  /* It is she whom he has to go to. */
  private hers = false

  constructor(here: Here) {
    super(here, 'ship')
  }

  protected override get look(): { rows: readonly string[]; c: RGB; size: number } {
    return { ...(this.hers ? rowsOf({ sign: 'ship' }) : rowsOf(SMALL[this.id])), size: this.size }
  }

  /* `at`: where it is, null for none; `from`: where he stands. */
  step(dt: number, id: WishId, at: Cell | null, hers: boolean, from: Cell, near: Near, sill: number): void {
    const { here } = this
    const same = at !== null && id === this.id && hers === this.hers
    if (same || this.share === 0) {
      this.at = at
      this.id = id
      this.hers = hers
    }
    if (this.at !== null) {
      this.place(this.at, near, sill)
      this.size = mix(EDGE.most, EDGE.least, smooth(EDGE.near, EDGE.far, apart(this.at, from)))
    }
    const { picture: { w, h } } = near
    const [x, y] = at === null ? [0, 0] : [near.across(here.x(at.col)), near.down(here.y(at.row, at.col))]
    const out = at !== null && (x < -EDGE.in || y < -EDGE.in || x > w + EDGE.in || y > h + EDGE.in)
    this.share = clamp(this.share + (same && out ? dt : -dt) / EDGE.comes)
  }

  /* He is not on foot. */
  leave(): void {
    this.at = null
    this.share = 0
  }
}

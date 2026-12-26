import { clamp } from '../../base/math'
import type { Screen } from '../../base/screen'
import { Soft } from '../../base/soft'
import { Still } from '../../base/still'
import type { Needs, Part } from '../../flight/needs'
import { paintBack } from '../../hints/paintHints'
import type { Lore } from '../../lore/lore'
import { PLACES, SILL } from '../dash.constants'
import { ANSWER } from './answer.constants'
import { answerOf, type Asked } from './answers'
import type { Guide } from './guide'
import { nameOf, paintRow, rowOf, wideOf, type Small } from './row'
import { wantOf } from './want'

/* The lowest of her needs and what helps it, in small pictures: over its gauge where her sill is up, else at the foot of the picture. It stands there quietly for as long as something is low. */
export class Wanted {
  private now: Asked | null = null
  private row: readonly Small[] = []
  private readonly share = new Soft(0, ANSWER.eager)
  private readonly quiet = new Still()

  /* `set`: the parts a plate lies on, not welded yet. */
  constructor(private readonly needs: Needs, private readonly lore: Lore, private readonly set: () => readonly Part[], private readonly guide: Guide) {}

  /* `quiet`: something else speaks now. */
  step(dt: number, quiet: boolean): void {
    const { needs, lore } = this
    const want = wantOf(needs, this.set())
    const same = want?.of === this.now?.of && want?.part === this.now?.part && want?.weld === this.now?.weld
    this.share.step(want !== null && same && !quiet ? 1 : 0, dt)
    if (!same && this.share.x < 0.05) {
      this.now = want
    }
    if (this.now !== null && same) {
      this.row = rowOf(answerOf(needs, lore, this.now.of, this.now.part, this.now.weld).pictures, this.guide)
    }
  }

  /* `sill`: how far her gauges have come up. */
  paint(s: Screen, sill: number): void {
    const a = Math.round(clamp(this.share.x) * 100) / 100
    if (this.now === null || a < 0.03) {
      return
    }
    const { row } = this
    const wide = wideOf(row)
    const x = Math.round(s.w / 2) + PLACES[this.now.of] * clamp(sill)
    const y = Math.round(s.h - ANSWER.foot - (SILL.high + 2) * clamp(sill))
    this.quiet.paint(s, `${x}|${y}|${a}|${row.map(nameOf).join()}`, [Math.floor(y) - 12, Math.ceil(y) + 13], (p) => {
      paintBack(p, x, y, wide / 2 + 9, 11, a)
      paintRow(p, row, Math.round(x - wide / 2), y, a * ANSWER.mark)
    })
  }
}

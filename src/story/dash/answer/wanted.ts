import { clamp } from '../../base/math'
import type { Screen } from '../../base/screen'
import { Soft } from '../../base/soft'
import { Still } from '../../base/still'
import type { Need, Needs } from '../../flight/needs'
import { paintBack } from '../../hints/paintHints'
import type { Lore } from '../../lore/lore'
import { PLACES, SILL } from '../dash.constants'
import { ANSWER } from './answer.constants'
import { answerOf, type Asked } from './answers'
import type { Guide } from './guide'
import { nameOf, paintRow, rowOf, wideOf, type Small } from './row'
import { lineOf, urgesOf } from './urge'
import { wantOf, type Hands } from './want'

const TANKS = ['air', 'fuel'] as const

/* The lowest of her needs and what helps it, in small pictures: over its gauge where her sill is up, else at the foot of the picture. It comes for a while, and again later for as long as something is low. Until she first stood on a ground only a tank that is all but empty speaks. */
export class Wanted {
  private now: Asked | null = null
  private row: readonly Small[] = []
  /* Seconds it still stands, or stays away. */
  private left: number = ANSWER.first
  private on = false
  /* What ran low and was told of, until there is enough of it again. */
  private readonly low = new Set<'air' | 'fuel'>()
  /* The line below which a tank speaks, as it was. */
  private line: number | null = null
  private readonly share = new Soft(0, ANSWER.eager)
  private readonly quiet = new Still()

  constructor(private readonly needs: Needs, private readonly lore: Lore, private readonly hands: () => Hands, private readonly guide: Guide) {}

  /* It stands before him. */
  get stands(): boolean {
    return this.on && this.share.x > 0.05
  }

  /* Air or fuel that runs low does not wait for its turn; what was low before the first ground does. */
  private alarm(): void {
    const line = lineOf(this.lore)
    if (this.line !== null && line !== this.line) {
      TANKS.filter((k) => this.needs[k] < line).forEach((k) => this.low.add(k))
    }
    this.line = line
    for (const of of TANKS) {
      const left = this.needs[of]
      if (left < line && !this.low.has(of)) {
        this.low.add(of)
        this.on = false
        this.left = 0
      } else if (left >= ANSWER.well) {
        this.low.delete(of)
      }
    }
  }

  /* `quiet`: something else speaks now. */
  step(dt: number, quiet: boolean): void {
    const { needs, lore } = this
    this.alarm()
    const most = wantOf(needs, this.hands())
    const want = most !== null && urgesOf(needs, lore, most.of as Need) ? most : null
    const same = want?.of === this.now?.of && want?.part === this.now?.part && want?.weld === this.now?.weld
    /* Its time runs only while nothing else speaks: what it broke off it says again. */
    this.left -= want === null || (this.on && quiet) ? 0 : dt
    if (this.left <= 0 && !quiet) {
      this.on = !this.on
      this.left = this.on ? ANSWER.shows : ANSWER.away
    }
    this.share.step(want !== null && same && !quiet && this.on ? 1 : 0, dt)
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

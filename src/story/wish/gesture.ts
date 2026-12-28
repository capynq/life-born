import { smooth } from '../base/math'
import { FORE } from '../land/ground/ground.constants'
import type { Cell } from '../land/here'
import type { LandScene } from '../land/landScene'
import type { Tells } from '../land/pilot/pilot'
import { pullOf } from '../leap/gravity'
import { GESTURE } from './wish.constants'
import type { WishId } from './wishes'

/* What his body says as a thought comes: a hand at his throat for air, a pat on her side where she is hurt and he is by her, a hand over his eyes toward what he sees; and a small jump when it came true. */
export class Gesture {
  /* What he thought of, until he stands and can say it. */
  private due: { id: WishId; cell: Cell | null; for: number } | null = null
  private tells: Tells | null = null
  private since = Infinity
  private speed = 0
  private pull = 0
  private hop = 0

  constructor(private readonly land: LandScene) {}

  /* He stands with his hands free. */
  private get free(): boolean {
    const { phase, afoot: { pilot }, works: { hands } } = this.land
    return phase === 'foot' && pilot.gait === 0 && pilot.climb === 0 && !pilot.sits && !pilot.arms && !pilot.spent && pilot.down === 0 && pilot.goal === null && !hands.busy
  }

  /* A thought has just come; `cell`: where the thing is. */
  thinks(id: WishId, cell: Cell | null): void {
    this.due = { id, cell, for: GESTURE.waits }
  }

  private begins(id: WishId, cell: Cell | null): void {
    const { afoot: { pilot }, ship } = this.land
    const by = Math.hypot(pilot.col - ship.col, (pilot.row - ship.row) / FORE) < GESTURE.by
    const pats = id === 'mend' && by
    const to = pats ? ship : cell
    this.tells = id === 'air' ? 'throat' : pats ? 'pat' : to === null ? null : 'sight'
    this.since = 0
    if (this.tells !== null && this.tells !== 'throat' && to !== null) {
      pilot.face = 'side'
      pilot.left = to.col < pilot.col
      pilot.look = Math.atan2((to.row - pilot.row) / FORE, to.col - pilot.col)
    }
  }

  /* It came true: a little one, higher where the ground pulls less. */
  glad(): void {
    const { fall } = this.land
    if (this.free && fall !== null && this.hop === 0) {
      this.pull = pullOf(fall.prep)
      this.speed = GESTURE.leaps
      this.hop = 0.01
    }
  }

  step(dt: number): void {
    const { pilot } = this.land.afoot
    const { due } = this
    this.since += dt
    if (due !== null) {
      due.for -= dt
      if (this.free) {
        this.begins(due.id, due.cell)
      }
      this.due = this.free || due.for < 0 ? null : due
    }
    if (!this.free || this.since > GESTURE.s) {
      this.tells = null
    }
    const { suit } = this.land.works.hands.gear
    pilot.tells = this.tells ?? suit.tells
    pilot.telling = this.tells === null ? (suit.tells === null ? 0 : suit.telling) : smooth(0, GESTURE.eases, this.since) * smooth(GESTURE.s, GESTURE.s - GESTURE.eases, this.since)
    if (this.hop > 0) {
      this.hop = Math.max(0, this.hop + this.speed * dt)
      this.speed -= this.pull * dt
    }
    pilot.hop = this.hop
  }
}

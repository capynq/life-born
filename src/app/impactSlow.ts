import { IMPACT_WATCH_YEARS_PER_SECOND } from './impact.constants'
import { snapToRung } from '../speedLadder'
import { YEARS_PER_GAME_SECOND } from '../systems/star'
import type { SpeedControl } from '../ui/speed'

export interface ImpactSlowDeps {
  speed: Pick<SpeedControl, 'effective' | 'setRate'>
  /* Sends the pick to the worker at once (PaceControl.sync), so the clock does not run a tick at the old pick. */
  sync(): void
  watching(): boolean
  busy(): boolean
}

const WATCH_RATE = snapToRung(IMPACT_WATCH_YEARS_PER_SECOND / YEARS_PER_GAME_SECOND)

/* The one automatic slow-down before a watched fall (LB-129 S3, page half). The worker holds the world clock the lead before the hit of the armed slot and caps it at the watch rate; this lowers the player's pick to that stop once, only if it is above it, and lets the worker go. It never restores the pick, and a pick the player makes after is theirs. `armed` is true while a planet (or its moon, or a comet aimed at it) is selected, nothing has slowed the clock since the selection last changed, and watch mode, the opening, the tour and a finale are not running. A hold seen while armed always disarms until the selection changes, even when the pick was already low or the speed control is locked. The civilisation hold (CivHold) never goes below 10 yr/s, so a pick at the watch rate leaves it nothing to do; the pickCount it sees only ends a hold already in force. */
export class ImpactSlow {
  private key: string | null = null
  private done = false
  private cutPending = false

  constructor(private readonly d: ImpactSlowDeps) {}

  get armed(): boolean {
    return this.key !== null && !this.done && !this.d.watching() && !this.d.busy()
  }

  /* True once after this lowered the pick: the visual clock should cut to the held world clock instead of carrying its lag of about one game-s over the rung change (VisualClock.cut), which would play most of the ten held years in a second or two. */
  takeCut(): boolean {
    const cut = this.cutPending
    this.cutPending = false
    return cut
  }

  /* Each tick: the selection (null for none; a comet counts as its target's key) and the key of the row the worker holds the clock for (-1 for none). */
  step(selectionKey: string | null, holdKey: number): void {
    if (selectionKey !== this.key) {
      this.key = selectionKey
      this.done = false
    }
    if (!this.armed || holdKey < 0) {
      return
    }
    const { speed } = this.d
    if (speed.effective > WATCH_RATE * (1 + 1e-9)) {
      speed.setRate(WATCH_RATE)
      this.d.sync()
      this.cutPending = true
    }
    this.done = true
  }
}

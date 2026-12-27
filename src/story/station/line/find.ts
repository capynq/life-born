import { hash } from '../../base/math'
import { LINE as PIECE, LINE_PLACE } from '../../line/line.constants'
import type { Habit } from '../../gear/habit'
import type { Place } from '../../gear/pieces.constants'
import type { Spot } from '../plans/plan'
import type { Solid } from '../walk/solid'
import { FIND } from './line.constants'

/* What he wears, as far as a station asks. */
export interface Worn {
  wears(piece: string): boolean
  wear(piece: string, place: Place): boolean
  readonly hung?: readonly string[]
  readonly habit?: Habit
}

/* Whoever was here before him left a line: its hook sits in the hull a few steps from where he comes out, and its reel floats at the other end. */
export class LineFind {
  /* Where the hook sits. */
  readonly bit: Spot
  t = 0

  constructor(on: Solid, private readonly gear: Worn | undefined) {
    const { dock } = on.plan
    const x = dock.out + FIND.off
    this.bit = { x, y: on.roofAt(x) }
  }

  get here(): boolean {
    return this.gear !== undefined && !this.gear.wears(PIECE) && this.gear.hung?.includes(PIECE) !== true
  }

  /* Where the reel hangs just now. */
  get reel(): Spot {
    const { bit, t } = this
    return { x: bit.x + FIND.reel.x + Math.sin(t * 0.7) * FIND.sways, y: bit.y + FIND.reel.y + Math.sin(t * 0.45 + 1) * FIND.sways }
  }

  near({ x, y }: Spot, r: number): boolean {
    const { reel } = this
    return this.here && Math.hypot(reel.x - x, reel.y - y) < r
  }

  /* A point of the slack rope, 0 at the hook and 1 at the reel. */
  at(f: number): Spot {
    const { bit, reel, t } = this
    const loose = Math.sin(f * Math.PI) * FIND.loose
    return {
      x: bit.x + (reel.x - bit.x) * f + Math.sin(f * 7 + t * 0.6 + hash(1, 3)) * loose,
      y: bit.y + (reel.y - bit.y) * f + Math.cos(f * 6 - t * 0.5) * loose * 0.4,
    }
  }

  /* He puts it on the moment he has it. */
  take(): void {
    this.gear?.wear(PIECE, LINE_PLACE)
  }
}

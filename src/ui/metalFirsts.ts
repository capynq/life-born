import { Kind } from '../sim/bodies'
import { METAL_RICH_Z } from '../systems/metallicity'
import { starSubject } from './feedText'
import type { FeedDraft, FeedWorld, PinKey } from './feedTypes'
import { say } from './messages'

export const METAL_FIRST_CHECK_MS = 1000

export interface MetalFirstLog {
  hasPinned(pin: PinKey): boolean
  push(draft: FeedDraft): unknown
}

export interface MetalFrame {
  time: number
  count: number
  id: ArrayLike<number>
  kind: ArrayLike<number>
  x: ArrayLike<number>
  y: ArrayLike<number>
  z: ArrayLike<number>
}

/* Story firsts that come from the metals tracer: the first star born metal-rich. They go to the Story and the calendar only, never to a toast, and a first already in a resumed log is not told again. */
export class MetalFirsts {
  private nextAt = Number.NEGATIVE_INFINITY

  constructor(private readonly log: MetalFirstLog) {}

  observe(frame: MetalFrame, at: number, world: Pick<FeedWorld, 'designation'>): boolean {
    if (at < this.nextAt || this.log.hasPinned('metalRich')) {
      return false
    }
    this.nextAt = at + METAL_FIRST_CHECK_MS
    for (let i = 0; i < frame.count; i++) {
      if (frame.kind[i] === Kind.Star && frame.z[i] >= METAL_RICH_Z) {
        const id = frame.id[i]
        this.log.push({ tier: 'notable', text: say('firstMetalRich', world.designation(id)).text, time: frame.time, subject: starSubject(id), x: frame.x[i], y: frame.y[i], pin: 'metalRich', source: 'world' })
        return true
      }
    }
    return false
  }
}

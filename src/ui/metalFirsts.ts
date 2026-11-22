import { Kind } from '../sim/bodies'
import { firstRockyWorld, type StarSource } from '../systems/host'
import { METAL_RICH_Z } from '../systems/metallicity'
import { starSubject } from './feedText'
import type { FeedDraft, FeedWorld, PinKey } from './feedTypes'
import { say } from './messages'

export const METAL_FIRST_CHECK_MS = 1000

export interface MetalFirstLog {
  hasPinned(pin: PinKey): boolean
  push(draft: FeedDraft): unknown
}

export interface MetalFrame extends StarSource {
  time: number
  id: ArrayLike<number>
  x: ArrayLike<number>
  y: ArrayLike<number>
  z: ArrayLike<number>
}

/* Story firsts that come from the metals tracer: the first star born metal-rich and, under ?metals=planets only, the first rocky world. They go to the Story and the calendar only, never to a toast, and a first already in a resumed log is not told again. */
export class MetalFirsts {
  private nextAt = Number.NEGATIVE_INFINITY

  constructor(private readonly log: MetalFirstLog) {}

  observe(frame: MetalFrame, at: number, world: Pick<FeedWorld, 'designation' | 'planetName'>, rockySeed: number | null = null): boolean {
    const metalDone = this.log.hasPinned('metalRich')
    const rockyDone = rockySeed === null || this.log.hasPinned('rockyWorld')
    if (at < this.nextAt || (metalDone && rockyDone)) {
      return false
    }
    this.nextAt = at + METAL_FIRST_CHECK_MS
    return (!metalDone && this.metalRich(frame, world)) || (!rockyDone && rockySeed !== null && this.rockyWorld(frame, world, rockySeed))
  }

  private metalRich(frame: MetalFrame, world: Pick<FeedWorld, 'designation'>): boolean {
    for (let i = 0; i < frame.count; i++) {
      if (frame.kind[i] === Kind.Star && frame.z[i] >= METAL_RICH_Z) {
        const id = frame.id[i]
        this.log.push({ tier: 'notable', text: say('firstMetalRich', world.designation(id)).text, time: frame.time, subject: starSubject(id), x: frame.x[i], y: frame.y[i], pin: 'metalRich', source: 'world' })
        return true
      }
    }
    return false
  }

  private rockyWorld(frame: MetalFrame, world: Pick<FeedWorld, 'planetName'>, seed: number): boolean {
    const found = firstRockyWorld(frame, seed)
    if (found === null) {
      return false
    }
    const starId = frame.id[found.index]
    const sysId = frame.sysId !== undefined && frame.sysId[found.index] >= 0 ? frame.sysId[found.index] : starId
    this.log.push({
      tier: 'notable',
      text: say('firstRockyWorld', world.planetName(starId, found.planetIndex)).text,
      time: frame.time,
      subject: { kind: 'planet', id: sysId, sysId, planetIndex: found.planetIndex },
      x: frame.x[found.index],
      y: frame.y[found.index],
      pin: 'rockyWorld',
      source: 'world',
    })
    return true
  }
}

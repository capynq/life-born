import { firstRockyWorld, type StarSource } from '../systems/host'
import { METAL_RICH_Z } from '../systems/metallicity'
import { starSubject } from './feedText'
import type { FeedDraft, FeedWorld, PinKey } from './feedTypes'
import { say } from './messages'
import type { FeedRecord } from '../worker/feed'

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

/* Story firsts that come from the metals tracer: the first star born metal-rich, read from the birth records in the order the sim emitted them with the birth time, and the first rocky world, read from the frame. They go to the Story and the calendar only, never to a toast, and a first already in a resumed log is not told again. */
export class MetalFirsts {
  private nextAt = Number.NEGATIVE_INFINITY

  constructor(private readonly log: MetalFirstLog) {}

  observe(frame: MetalFrame, at: number, world: Pick<FeedWorld, 'designation' | 'planetName'>, rockySeed: number): boolean {
    const rockyDone = this.log.hasPinned('rockyWorld')
    if (at < this.nextAt || rockyDone) {
      return false
    }
    this.nextAt = at + METAL_FIRST_CHECK_MS
    return this.rockyWorld(frame, world, rockySeed)
  }

  noteBirths(records: readonly FeedRecord[], world: Pick<FeedWorld, 'designation'>): boolean {
    if (this.log.hasPinned('metalRich')) {
      return false
    }
    for (const r of records) {
      const z = r.extra?.z
      if (r.type === 'starBorn' && typeof z === 'number' && z >= METAL_RICH_Z) {
        this.log.push({ tier: 'notable', text: say('firstMetalRich', world.designation(r.subjectId)).text, time: r.time, subject: starSubject(r.subjectId), x: r.x, y: r.y, pin: 'metalRich', source: 'world' })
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

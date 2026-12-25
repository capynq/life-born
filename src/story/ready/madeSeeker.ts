import type { FrameData } from '../../worker/protocol'
import { CradleSeeker, type Ask, type Found, type Seeker } from '../start/cradle'
import { starFactsAt } from '../system/starFacts'
import type { Made } from './pack'
import { MADE_AT_S } from './ready.constants'

/* Her star in a universe made already: it is there once the burst has shown, and nothing is run for it. A star that is gone after all is looked for as ever. */
export class MadeSeeker implements Seeker {
  private lost: CradleSeeker | null = null

  constructor(private readonly made: Pick<Made, 'seed' | 'cradle'>, private readonly ask: Ask) {}

  get stop(): number {
    return this.lost?.stop ?? -1
  }

  look(frame: FrameData, since: number): Found | null {
    if (this.lost !== null) {
      return this.lost.look(frame)
    }
    if (since < MADE_AT_S) {
      return null
    }
    const { seed, cradle } = this.made
    const index = frame.id.subarray(0, frame.count).indexOf(cradle.hostId)
    if (index < 0) {
      this.lost = new CradleSeeker(seed, this.ask)
      return null
    }
    return { cradle, facts: starFactsAt(frame, seed, index), since: frame.time }
  }
}

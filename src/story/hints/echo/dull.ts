import { toolDeed } from '../../hands/press/tool'
import { NAY } from '../../land/pilot/pilot.constants'
import type { LandScene } from '../../land/landScene'
import type { Key } from '../hints.constants'

/* He began to shake his head this moment. */
const now = (left: number): boolean => left > NAY.s - 0.1

/* Out there: who walks there. */
export interface Walks {
  readonly walker: { readonly nay: number }
}

/* Whether a key that has its use where he is did nothing at all just now, as his hands have it. */
export class Dull {
  /* There was nothing for his hands, and there is nothing now: whatever E does shows on one side or the other, or on himself, if it made him well. */
  private was = false
  private bare = false

  constructor(private readonly land: Pick<LandScene, 'phase' | 'works' | 'afoot'>) {}

  private get empty(): boolean {
    const { phase, afoot: { pilot }, works: { hands } } = this.land
    return phase === 'foot' && pilot.climb === 0 && !pilot.sits && hands.ringed === null && !hands.busy && hands.errand === null && !hands.homeward && hands.held.item === null && hands.bench.needs.hurts.well === 0
  }

  step(): void {
    this.was = this.bare
    this.bare = this.empty
  }

  on(key: Key): boolean {
    const { phase, afoot: { pilot }, works: { hands } } = this.land
    if (phase !== 'foot') {
      return false
    }
    if (key === 'e') {
      /* With the mask on, E held takes it off. */
      return this.was && this.bare && !hands.gear.suit.wears('mask')
    }
    return key === 'f' && (now(pilot.nay) || (hands.held.item !== null && toolDeed(hands).does === 'nothing'))
  }

  static out({ walker }: Walks, key: Key): boolean {
    return (key === 'e' || key === 'f') && now(walker.nay)
  }
}

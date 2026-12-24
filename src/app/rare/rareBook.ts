import type { Galaxy } from '../../galaxies/trackerTypes'
import { starMarks } from '../../render/rare/markBook'
import type { RareKind } from '../../ui/rareKinds.constants'
import type { FrameData } from '../../worker/protocol'
import { LIST_EVERY_S, LIST_SLICE_MS } from './rare.constants'
import { RareCensus, type RareLists } from './rareCensus'
import type { RareBody } from './rareKinds'

/* The rare things there are now (LB-144): read anew every other second, a slice a frame, and shown as the last whole look found them. */
export class RareBook {
  private lists: RareLists = new Map()
  private census: RareCensus | null = null
  private begunAt = Number.NEGATIVE_INFINITY
  private lastTime = Number.NEGATIVE_INFINITY
  private whole = 0

  constructor(private readonly seed: number, private readonly galaxies: () => readonly Pick<Galaxy, 'members'>[], private readonly now: () => number = () => performance.now()) {}

  /* How many whole looks it has taken. */
  get looks(): number {
    return this.whole
  }

  of(kind: RareKind): readonly RareBody[] {
    return this.lists.get(kind) ?? []
  }

  /* Not before what the stars wear was read. */
  step(frame: FrameData, realTime: number): void {
    if (frame.time < this.lastTime) {
      this.lists = new Map()
      this.census = null
      this.begunAt = Number.NEGATIVE_INFINITY
    }
    this.lastTime = frame.time
    if (this.census === null && starMarks.aims > 0 && realTime - this.begunAt >= LIST_EVERY_S) {
      this.begunAt = realTime
      this.census = new RareCensus(this.seed, this.galaxies)
    }
    if (this.census?.step(frame, LIST_SLICE_MS, this.now) === true) {
      this.lists = this.census.lists
      this.census = null
      this.whole++
    }
  }
}

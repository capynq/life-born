import type { FocusTarget } from '../../ui/feedTypes'
import type { FrameData } from '../../worker/protocol'
import type { CivBook } from '../civBook'

/* The links a light's row lists. */
const LINKS = 4

const pairOf = (a: number, b: number): string => `${Math.min(a, b)}:${Math.max(a, b)}`

/* The places a key of the people's card flies to: the star they lost last, the one that changed hands last in a war, their busiest trade lane, and any system of theirs by its id. */
export class PeopleSights {
  private readonly held = new Map<number, Set<number>>()
  private readonly lost = new Map<number, number>()
  /* By the two peoples: the star one of them took from the other last. */
  private readonly fronts = new Map<string, number>()
  private rev = -1
  private readonly lanes = { rev: -1, of: new Map<number, number>() }

  constructor(private readonly book: CivBook) {}

  /* Each new frame: which stars left each people since the last one. */
  observe(): void {
    const { book } = this
    if (book.rev === this.rev) {
      return
    }
    this.rev = book.rev
    const now = new Map<number, Set<number>>()
    const owner = new Map<number, number>()
    for (let r = 0; r < book.count; r++) {
      if (book.isMark(r)) {
        continue
      }
      owner.set(book.sys[r], book.civ[r])
      const set = now.get(book.civ[r])
      if (set === undefined) {
        now.set(book.civ[r], new Set([book.sys[r]]))
      } else {
        set.add(book.sys[r])
      }
    }
    for (const [civ, was] of this.held) {
      const is = now.get(civ)
      for (const sys of was) {
        if (is?.has(sys) !== true && book.indexOfSys.has(sys)) {
          this.lost.set(civ, sys)
          const to = owner.get(sys)
          if (to !== undefined) {
            this.fronts.set(pairOf(civ, to), sys)
          }
        }
      }
    }
    this.held.clear()
    for (const [civ, set] of now) {
      this.held.set(civ, set)
    }
    for (const civ of this.lost.keys()) {
      if (!book.civs.has(civ) && !book.epitaphs.has(civ)) {
        this.lost.delete(civ)
      }
    }
    for (const [pair, sys] of this.fronts) {
      if (!book.indexOfSys.has(sys)) {
        this.fronts.delete(pair)
      }
    }
  }

  /* The star that changed hands last between two peoples, or -1. */
  frontOf(civ: number, foe: number): number {
    return this.fronts.get(pairOf(civ, foe)) ?? -1
  }

  /* The last star they lost that still shines, or -1. */
  lastLost(civ: number): number {
    const sys = this.lost.get(civ)
    return sys !== undefined && this.book.indexOfSys.has(sys) && this.held.get(civ)?.has(sys) !== true ? sys : -1
  }

  /* The star of theirs with the most trade to another people, or -1; looked for once a frame. */
  busiestLane(civ: number): number {
    const { book, lanes } = this
    if (lanes.rev !== book.rev) {
      lanes.rev = book.rev
      lanes.of.clear()
    }
    const lane = lanes.of.get(civ) ?? this.findLane(civ)
    lanes.of.set(civ, lane)
    return lane
  }

  private findLane(civ: number): number {
    const { book } = this
    const owner = new Map<number, number>()
    for (let r = 0; r < book.count; r++) {
      if (!book.isMark(r)) {
        owner.set(book.sys[r], book.civ[r])
      }
    }
    let best = -1
    let most = 0
    for (let r = 0; r < book.count; r++) {
      if (book.civ[r] !== civ || book.isMark(r) || !book.indexOfSys.has(book.sys[r])) {
        continue
      }
      for (let k = 0; k < LINKS; k++) {
        const sys = book.linkOf(r, k)
        const to = owner.get(sys)
        const flow = to === undefined ? 0 : Math.abs(book.flowToward(r, sys))
        if (to !== undefined && to !== civ && flow > most) {
          most = flow
          best = book.sys[r]
        }
      }
    }
    return best
  }

  targetOf(sys: number, frame: FrameData): FocusTarget | null {
    const i = this.book.indexOfSys.get(sys)
    return i === undefined || i >= frame.count ? null : { subject: { kind: 'system', id: sys, sysId: sys }, x: frame.x[i], y: frame.y[i], time: frame.time }
  }
}

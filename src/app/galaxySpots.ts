import type { GalaxyEvent, GalaxyTracker } from '../galaxies/tracker'

export const HOT_MS = 6000

export interface GalaxyPing {
  x: number
  y: number
  radius: number
}

export interface FirstGalaxy {
  uid: number
  at: number
}

/* Where the galaxy events happened: a ping at the spot, an edge marker that lights up, and the first established galaxy for the idle fly. */
export class GalaxySpots {
  private first: (FirstGalaxy & { fresh: boolean }) | null = null
  private readonly hot = new Map<number, number>()
  private pings: GalaxyPing[] = []
  private readonly known = new Set<number>()
  private group = 1
  private batch: { uid: number; count: number } | null = null

  constructor(private readonly tracker: Pick<GalaxyTracker, 'list' | 'born'>) {}

  settleRestored(): void {
    const uid = this.earliestEstablished()
    for (const established of this.establishedUids()) {
      this.known.add(established)
    }
    if (uid !== null && this.first === null) {
      this.first = { uid, at: 0, fresh: false }
    }
  }

  note(events: readonly GalaxyEvent[], at: number): void {
    for (const e of events) {
      if (e.type !== 'formed' && e.type !== 'merged') {
        continue
      }
      const galaxy = this.tracker.list.find((g) => g.name === (e.type === 'formed' ? e.name : e.into))
      if (galaxy !== undefined) {
        this.hot.set(galaxy.uid, at + HOT_MS)
        this.pings.push({ x: galaxy.cx, y: galaxy.cy, radius: galaxy.radius })
      }
    }
    const fresh = this.establishedUids().filter((uid) => !this.known.has(uid))
    for (const uid of fresh) {
      this.known.add(uid)
    }
    if (this.first === null && fresh.length > 0) {
      const uid = this.oldestOf(fresh)
      this.first = { uid, at, fresh: true }
      this.group = fresh.length
      this.batch = { uid, count: fresh.length }
    }
  }

  takeFirstBatch(): { uid: number; count: number } | null {
    const out = this.batch
    this.batch = null
    return out
  }

  firstGroup(): number {
    return this.group
  }

  takePings(): GalaxyPing[] {
    const out = this.pings
    this.pings = []
    return out
  }

  isHot(uid: number, at: number): boolean {
    const until = this.hot.get(uid)
    return until !== undefined && at < until
  }

  firstUid(): number | null {
    return this.first?.uid ?? null
  }

  firstFresh(): FirstGalaxy | null {
    return this.first !== null && this.first.fresh ? { uid: this.first.uid, at: this.first.at } : null
  }

  private establishedUids(): number[] {
    return this.tracker.list.filter((g) => g.established === true).map((g) => g.uid)
  }

  private oldestOf(uids: readonly number[]): number {
    let best = uids[0]
    for (const uid of uids) {
      if ((this.tracker.born.get(uid)?.time ?? Number.POSITIVE_INFINITY) < (this.tracker.born.get(best)?.time ?? Number.POSITIVE_INFINITY)) {
        best = uid
      }
    }
    return best
  }

  private earliestEstablished(): number | null {
    const uids = this.establishedUids()
    return uids.length === 0 ? null : this.oldestOf(uids)
  }
}

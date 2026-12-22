import { SWARM_COLUMNS } from '../features/civs/swarmFrame'
import { PLATED_FROM } from '../render/swarmSize.constants'
import { SWARM_HALF } from './civRung.constants'

/* One light's swarm as the page holds it (W5, the frame's civSwarms row): its system, host star body id, the share of its light captured now (0 to 1), the civ that holds the light or -1 for a derelict, and the year that holder took it (a derelict: the year it was left). */
export interface SwarmMark {
  sysId: number
  host: number
  swarm: number
  civ: number
  since: number
}

export interface SwarmRows {
  readonly rows: Float64Array
}

/* The page's index of the swarm table (SimClient.swarms), rebuilt only when the worker sent a new table: by host body id for the map and the card, and per civ the count of its lights at a half or more for the rung. */
export class SwarmIndex {
  readonly byHost = new Map<number, SwarmMark>()
  readonly halfOf = new Map<number, number>()
  /* The systems whose star's plates are enough to stand for it on the map. */
  readonly plated = new Set<number>()
  /* Bumps on every rebuild, for what memoises on it. */
  rev = 0
  private rows: Float64Array | null = null

  get size(): number {
    return this.byHost.size
  }

  /* True when the table changed and was read again. */
  sync(store: SwarmRows): boolean {
    if (store.rows === this.rows) {
      return false
    }
    this.rows = store.rows
    this.read(store.rows)
    return true
  }

  read(rows: Float64Array): void {
    this.byHost.clear()
    this.halfOf.clear()
    this.plated.clear()
    for (let o = 0; o + SWARM_COLUMNS <= rows.length; o += SWARM_COLUMNS) {
      const mark: SwarmMark = { sysId: rows[o], host: rows[o + 1], swarm: rows[o + 2], civ: rows[o + 3], since: rows[o + 4] }
      if (mark.host < 0 || !(mark.swarm > 0)) {
        continue
      }
      this.byHost.set(mark.host, mark)
      if (mark.swarm >= PLATED_FROM) {
        this.plated.add(mark.sysId)
      }
      if (mark.civ >= 0 && mark.swarm >= SWARM_HALF) {
        this.halfOf.set(mark.civ, (this.halfOf.get(mark.civ) ?? 0) + 1)
      }
    }
    this.rev++
  }

  of(host: number): SwarmMark | undefined {
    return this.byHost.get(host)
  }

  /* Whether any light holds a swarm at a half or more: a universe that already has its first megastructure. */
  anyHalf(): SwarmMark | null {
    let best: SwarmMark | null = null
    for (const mark of this.byHost.values()) {
      if (mark.swarm >= SWARM_HALF && (best === null || mark.since < best.since)) {
        best = mark
      }
    }
    return best
  }
}

import type { Snapshot } from '../systems/world/types'
import type { FrameData } from './protocol'

export interface WorldDetail {
  civ: number
  regions: Float64Array
  countries: Float64Array
  cities: Float64Array
  wars: Float64Array
  log: Float64Array
}

export interface WorldSnapshots {
  civ: number
  snaps: Snapshot[]
  /* The country table rows of the record (systems/world/looks.ts). */
  looks: number[][]
}

const EMPTY = new Float64Array(0)
/* How many look-back answers the page keeps, one per civ (LB-132 slice B: a world's earlier peoples each have a book). The oldest answer goes first. */
export const ANSWERS_KEPT = 12

/* The page's copy of the world tables (LB-124 W3): a frame carries a table only when it changed, so the last one taken is kept, copied out of the frame because the frame's buffers go back to the worker on recycle. Read every frame as it arrives, before any frame is skipped. A non-empty table is always new (the worker sends one only on a change), so a host that restarts its counters is still read. */
export class WorldTablesStore {
  rows: Float64Array = EMPTY
  rowsStamp = 0
  detail: WorldDetail | null = null
  detailStamp = 0
  snapshots: WorldSnapshots | null = null
  /* Every civ's last answer, and a counter that moves with each one (a waiting ask sees its answer arrive by it). */
  private readonly answers = new Map<number, { serial: number; answer: WorldSnapshots }>()
  serial = 0

  /* The last look-back answer for a civ's world record, or null before one came. */
  snapshotsOf(civ: number): WorldSnapshots | null {
    return this.answers.get(civ)?.answer ?? null
  }

  /* The serial of a civ's last answer (0 for none). */
  serialOf(civ: number): number {
    return this.answers.get(civ)?.serial ?? 0
  }

  take(frame: FrameData): void {
    if (frame.worldStamp !== this.rowsStamp || frame.worldRows.length > 0) {
      this.rowsStamp = frame.worldStamp
      this.rows = frame.worldRows.slice()
    }
    if (frame.worldDetailStamp !== this.detailStamp || frame.worldRegions.length > 0) {
      this.detailStamp = frame.worldDetailStamp
      this.detail =
        frame.worldDetailCiv < 0
          ? null
          : { civ: frame.worldDetailCiv, regions: frame.worldRegions.slice(), countries: frame.worldCountries.slice(), cities: frame.worldCities.slice(), wars: frame.worldWars.slice(), log: frame.worldLog.slice() }
    }
    if (frame.worldSnapCiv >= 0) {
      const answer = JSON.parse(new TextDecoder().decode(frame.worldSnapshots)) as WorldSnapshots
      this.snapshots = answer
      this.answers.delete(answer.civ)
      this.answers.set(answer.civ, { serial: ++this.serial, answer })
      if (this.answers.size > ANSWERS_KEPT) {
        this.answers.delete(this.answers.keys().next().value as number)
      }
    }
  }
}

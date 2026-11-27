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
}

const EMPTY = new Float64Array(0)

/* The page's copy of the world tables (LB-124 W3): a frame carries a table only when it changed, so the last one taken is kept, copied out of the frame because the frame's buffers go back to the worker on recycle. Read every frame as it arrives, before any frame is skipped. A non-empty table is always new (the worker sends one only on a change), so a host that restarts its counters is still read. */
export class WorldTablesStore {
  rows: Float64Array = EMPTY
  rowsStamp = 0
  detail: WorldDetail | null = null
  detailStamp = 0
  snapshots: WorldSnapshots | null = null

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
      this.snapshots = JSON.parse(new TextDecoder().decode(frame.worldSnapshots)) as WorldSnapshots
    }
  }
}

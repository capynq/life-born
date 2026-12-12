import { TRIP_COL, TRIP_COLUMNS, TRIP_ROW_CAP } from '../systems/civ/trips.constants'
import type { FrameData } from './protocol'

export { TRIP_CARGO, TRIP_COL, TRIP_COLUMNS, TRIP_KIND, TRIP_OUTCOME, TRIP_PLACE, TRIP_ROW_CAP, TRIP_ROW_NAMES } from '../systems/civ/trips.constants'

/* The watched system's trips (LB-133 sysTrips, worker/sysTrips.ts): the system the worker watches (-1 none), the stamp of its table, the row count when the table changed since the last frame (-1: keep the last) and the rows (TRIP_COLUMNS doubles each, valid up to tripCount). */
export interface SysTripTables {
  tripHost: number
  tripStamp: number
  tripCount: number
  tripRows: Float64Array
}

export function emptySysTripTables(): SysTripTables {
  return { tripHost: -1, tripStamp: 0, tripCount: -1, tripRows: new Float64Array(TRIP_ROW_CAP * TRIP_COLUMNS) }
}

export interface DecodedTrip {
  id: number
  civ: number
  kind: number
  fromSlot: number
  fromMoon: number
  toSlot: number
  toSub: number
  departYear: number
  arriveYear: number
  cargo: number
  outcome: number
  outcomeYear: number
}

/* The page's copy of the trip table: a frame carries the rows only when they changed (tripCount >= 0), so the last table is kept, copied out of the frame because its buffers go back to the worker on recycle. Read every frame as it arrives. `host` is the watched system id, -1 for none. */
export class SysTripsStore {
  host = -1
  stamp = 0
  count = 0
  rows: Float64Array = new Float64Array(TRIP_ROW_CAP * TRIP_COLUMNS)

  take(frame: FrameData): void {
    this.host = frame.tripHost
    if (frame.tripCount >= 0) {
      this.stamp = frame.tripStamp
      this.count = frame.tripCount
      this.rows.set(frame.tripRows.subarray(0, frame.tripCount * TRIP_COLUMNS))
    }
  }

  field(row: number, column: keyof typeof TRIP_COL): number {
    return this.rows[row * TRIP_COLUMNS + TRIP_COL[column]]
  }

  decode(): DecodedTrip[] {
    const out: DecodedTrip[] = []
    for (let k = 0; k < this.count; k++) {
      out.push({
        id: this.field(k, 'id'),
        civ: this.field(k, 'civ'),
        kind: this.field(k, 'kind'),
        fromSlot: this.field(k, 'fromSlot'),
        fromMoon: this.field(k, 'fromMoon'),
        toSlot: this.field(k, 'toSlot'),
        toSub: this.field(k, 'toSub'),
        departYear: this.field(k, 'departYear'),
        arriveYear: this.field(k, 'arriveYear'),
        cargo: this.field(k, 'cargo'),
        outcome: this.field(k, 'outcome'),
        outcomeYear: this.field(k, 'outcomeYear'),
      })
    }
    return out
  }
}

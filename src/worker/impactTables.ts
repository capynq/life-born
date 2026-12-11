import type { FrameData } from './protocol'

/* The watched host's coming hits (LB-129 S1), one row per hit the fold has not applied yet, in the open bin and the next one. Columns (doubles): key (the hit's hash, stable while the hit is upcoming), bin, slot (the planet index), tier (3 or 4), flags (IMPACT_FLAG), hitStep (the step count the fold leaves: the first frame with frame.steps >= hitStep shows the hit's effects), hitYear (the world year of that state), hitEpoch (its epoch time, the clock the planets' phase reads), approach (a unit for the path model), sizeKm, shape (a 32-bit nucleus seed). */
export const IMPACT_ROW_NAMES = ['key', 'bin', 'slot', 'tier', 'flags', 'hitStep', 'hitYear', 'hitEpoch', 'approach', 'sizeKm', 'shape'] as const
export const IMPACT_COLUMNS = IMPACT_ROW_NAMES.length
/* Three bins at most (one closed and not yet folded, the open one, the next), each at most BIN_CAP base and BIN_CAP shower hits. */
export const IMPACT_ROW_CAP = 24
export const IMPACT_FLAG = { shower: 1, shielded: 2 } as const
export const IMPACT_COL = { key: 0, bin: 1, slot: 2, tier: 3, flags: 4, hitStep: 5, hitYear: 6, hitEpoch: 7, approach: 8, sizeKm: 9, shape: 10 } as const

export interface ImpactTables {
  impactHost: number
  impactStamp: number
  impactCount: number
  impactRows: Float64Array
  impactHold: number
}

export function emptyImpactTables(): ImpactTables {
  return { impactHost: -1, impactStamp: 0, impactCount: -1, impactRows: new Float64Array(IMPACT_ROW_CAP * IMPACT_COLUMNS), impactHold: -1 }
}

/* The page's copy of the impact rows: a frame carries the rows only when they changed (impactCount >= 0), so the last table is kept, copied out of the frame because its buffers go back to the worker on recycle. Read every frame as it arrives. `hold` is the key of the row the worker holds the clock for, -1 for none. */
export class ImpactTablesStore {
  host = -1
  stamp = 0
  count = 0
  hold = -1
  rows: Float64Array = new Float64Array(IMPACT_ROW_CAP * IMPACT_COLUMNS)

  take(frame: FrameData): void {
    this.host = frame.impactHost
    this.hold = frame.impactHold
    if (frame.impactCount >= 0) {
      this.stamp = frame.impactStamp
      this.count = frame.impactCount
      this.rows.set(frame.impactRows.subarray(0, frame.impactCount * IMPACT_COLUMNS))
    }
  }

  /* The index of the row with this key, -1 when none. */
  indexOfKey(key: number): number {
    for (let k = 0; k < this.count; k++) {
      if (this.rows[k * IMPACT_COLUMNS + IMPACT_COL.key] === key) {
        return k
      }
    }
    return -1
  }

  field(row: number, column: keyof typeof IMPACT_COL): number {
    return this.rows[row * IMPACT_COLUMNS + IMPACT_COL[column]]
  }
}

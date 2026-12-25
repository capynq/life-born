import type { Region } from '../../engine/region'
import { Kind } from '../../sim/bodies'
import { ACTS_MAX, type ActRecord } from '../../systems/acts'
import { NO_ROGUE, recordOf, type SystemRecord } from '../planetSystems'
import { ACTS_ID, type ActsState } from './types'

export const actsOf = (region: Region): ActsState | undefined => region.featureState[ACTS_ID] as ActsState | undefined

export function keepAct(region: Region, act: Omit<ActRecord, 'seq'>): ActRecord {
  const state = region.state<ActsState>(ACTS_ID, () => ({ seq: 0, rows: [] }))
  state.seq += 1
  const kept = { seq: state.seq, ...act }
  state.rows.push(kept)
  if (state.rows.length > ACTS_MAX) {
    const refused = state.rows.findIndex((row) => !row.took)
    state.rows.splice(Math.max(0, refused), 1)
  }
  return kept
}

export interface SystemHost {
  index: number
  id: number
  record: SystemRecord
}

const holds = (region: Region, index: number, sysId: number): SystemHost | null => {
  const kind = region.bodies.kind[index]
  if (kind !== Kind.Star && kind !== Kind.WhiteDwarf) {
    return null
  }
  const id = region.bodies.id[index]
  const record = recordOf(region, id)
  return record === undefined || record.sysId !== sysId || record.rogueIdx !== NO_ROGUE ? null : { index, id, record }
}

/* The star or white dwarf that holds a system now; `was` is tried first. */
export function hostOfSys(region: Region, sysId: number, was = -1): SystemHost | null {
  const at = was < 0 ? -1 : region.bodies.indexOf(was)
  let found = at < 0 ? null : holds(region, at, sysId)
  for (let i = 0; found === null && i < region.bodies.count; i++) {
    found = holds(region, i, sysId)
  }
  return found
}

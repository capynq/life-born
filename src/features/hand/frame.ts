import type { Region } from '../../engine/region'
import { SYSTEM_COMPONENT, type SystemRecord } from '../planetSystems/types'
import { HAND_ID, type HandState } from './types'

/* `frame.hand` (powers design 4): a header of four numbers, the sparks spent and the last answer (seq, 1 applied or 0 missed, reason), then HAND_ROW_COLUMNS numbers per row, in host order: one record row per host with a hand [hostId, 0, -1, -1, climate, comet, struck, 0, 0], then its shields [hostId, 1, slot, -1, fromBin, untilBin, blocked, spared, 0] and its marks [hostId, 2, slot, moon, bin, kind, 0, 0, 0]. Only the header while no power was ever used. */
export const HAND_HEADER = 4
export const HAND_ROW_COLUMNS = 9
export const HAND_ROW = { record: 0, shield: 1, mark: 2 } as const

export function handFrame(region: Region): Float64Array {
  const state = region.featureState[HAND_ID] as HandState | undefined
  if (state === undefined || !region.hasComponent(SYSTEM_COMPONENT)) {
    return new Float64Array(HAND_HEADER)
  }
  const rows: number[] = [state.spent, ...state.last]
  const records = region.component<SystemRecord>(SYSTEM_COMPONENT)
  const { bodies } = region
  for (let i = 0; i < bodies.count; i++) {
    const hand = records.get(bodies.id[i])?.hand
    if (hand === undefined) {
      continue
    }
    const id = bodies.id[i]
    rows.push(id, HAND_ROW.record, -1, -1, hand.climate, hand.comet, hand.struck, 0, 0)
    for (const row of hand.shields) {
      rows.push(id, HAND_ROW.shield, row[0], -1, row[1], row[2], row[3], row[4], 0)
    }
    for (const row of hand.marks) {
      rows.push(id, HAND_ROW.mark, row[0], row[1], row[2], row[3], 0, 0, 0)
    }
  }
  return Float64Array.from(rows)
}

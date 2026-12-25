import type { Region } from '../../engine/region'
import { numbersDigest } from '../../systems/civ/digest'
import { actNumbers } from './frame'
import { actsOf } from './state'

export function actsDigestOf(region: Region): string {
  const state = actsOf(region)
  return numbersDigest(state === undefined ? [] : [state.seq, ...state.rows.flatMap((act) => [...actNumbers(act), act.hostId])])
}

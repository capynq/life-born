import { cradleSearch, earlySearch } from '../../../features/acts/cradle'
import type { FrameData } from '../../../worker/protocol'
import { starFactsAt } from '../../system/starFacts'
import type { Found } from '../cradle'

/* What one frame of the universe has for her, whole: however long the answer is under way, it tells of the frame that was asked. */
export function foundIn(frame: FrameData, seed: number, early = false): Found | null {
  const { cradle } = early ? earlySearch(frame, seed) : cradleSearch(frame, seed)
  return cradle === null ? null : { cradle, facts: starFactsAt(frame, seed, frame.id.subarray(0, frame.count).indexOf(cradle.hostId)), since: frame.time }
}

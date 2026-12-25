import type { SystemSpec } from '../systems'
import { cappedSpec } from '../systems/ceiling'
import { hostCeiling, hostSystemId } from '../systems/lost'
import type { FrameData } from '../worker/protocol'
import type { WorldLookup } from './worldLookup'

/* The system the lost world at `index` came from, under that system's names, its giants held to the ceiling the lost world's own row carries. */
export function originSpecOf(lookup: Pick<WorldLookup, 'hostSpecOf'>, frame: FrameData, index: number): SystemSpec {
  return cappedSpec(lookup.hostSpecOf(hostSystemId(frame, index)), hostCeiling(frame, index))
}

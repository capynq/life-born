import { stageOf } from '../ui/describeKind'
import type { FrameData } from '../worker/protocol'

export type HostStage = 'red giant' | 'white dwarf' | 'pulsar' | 'neutron star' | 'black hole'

const LATE_STAGES: ReadonlySet<string> = new Set<HostStage>(['red giant', 'white dwarf', 'pulsar', 'neutron star', 'black hole'])

/* The late stage of the star at a frame index, or null while it is still on the main sequence (or is no star at all). */
export function hostStageAt(frame: Pick<FrameData, 'kind' | 'flags'>, index: number): HostStage | null {
  const stage = stageOf(frame.kind[index], frame.flags[index])
  return stage !== undefined && LATE_STAGES.has(stage) ? (stage as HostStage) : null
}

export function aroundHost(stage: HostStage): string {
  return `around a ${stage}`
}

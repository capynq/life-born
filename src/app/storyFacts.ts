import { Kind } from '../sim/bodies'
import { planetSeed } from '../surface/seed'
import { starSystemSeed } from '../systems/seed'
import { starTempK } from '../systems/spin'
import { findHostStar } from '../ui/feedPolicy'
import type { FeedSubject } from '../ui/feedTypes'
import type { StoryLook } from '../ui/scenes/look'
import { indexOfId } from '../ui/selection'
import type { FrameData } from '../worker/protocol'
import type { WorldLookup } from './worldLookup'

const KELVIN_STEP = 5

/* What a story row's picture keeps of its subject, read from the frame the row is made in: a star's heat, or a planet's seed, kind, water and warmth (the numbers its globe is made from). */
export function lookOfSubject(frame: FrameData, subject: FeedSubject, worldSeed: number, lookup: Partial<Pick<WorldLookup, 'slotAt' | 'worldStateOf'>>): StoryLook | undefined {
  if (subject.kind === 'star') {
    const at = indexOfId(frame.id, frame.count, subject.id)
    return at >= 0 && frame.kind[at] === Kind.Star ? { tempK: Math.round(starTempK(frame.mass[at])) } : undefined
  }
  const { sysId, planetIndex } = subject
  if (sysId === undefined || (subject.kind !== 'planet' && subject.kind !== 'system')) {
    return undefined
  }
  const host = findHostStar(frame, sysId)
  const at = host === undefined ? -1 : indexOfId(frame.id, frame.count, host)
  if (at < 0) {
    return undefined
  }
  if (planetIndex === undefined) {
    return frame.kind[at] === Kind.Star ? { tempK: Math.round(starTempK(frame.mass[at])) } : undefined
  }
  const planet = lookup.slotAt?.(frame, at, planetIndex).planet
  const state = planet === undefined ? undefined : lookup.worldStateOf?.(planet, frame, at)
  return planet === undefined || state === undefined ? undefined : { seed: planetSeed(starSystemSeed(worldSeed, sysId), planet.index), cls: state.cls, wet: planet.wet, tempK: Math.round(state.tempK / KELVIN_STEP) * KELVIN_STEP }
}

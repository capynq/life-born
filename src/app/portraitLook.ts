import { pairRoles } from '../render/selfKind'
import { Kind } from '../sim/bodies'
import { pairAt } from '../systems/pairDisplay'
import { starLook, type StarLook } from '../ui/starPortrait'
import type { FrameData } from '../worker/protocol'
import { PAIR_DWARF_COOLING_AGE } from './selfFocus'

/* The card portrait of a body, drawn as its close-up draws it (a swarmed star with its swarm, W5): a pair shows its primary component (a white dwarf where the stage says it died, else the star at its own mass, not the pair's total) with its companion beside it at the companion's own mass (LB-127), touching inside a shared envelope; a remnant its cooling age, a rogue planet its cold globe. */
export function portraitLookOf(seed: number, frame: FrameData, index: number, swarm = 0): StarLook {
  const look = bodyLookOf(seed, frame, index)
  return swarm > 0 && (look.kind === 'star' || look.kind === 'giant') ? { ...look, swarm } : look
}

function bodyLookOf(seed: number, frame: FrameData, index: number): StarLook {
  const kind = frame.kind[index]
  const flags = frame.flags[index]
  const pair = kind === Kind.Star ? pairAt(seed, frame, index, frame.id[index]) : null
  if (pair === null) {
    return starLook(kind, flags, frame.mass[index], frame.age[index], frame.feed[index])
  }
  const companion = { look: starLook(Kind.Star, 0, pair.mB, frame.age[index]), close: pair.stage === 'commonEnvelope' }
  if (pairRoles(pair.stage).a === 'whiteDwarf') {
    return { ...starLook(Kind.WhiteDwarf, 0, pair.mA, PAIR_DWARF_COOLING_AGE), pair: companion }
  }
  return { ...starLook(kind, flags, pair.mA, frame.age[index]), pair: companion }
}

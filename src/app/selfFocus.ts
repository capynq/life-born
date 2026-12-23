import { PAIR_DWARF_COOLING_AGE } from '../render/pairs'
import { STAR_GROWTH } from '../config'
import { Flag, Kind } from '../sim/bodies'
import type { SelfFocus, DiscPhase, SelfRogue } from '../render/closeSelfTypes'
import { pairRoles, selfKindOf } from '../render/selfKind'
import { hostForming, hostSystemId, starSystemSeed } from '../systems'
import { hasEnvelope } from '../systems/formation'
import { holeAxis } from '../systems/holeAxis'
import { pairAt, pairPhase, type PairDisplay } from '../systems/pairDisplay'
import { rotationNow } from '../systems/spin'
import { beamStrength, holeFactsOf } from '../render/remnantFacts'
import type { SystemSpec } from '../systems/types'
import { ambientAt } from '../render/ambient'
import type { FrameData } from '../worker/protocol'


export interface SelfSource {
  seed: number
  specOf: (frame: FrameData, index: number) => SystemSpec
  centres: () => readonly { cx: number; cy: number }[]
}

export function ambientToward(source: Pick<SelfSource, 'centres'>, frame: FrameData, index: number): { x: number; y: number } {
  return ambientAt(frame.x[index], frame.y[index], source.centres(), frame.period)
}

export function discPhaseOf(spec: SystemSpec, forming: number): DiscPhase | null {
  if (forming === 0) {
    return null
  }
  let rocky = false
  for (const p of spec.planets) {
    if (p.index < 16 && ((forming >>> p.index) & 1) !== 0) {
      if (hasEnvelope(p)) {
        return 'gas'
      }
      rocky = true
    }
  }
  return rocky ? 'belt' : null
}

function companionOf(pair: PairDisplay | null, time: number): SelfFocus['companion'] {
  return pair === null ? null : { mass: pair.mB, dwarf: pairRoles(pair.stage).b === 'whiteDwarf', angle: pairPhase(pair, time) }
}

export function rogueOf(source: SelfSource, frame: FrameData, index: number): SelfRogue | null {
  const spec = source.specOf(frame, index).planets[frame.rogueIdx[index]]
  return spec === undefined ? null : { spec, light: ambientToward(source, frame, index), starSeed: starSystemSeed(source.seed, hostSystemId(frame, index)), index: frame.rogueIdx[index] }
}

/* The body at a frame index as a close-up subject: its own rotation from the stored reference and age, a pair drawn component by component (a white dwarf primary as a white dwarf of a fixed young cooling age, since the sim does not record when it died, a star companion as a sun at the edge), a young star's disc from its forming slots, and a hole's feeding, jet and axis. Reads only. */
export function selfFocusOf(source: SelfSource, frame: FrameData, index: number, systemTime: number): SelfFocus | null {
  const id = frame.id[index]
  const flags = frame.flags[index]
  const kind = selfKindOf(frame.kind[index], flags)
  if (kind === null) {
    return null
  }
  const pair = kind === 'star' ? pairAt(source.seed, frame, index, id) : null
  const dwarfPrimary = pair !== null && pairRoles(pair.stage).a === 'whiteDwarf'
  const mass = pair === null ? frame.mass[index] : pair.mA
  const age = dwarfPrimary ? PAIR_DWARF_COOLING_AGE : frame.age[index]
  const spin = dwarfPrimary
    ? rotationNow(Kind.WhiteDwarf, mass, age, 0, 0, 0)
    : rotationNow(frame.kind[index], mass, age, frame.life[index], frame.rot[index], frame.rotAge[index])
  const forming = kind === 'star' ? hostForming(frame, index) : 0
  const hole = holeFactsOf(frame, index, kind === 'hole' ? holeAxis(source.seed, id, frame.epochTime) : 0)
  return {
    kind: dwarfPrimary ? 'whiteDwarf' : kind,
    id,
    mass,
    age,
    giant: (flags & Flag.Giant) !== 0,
    life: frame.life[index],
    protostar: kind === 'star' && frame.age[index] <= STAR_GROWTH.protostarAge,
    omega: spin.omega,
    periodS: spin.periodS,
    pulsar: spin.pulsar,
    beam: spin.pulsar ? beamStrength(mass, spin.periodS) : 0,
    progenitor: frame.progenitor[index],
    ...hole,
    disc: forming === 0 ? null : discPhaseOf(source.specOf(frame, index), forming),
    companion: companionOf(pair, systemTime),
    rogue: kind === 'rogue' ? rogueOf(source, frame, index) : null,
  }
}

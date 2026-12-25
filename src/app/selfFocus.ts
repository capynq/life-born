import { STAR_GROWTH } from '../config'
import { Flag } from '../sim/bodies'
import type { SelfFocus, DiscPhase, SelfRogue } from '../render/closeSelfTypes'
import { selfKindOf } from '../render/selfKind'
import { pairFactsOf, type PairFacts } from '../render/sunFacts'
import { hostForming, hostSystemId, starSystemSeed } from '../systems'
import { hasEnvelope } from '../systems/formation'
import { holeAxis } from '../systems/holeAxis'
import { pairAt } from '../systems/pairDisplay'
import { leadSunOf, type SunIndex } from '../systems/pairStars'
import { rotationNow } from '../systems/spin'
import { beamStrength, holeFactsOf } from '../render/remnantFacts'
import { pairDeaths } from './pairDeaths'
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

/* The pair a star is one of, with what is known of both; `sun` which of them is looked at, the one that shines when it is not said. */
export function pairFactsAt(seed: number, frame: FrameData, index: number, sun: SunIndex | undefined, plated: boolean): PairFacts | null {
  const id = frame.id[index]
  const pair = selfKindOf(frame.kind[index], frame.flags[index]) === 'star' ? pairAt(seed, frame, index, id) : null
  const body = { id, age: frame.age[index], life: frame.life[index], giant: (frame.flags[index] & Flag.Giant) !== 0, diedAt: pairDeaths.diedAt(id), rot: frame.rot[index], rotAge: frame.rotAge[index] }
  return pair === null ? null : pairFactsOf(pair, sun ?? leadSunOf(pair), body, plated)
}

export function rogueOf(source: SelfSource, frame: FrameData, index: number): SelfRogue | null {
  const system = source.specOf(frame, index)
  const spec = system.planets[frame.rogueIdx[index]]
  return spec === undefined ? null : { spec, system, light: ambientToward(source, frame, index), starSeed: starSystemSeed(source.seed, hostSystemId(frame, index)), index: frame.rogueIdx[index] }
}

/* The body at a frame index as a close-up subject: its own rotation from the stored reference and age, either star of a pair with its own facts, a young star's disc from its forming slots, and a hole's feeding, jet and axis. Reads only. */
export function selfFocusOf(source: SelfSource, frame: FrameData, index: number, sun?: SunIndex, plated = false): SelfFocus | null {
  const id = frame.id[index]
  const flags = frame.flags[index]
  const kind = selfKindOf(frame.kind[index], flags)
  if (kind === null) {
    return null
  }
  const pair = pairFactsAt(source.seed, frame, index, sun, plated)
  const star = pair === null ? null : pair.suns[pair.sun]
  const mass = frame.mass[index]
  const spin = star === null ? rotationNow(frame.kind[index], mass, frame.age[index], frame.life[index], frame.rot[index], frame.rotAge[index]) : { ...star, pulsar: false }
  const forming = kind === 'star' ? hostForming(frame, index) : 0
  const hole = holeFactsOf(frame, index, kind === 'hole' ? holeAxis(source.seed, id, frame.epochTime) : 0)
  return {
    kind: star?.dwarf === true ? 'whiteDwarf' : kind,
    id: star?.id ?? id,
    mass: star?.mass ?? mass,
    age: star?.age ?? frame.age[index],
    giant: star?.giant ?? (flags & Flag.Giant) !== 0,
    life: star?.life ?? frame.life[index],
    protostar: kind === 'star' && frame.age[index] <= STAR_GROWTH.protostarAge,
    omega: spin.omega,
    periodS: spin.periodS,
    pulsar: spin.pulsar,
    beam: spin.pulsar ? beamStrength(mass, spin.periodS) : 0,
    progenitor: frame.progenitor[index],
    ...hole,
    disc: forming === 0 ? null : discPhaseOf(source.specOf(frame, index), forming),
    rogue: kind === 'rogue' ? rogueOf(source, frame, index) : null,
    ...(pair === null ? {} : { pair }),
    ...(plated && platesHold(pair) ? { swarm: { pair: pair?.pair ?? null } } : {}),
  }
}

/* The far star of a mid or wide pair stands outside the plates round A. */
export function platesHold(pair: Pick<PairFacts, 'sun' | 'pair'> | null): boolean {
  return pair === null || pair.sun === 0 || pair.pair.regime === 'close'
}

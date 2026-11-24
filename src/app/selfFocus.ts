import { STAR_GROWTH } from '../config'
import { Flag, Kind } from '../sim/bodies'
import type { SelfFocus, DiscPhase, SelfRogue } from '../render/closeSelfTypes'
import { pairRoles, selfKindOf } from '../render/selfKind'
import { hostForming, hostSystemId, starSystemSeed } from '../systems'
import { hasEnvelope } from '../systems/formation'
import { holeAxis } from '../systems/holeAxis'
import { pairAt, pairPhase, type PairDisplay } from '../systems/pairDisplay'
import { nsDeathPeriod, rotationNow } from '../systems/spin'
import type { SystemSpec } from '../systems/types'
import { nearImage } from '../render/period'
import type { FrameData } from '../worker/protocol'

const HOLE_AT_CAP = 2
const BEAM_SPAN_DEX = 0.7
export const PAIR_DWARF_COOLING_AGE = 100

export interface SelfSource {
  seed: number
  specOf: (frame: FrameData, index: number) => SystemSpec
  centres: () => readonly { cx: number; cy: number }[]
}

const DEFAULT_AMBIENT = { x: -Math.SQRT1_2, y: -Math.SQRT1_2 }

/* The faint light a rogue planet has: the glow of the nearest galaxy, a unit direction toward its centre (up and left when there is none). */
export function ambientToward(source: Pick<SelfSource, 'centres'>, frame: FrameData, index: number): { x: number; y: number } {
  let best = Infinity
  let out = DEFAULT_AMBIENT
  for (const g of source.centres()) {
    const dx = nearImage(g.cx, frame.x[index], frame.period) - frame.x[index]
    const dy = nearImage(g.cy, frame.y[index], frame.period) - frame.y[index]
    const d = Math.hypot(dx, dy)
    if (d > 0 && d < best) {
      best = d
      out = { x: dx / d, y: dy / d }
    }
  }
  return out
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

/* How strongly a pulsar beams: full until its period nears the death line, then thinning to nothing at it. */
export function beamStrength(mass: number, periodS: number): number {
  const death = nsDeathPeriod(mass)
  return periodS < death ? Math.min(1, Math.log10(death / periodS) / BEAM_SPAN_DEX) : 0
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
  const feed = frame.feed[index]
  return {
    kind: dwarfPrimary ? 'whiteDwarf' : kind,
    id,
    mass,
    age,
    giant: (flags & Flag.Giant) !== 0,
    protostar: kind === 'star' && frame.age[index] <= STAR_GROWTH.protostarAge,
    omega: spin.omega,
    periodS: spin.periodS,
    pulsar: spin.pulsar,
    beam: spin.pulsar ? beamStrength(mass, spin.periodS) : 0,
    lambda: feed,
    jet: frame.holeJet[index] === 1,
    wind: frame.holeState[index] === HOLE_AT_CAP && Math.abs(feed) >= 0.01,
    axis: kind === 'hole' ? holeAxis(source.seed, id, frame.epochTime) : 0,
    disc: forming === 0 ? null : discPhaseOf(source.specOf(frame, index), forming),
    companion: companionOf(pair, systemTime),
    rogue: kind === 'rogue' ? rogueOf(source, frame, index) : null,
  }
}

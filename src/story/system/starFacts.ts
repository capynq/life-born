import type { Around } from '../../render/living/around'
import { aroundOf } from '../../render/living/around'
import { starSurfaceLook, type StarSurfaceLook } from '../../render/closeStarLook'
import { starTone } from '../../render/stars'
import { lifeRowsOf } from '../../features/life/frame'
import { Flag, Kind } from '../../sim/bodies'
import type { PlanetLook } from '../../surface/look'
import { effectiveSpec, hostCut, hostForming, hostMask, hostSystemId, hostTraits, orbitOffsetInto, planetStateFor, readSlot, starSystemSeed, systemOfStar, type Offset, type PlanetSpec, type PlanetState, type SystemSpec } from '../../systems'
import { ageHost, habitabilityLight, hostTimeOf } from '../../systems/habitability'
import { hostClimate } from '../../systems/handRows'
import { hostCeiling, visibleSpec } from '../../systems/lost'
import { pairAt } from '../../systems/pairDisplay'
import { actRowsOf } from '../../systems/acts'
import type { FrameData } from '../../worker/protocol'
import { sownCell } from './sown'

/* One world of a star as the game holds it now. */
export interface PlanetFacts {
  spec: PlanetSpec
  /* Its slot in the star's whole system, by which the sim and the globes name it. */
  slot: number
  state: PlanetState
  look: PlanetLook
  around: Around
  /* Where it stands on its path. */
  angle: number
}

/* A star and all that goes round it, read once from a frame with the functions Explore reads it with; its worlds where they stood at the game's own time `since`. */
export interface StarFacts {
  starId: number
  sysId: number
  starSeed: number
  mass: number
  look: StarSurfaceLook
  spec: SystemSpec
  planets: PlanetFacts[]
}

export function starFactsAt(frame: FrameData, seed: number, index: number, since = frame.time): StarFacts {
  const sysId = hostSystemId(frame, index)
  const starId = frame.id[index]
  const whole = effectiveSpec(systemOfStar(seed, sysId), hostTraits(frame, index), hostClimate(frame, index), hostCeiling(frame, index))
  const spec = visibleSpec(whole, hostMask(frame, index), hostCut(frame, index), undefined, hostForming(frame, index))
  const host = ageHost(frame.mass[index], pairAt(seed, frame, index, starId), hostTimeOf(frame, index))
  const light = habitabilityLight(host.mass, host.pair)
  const rungs = new Map(lifeRowsOf(frame.lifeRows).filter((row) => row.hostId === starId).map((row) => [row.slot, row.rung]))
  const base: PlanetLook = { metals: frame.z[index], age: frame.age[index], tone: starTone(host.pair === null ? host.mass : host.pair.lightMass), lum: light.lum }
  const acts = actRowsOf(frame.acts)
  const alive = frame.kind[index] === Kind.Star
  const at: Offset = { dx: 0, dy: 0 }
  const planets: PlanetFacts[] = []
  for (let slot = 0; slot < whole.planets.length; slot++) {
    const { state, planet } = readSlot(frame, index, whole, slot)
    if (state !== 'present' || planet === undefined) {
      continue
    }
    orbitOffsetInto(at, planet.x, planet.e, planet.omega, planet.m0, planet.period, since)
    planets.push({ spec: planet, slot, state: planetStateFor(planet, light), look: { ...base, life: rungs.get(planet.index) ?? 0, ...sownCell(acts, sysId, slot) }, around: aroundOf(starId, alive, spec, planet), angle: Math.atan2(at.dy, at.dx) })
  }
  return { starId, sysId, starSeed: starSystemSeed(seed, sysId), mass: frame.mass[index], look: starSurfaceLook({ id: starId, mass: frame.mass[index], giant: (frame.flags[index] & Flag.Giant) !== 0, omega: frame.rot[index], age: frame.age[index] }), spec, planets }
}

import type { Region } from '../../engine/region'
import { STELLAR } from '../../config'
import { Kind } from '../../sim/bodies'
import { BARREN_MASS } from '../../systems/constants'
import { hazardRow } from '../../systems/bombardment'
import { ageHost, habitabilityLight, hostTimeOf, modeOfState, slotMode, slotStateOf, type SlotMode } from '../../systems/habitability'
import { isLocked, lifeWorld, type LifeWorld } from '../../systems/life'
import { pairDisplayOf, turningMassOf, type PairDisplay } from '../../systems/pairDisplay'
import { specFor } from '../../systems/specMemo'
import { lifetimeOfMass } from '../../systems/star'
import type { PlanetSpec, PlanetState, StarLight, SystemSpec } from '../../systems/types'
import { pairFrameOf } from '../binaries'
import { formingBits } from '../planetSystems'
import type { SystemRecord } from '../planetSystems/types'

const CANDIDATE_CAP = 8192
const MASK_BITS = 32
/* A world with no recorded birth that has not been given an age (a white dwarf of an old save) counts as long born, so its impact clock runs at the floor rate. */
const LONG_BORN = -1e6
const candidates = new Map<number, { seed: number; mask: number }>()

/* The slots of a star's system that could ever carry life: rocky or icy worlds of 0.2 Earth masses or more. Impacts can flip a world's water and air but never its composition or mass, so the set is fixed by the spec. Kept per system id and checked against the world seed, capped like specMemo. */
export function candidatesOf(seed: number, sysId: number): number {
  const hit = candidates.get(sysId)
  if (hit !== undefined && hit.seed === seed) {
    return hit.mask
  }
  let mask = 0
  for (const planet of specFor(seed, sysId).planets) {
    if ((planet.composition === 'rocky' || planet.composition === 'icy') && planet.massEarth >= BARREN_MASS && planet.index < MASK_BITS) {
      mask = (mask | (1 << planet.index)) >>> 0
    }
  }
  if (candidates.size >= CANDIDATE_CAP) {
    candidates.clear()
  }
  candidates.set(sysId, { seed, mask })
  return mask
}

/* What the life tick and the back-fill both read of one host, built the way the page and the replay recorder build it: the pair display from the pair record, the aged light from the host's age and giant flag, the forming bits, the impact traits and the hand's climate word (LB-8, 0 until a nudge). */
export interface HostFacts {
  /* The clock these facts were read on (region.time); age and light are as of then. */
  at: number
  seed: number
  index: number
  id: number
  kind: number
  mass: number
  age: number
  record: SystemRecord
  spec: SystemSpec
  candidates: number
  pair: PairDisplay | null
  light: StarLight
  forming: number
  traits: number
  climate: number
  born: number
}

export function hostFacts(region: Region, index: number, record: SystemRecord, traits: number = record.traits ?? 0): HostFacts | undefined {
  const candidateBits = candidatesOf(region.seed, record.sysId)
  return candidateBits === 0 ? undefined : factsOf(region, index, record, traits, candidateBits)
}

/* The same facts for a host whose moons are read, whether or not any of its planets could carry life. */
export function moonHostFacts(region: Region, index: number, record: SystemRecord): HostFacts {
  return factsOf(region, index, record, record.traits ?? 0, candidatesOf(region.seed, record.sysId))
}

function factsOf(region: Region, index: number, record: SystemRecord, traits: number, candidateBits: number): HostFacts {
  const { bodies } = region
  const id = bodies.id[index]
  const frame = pairFrameOf(region, id)
  const pair = frame === undefined ? null : pairDisplayOf(region.seed, id, frame.stage, frame.mA, frame.mB, frame.sep)
  const aged = ageHost(bodies.mass[index], pair, hostTimeOf(bodies, index))
  const kind = bodies.kind[index]
  return {
    at: region.time,
    seed: region.seed,
    index,
    id,
    kind,
    mass: bodies.mass[index],
    age: bodies.age[index],
    record,
    spec: specFor(region.seed, record.sysId),
    candidates: candidateBits,
    pair,
    light: habitabilityLight(aged.mass, aged.pair),
    forming: formingBits(region, record),
    traits,
    climate: record.hand?.climate ?? 0,
    born: record.bornAt ?? (kind === Kind.WhiteDwarf ? LONG_BORN : region.time - bodies.age[index]),
  }
}

export const isCandidate = (facts: HostFacts, planet: PlanetSpec): boolean => ((facts.candidates >>> planet.index) & 1) !== 0

/* The slot as the page reads it now: null when it is not there. */
export function stateNow(facts: HostFacts, planet: PlanetSpec): PlanetState | null {
  return slotStateOf(planet, facts.light, facts.record.mask, facts.record.cut, facts.forming, facts.pair, facts.traits, facts.climate)
}

export const modeNow = (state: PlanetState | null): SlotMode => (state === null ? 0 : modeOfState(state))

/* The slot's mode now under other impact traits and climate word. */
export const modeWith = (facts: HostFacts, planet: PlanetSpec, traits: number, climate: number = facts.climate): SlotMode => slotMode(planet, facts.light, facts.record.mask, facts.record.cut, facts.forming, facts.pair, traits, climate)

export function worldOf(facts: HostFacts, planet: PlanetSpec, state: PlanetState | null): LifeWorld {
  return lifeWorld(hazardRow(facts.seed, facts.record.sysId), planet, facts.born, state !== null && isLocked(state))
}

/* What the slot would carry at host age `ageSeconds`, on the host's present mass and pair and the same record, forming bits, traits and climate (a giant only past STELLAR.giantFrom of the living star's life): the pure light curve. */
export function modeAtAge(facts: HostFacts, planet: PlanetSpec, ageSeconds: number): SlotMode {
  const { record } = facts
  return slotMode(planet, lightAtAge(facts, ageSeconds), record.mask, record.cut, facts.forming, facts.pair, facts.traits, facts.climate)
}

/* The host's light at age `ageSeconds` on its present mass and pair (a giant only past STELLAR.giantFrom of the living star's life). */
export function lightAtAge(facts: HostFacts, ageSeconds: number): StarLight {
  const dwarf = facts.kind === Kind.WhiteDwarf
  const span = lifetimeOfMass(turningMassOf(facts.mass, facts.pair))
  const aged = ageHost(facts.mass, facts.pair, { ageSeconds, kind: facts.kind, giant: !dwarf && ageSeconds >= STELLAR.giantFrom * span })
  return habitabilityLight(aged.mass, aged.pair)
}

export const ageAtTime = (facts: HostFacts, time: number): number => Math.max(0, facts.age - (facts.at - time))

export const modeAtTime = (facts: HostFacts, planet: PlanetSpec, time: number): SlotMode => modeAtAge(facts, planet, ageAtTime(facts, time))

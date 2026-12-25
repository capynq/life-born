import { Kind } from '../sim/bodies'
import { keepsPlanet, type PlanetRange } from './binary'
import { FORMING_BITS, NEVER_SHIFT } from './formation'
import type { PlanetSpec, SystemSpec } from './types'

export type LostCause = 'stripped' | 'engulfed'
export type SlotCondition = 'never' | 'forming' | LostCause

export interface HostColumns {
  id: ArrayLike<number>
  sysId?: ArrayLike<number>
  sysMask?: ArrayLike<number>
  sysCut?: ArrayLike<number>
  sysForming?: ArrayLike<number>
  sysTraits?: ArrayLike<number>
  sysCeiling?: ArrayLike<number>
  sysHit?: ArrayLike<number>
  sysBornAt?: ArrayLike<number>
}

const MASK_BITS = 32

export function hostsSystem(kind: number, sysId: number): boolean {
  return kind === Kind.Star || (kind === Kind.WhiteDwarf && sysId >= 0)
}

export function hostSystemId(columns: HostColumns, index: number): number {
  const sys = columns.sysId === undefined ? -1 : columns.sysId[index]
  return sys >= 0 ? sys : columns.id[index]
}

export function hostMask(columns: HostColumns, index: number): number {
  return columns.sysMask === undefined ? 0 : columns.sysMask[index]
}

export function hostCut(columns: HostColumns, index: number): number {
  return columns.sysCut === undefined ? 0 : columns.sysCut[index]
}

export function hostForming(columns: HostColumns, index: number): number {
  return columns.sysForming === undefined ? 0 : columns.sysForming[index]
}

/* The impact traits of a host's slots (see bombardment.ts), 0 for a column that is absent. */
export function hostTraits(columns: HostColumns, index: number): number {
  return columns.sysTraits === undefined ? 0 : columns.sysTraits[index]
}

/* The most an envelope planet of this host weighs, in Earths, 0 for no ceiling. */
export function hostCeiling(columns: Pick<HostColumns, 'sysCeiling'>, index: number): number {
  return columns.sysCeiling === undefined ? 0 : columns.sysCeiling[index]
}

export function hostHit(columns: HostColumns, index: number): number {
  return columns.sysHit === undefined ? 0 : columns.sysHit[index]
}

export function hostBornAt(columns: HostColumns, index: number): number {
  return columns.sysBornAt === undefined ? -1 : columns.sysBornAt[index]
}

export function lostCause(planet: PlanetSpec, mask: number, cut: number): LostCause | null {
  if (planet.index < MASK_BITS && ((mask >>> planet.index) & 1) !== 0) {
    return 'stripped'
  }
  if (cut > 0 && planet.x < cut) {
    return 'engulfed'
  }
  return null
}

export function isNever(planet: PlanetSpec, forming: number): boolean {
  return planet.index < FORMING_BITS && ((forming >>> (planet.index + NEVER_SHIFT)) & 1) !== 0
}

function isFormingSlot(planet: PlanetSpec, forming: number): boolean {
  return planet.index < FORMING_BITS && ((forming >>> planet.index) & 1) !== 0
}

/* The one status of a slot: never formed (lost while still forming), lost for good (stripped or engulfed), still forming, or null for a world that is there. A slot that never formed reads as absent, then a lost slot wins over a forming one. */
export function slotStatus(planet: PlanetSpec, mask: number, cut: number, forming: number): SlotCondition | null {
  if (forming !== 0 && isNever(planet, forming)) {
    return 'never'
  }
  const lost = lostCause(planet, mask, cut)
  if (lost !== null) {
    return lost
  }
  return forming !== 0 && isFormingSlot(planet, forming) ? 'forming' : null
}

export function formingCount(planets: readonly PlanetSpec[], forming: number): number {
  return forming === 0 ? 0 : planets.filter((planet) => isFormingSlot(planet, forming)).length
}

/* The slots that exist for the star: everything but the ones that never formed. */
export function conceivedPlanets(planets: PlanetSpec[], forming: number): PlanetSpec[] {
  return forming === 0 ? planets : planets.filter((planet) => !isNever(planet, forming))
}

/* Every slot that has formed, lost ones included: the list a count of "planets this star has" reads. */
export function formedPlanets(planets: PlanetSpec[], forming: number): PlanetSpec[] {
  return forming === 0 ? planets : planets.filter((planet) => !isNever(planet, forming) && !isFormingSlot(planet, forming))
}

/* The planets that are there now: formed, and not lost. This is the list every count of "planets this star has" reads. */
export function presentPlanets(planets: readonly PlanetSpec[], mask: number, cut: number, forming: number): PlanetSpec[] {
  return planets.filter((planet) => slotStatus(planet, mask, cut, forming) === null)
}

export function visibleSpec(spec: SystemSpec, mask: number, cut: number, range?: PlanetRange, forming = 0): SystemSpec {
  if (mask === 0 && cut <= 0 && range === undefined && forming === 0) {
    return spec
  }
  const planets = spec.planets.filter((p) => slotStatus(p, mask, cut, forming) === null && (range === undefined || keepsPlanet(range, p.x)))
  if (planets.length === spec.planets.length) {
    return spec
  }
  return { designation: spec.designation, planets, belts: spec.belts }
}

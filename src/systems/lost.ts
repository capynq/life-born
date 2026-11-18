import { Kind } from '../sim/bodies'
import { keepsPlanet, type PlanetRange } from './binary'
import type { PlanetSpec, SystemSpec } from './types'

export type LostCause = 'stripped' | 'engulfed'

export interface HostColumns {
  id: ArrayLike<number>
  sysId?: ArrayLike<number>
  sysMask?: ArrayLike<number>
  sysCut?: ArrayLike<number>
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

export function lostCause(planet: PlanetSpec, mask: number, cut: number): LostCause | null {
  if (planet.index < MASK_BITS && ((mask >>> planet.index) & 1) !== 0) {
    return 'stripped'
  }
  if (cut > 0 && planet.x < cut) {
    return 'engulfed'
  }
  return null
}

export function visibleSpec(spec: SystemSpec, mask: number, cut: number, range?: PlanetRange): SystemSpec {
  if (mask === 0 && cut <= 0 && range === undefined) {
    return spec
  }
  const planets = spec.planets.filter((p) => lostCause(p, mask, cut) === null && (range === undefined || keepsPlanet(range, p.x)))
  if (planets.length === spec.planets.length) {
    return spec
  }
  return { designation: spec.designation, planets, belts: spec.belts }
}

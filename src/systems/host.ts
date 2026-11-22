import { Flag, Kind } from '../sim/bodies'
import { hostCut, hostForming, hostMask, hostSystemId, hostsSystem, slotStatus, type HostColumns } from './lost'
import { systemOfStar } from './seed'
import { specFor } from './specMemo'
import type { SystemSpec } from './types'

export interface StarSource extends HostColumns {
  count: number
  kind: ArrayLike<number>
}

export interface PlanetCounts {
  planets: number
  moons: number
}

export function countPlanetsAndMoons(source: StarSource, worldSeed: number): PlanetCounts {
  const counts: PlanetCounts = { planets: 0, moons: 0 }
  for (let i = 0; i < source.count; i++) {
    const raw = source.sysId === undefined ? -1 : source.sysId[i]
    if (!hostsSystem(source.kind[i], raw)) {
      continue
    }
    const spec = specFor(worldSeed, hostSystemId(source, i))
    const mask = hostMask(source, i)
    const cut = hostCut(source, i)
    const forming = hostForming(source, i)
    for (const planet of spec.planets) {
      if (slotStatus(planet, mask, cut, forming) === null) {
        counts.planets++
        counts.moons += planet.moons.length
      }
    }
  }
  return counts
}

export function countPlanets(source: StarSource, worldSeed: number): number {
  return countPlanetsAndMoons(source, worldSeed).planets
}

export function countMoons(source: StarSource, worldSeed: number): number {
  return countPlanetsAndMoons(source, worldSeed).moons
}

export function hostIsStar(kind: number): boolean {
  return kind === Kind.Star
}

export function countRogues(source: { count: number; kind: ArrayLike<number>; flags?: ArrayLike<number> }): number {
  let total = 0
  for (let i = 0; i < source.count; i++) {
    if (source.kind[i] === Kind.Planet && source.flags !== undefined && (source.flags[i] & Flag.Rogue) !== 0) {
      total++
    }
  }
  return total
}

export function findRogue(
  source: { count: number; kind: ArrayLike<number>; flags?: ArrayLike<number>; sysId?: ArrayLike<number>; rogueIdx?: ArrayLike<number> },
  sysId: number,
  planetIndex: number,
): number {
  for (let i = 0; i < source.count; i++) {
    if (
      source.kind[i] === Kind.Planet &&
      source.flags !== undefined &&
      (source.flags[i] & Flag.Rogue) !== 0 &&
      source.sysId !== undefined &&
      source.sysId[i] === sysId &&
      source.rogueIdx !== undefined &&
      source.rogueIdx[i] === planetIndex
    ) {
      return i
    }
  }
  return -1
}

export function cardSystem(worldSeed: number, kind: number, sysId: number, id: number, rogue: boolean): SystemSpec | null {
  if (!rogue && !hostsSystem(kind, sysId)) {
    return null
  }
  return systemOfStar(worldSeed, sysId >= 0 ? sysId : id)
}

/* The first host, in frame order, with a rocky world that has formed and is still there, or null. */
export function firstRockyWorld(source: StarSource, worldSeed: number): { index: number; planetIndex: number } | null {
  for (let i = 0; i < source.count; i++) {
    const raw = source.sysId === undefined ? -1 : source.sysId[i]
    if (!hostsSystem(source.kind[i], raw)) {
      continue
    }
    const spec = specFor(worldSeed, hostSystemId(source, i))
    const mask = hostMask(source, i)
    const cut = hostCut(source, i)
    const forming = hostForming(source, i)
    for (const planet of spec.planets) {
      if (planet.composition === 'rocky' && slotStatus(planet, mask, cut, forming) === null) {
        return { index: i, planetIndex: planet.index }
      }
    }
  }
  return null
}

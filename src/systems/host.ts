import { Flag, Kind } from '../sim/bodies'
import { hostCut, hostMask, hostSystemId, hostsSystem, lostCause, type HostColumns } from './lost'
import { systemOfStar } from './seed'
import type { SystemSpec } from './types'

export interface StarSource extends HostColumns {
  count: number
  kind: ArrayLike<number>
}

export function countPlanets(source: StarSource, worldSeed: number): number {
  let total = 0
  for (let i = 0; i < source.count; i++) {
    const raw = source.sysId === undefined ? -1 : source.sysId[i]
    if (!hostsSystem(source.kind[i], raw)) {
      continue
    }
    const spec = systemOfStar(worldSeed, hostSystemId(source, i))
    const mask = hostMask(source, i)
    const cut = hostCut(source, i)
    for (const planet of spec.planets) {
      if (lostCause(planet, mask, cut) === null) {
        total++
      }
    }
  }
  return total
}

export function countMoons(source: StarSource, worldSeed: number): number {
  let total = 0
  for (let i = 0; i < source.count; i++) {
    const raw = source.sysId === undefined ? -1 : source.sysId[i]
    if (!hostsSystem(source.kind[i], raw)) {
      continue
    }
    const spec = systemOfStar(worldSeed, hostSystemId(source, i))
    const mask = hostMask(source, i)
    const cut = hostCut(source, i)
    for (const planet of spec.planets) {
      if (lostCause(planet, mask, cut) === null) {
        total += planet.moons.length
      }
    }
  }
  return total
}

export function planetLostMessage(name: string): string {
  return `${name} was lost with its star`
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

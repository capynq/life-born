import type { Region } from '../engine/region'
import { Kind } from '../sim/bodies'

export type BirthPath = 'pairs' | 'accretion' | 'sweep' | 'grid' | 'jeans' | 'remnant'

export interface BirthCounts {
  pairs: number
  accretion: number
  sweep: number
  grid: number
  jeans: number
  remnant: number
}

export interface StarLedger {
  starStarRemovals: number
  blackHoleAbsorbed: number
  blackHoleAbsorbedMass: number
  otherRemovals: number
  remnantStars: number
  assembledStars: number
  assembledDustParcels: number
  assembledDustMass: number
  holeFormations: number
  holeFormedMass: number
  holeSwallowedDust: number
  holeSwallowedDustMass: number
  holeSwallowedOther: number
  holeSwallowedOtherMass: number
  holeMerges: number
  holeMergedMass: number
  holeOutflowParcels: number
  holeOutflowMass: number
  births: BirthCounts
  birthMasses: number[]
}

export function starLedger(region: Region): StarLedger {
  return region.state<StarLedger>('starLedger', () => ({
    starStarRemovals: 0,
    blackHoleAbsorbed: 0,
    blackHoleAbsorbedMass: 0,
    otherRemovals: 0,
    remnantStars: 0,
    assembledStars: 0,
    assembledDustParcels: 0,
    assembledDustMass: 0,
    holeFormations: 0,
    holeFormedMass: 0,
    holeSwallowedDust: 0,
    holeSwallowedDustMass: 0,
    holeSwallowedOther: 0,
    holeSwallowedOtherMass: 0,
    holeMerges: 0,
    holeMergedMass: 0,
    holeOutflowParcels: 0,
    holeOutflowMass: 0,
    births: { pairs: 0, accretion: 0, sweep: 0, grid: 0, jeans: 0, remnant: 0 },
    birthMasses: [],
  }))
}

export function cloneLedger(region: Region): StarLedger {
  const ledger = starLedger(region)
  return { ...ledger, births: { ...ledger.births }, birthMasses: ledger.birthMasses.slice() }
}

export function noteAssembledStar(region: Region, dustParcels: number, dustMass: number): void {
  const ledger = starLedger(region)
  ledger.assembledStars++
  ledger.assembledDustParcels += dustParcels
  ledger.assembledDustMass += dustMass
}

export function noteStarStarCollision(region: Region): void {
  starLedger(region).starStarRemovals += 2
}

export function noteAbsorbed(region: Region, keepKind: number, victimKind: number, mass: number): void {
  const ledger = starLedger(region)
  if (keepKind !== Kind.BlackHole) {
    if (victimKind === Kind.Star) {
      ledger.otherRemovals++
    }
    return
  }
  if (victimKind === Kind.Star) {
    ledger.blackHoleAbsorbed++
    ledger.blackHoleAbsorbedMass += mass
  } else if (victimKind === Kind.Dust) {
    ledger.holeSwallowedDust++
    ledger.holeSwallowedDustMass += mass
  } else if (victimKind === Kind.BlackHole) {
    ledger.holeMerges++
    ledger.holeMergedMass += mass
  } else {
    ledger.holeSwallowedOther++
    ledger.holeSwallowedOtherMass += mass
  }
}

export function noteOutflow(region: Region, parcels: number, mass: number): void {
  const ledger = starLedger(region)
  ledger.holeOutflowParcels += parcels
  ledger.holeOutflowMass += mass
}

export function noteHoleFormed(region: Region, mass: number): void {
  const ledger = starLedger(region)
  ledger.holeFormations++
  ledger.holeFormedMass += mass
}

export function noteBirth(region: Region, path: BirthPath, mass: number): void {
  const ledger = starLedger(region)
  ledger.births[path]++
  ledger.birthMasses.push(mass)
}

export function noteRemnantStar(region: Region, mass: number): void {
  starLedger(region).remnantStars++
  noteBirth(region, 'remnant', mass)
}

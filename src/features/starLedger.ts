import type { Region } from '../engine/region'

export interface StarLedger {
  starStarRemovals: number
  blackHoleAbsorbed: number
  blackHoleAbsorbedMass: number
  otherRemovals: number
  remnantStars: number
}

export function starLedger(region: Region): StarLedger {
  return region.state<StarLedger>('starLedger', () => ({
    starStarRemovals: 0,
    blackHoleAbsorbed: 0,
    blackHoleAbsorbedMass: 0,
    otherRemovals: 0,
    remnantStars: 0,
  }))
}

export function noteStarStarCollision(region: Region): void {
  starLedger(region).starStarRemovals += 2
}

export function noteStarAbsorbed(region: Region, byBlackHole: boolean, mass: number): void {
  const ledger = starLedger(region)
  if (byBlackHole) {
    ledger.blackHoleAbsorbed++
    ledger.blackHoleAbsorbedMass += mass
  } else {
    ledger.otherRemovals++
  }
}

export function noteRemnantStar(region: Region): void {
  starLedger(region).remnantStars++
}

import type { Region } from '../../engine/region'
import { Kind } from '../../sim/bodies'
import { active, isLost, ledgerOf, planetsOf, recordOf, rogueCount } from './record'
import type { StripCause } from './types'

export interface RetentionReport {
  stars: number
  median: number
}

export function planetRetention(region: Region, minAge: number): RetentionReport {
  if (!active(region)) {
    return { stars: 0, median: NaN }
  }
  const { bodies } = region
  const fractions: number[] = []
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.kind[i] !== Kind.Star || bodies.age[i] <= minAge) {
      continue
    }
    const record = recordOf(region, bodies.id[i])
    if (record === undefined) {
      continue
    }
    const planets = planetsOf(region, record)
    if (planets.length === 0) {
      continue
    }
    fractions.push(planets.filter((planet) => !isLost(record, planet)).length / planets.length)
  }
  fractions.sort((a, b) => a - b)
  const mid = fractions.length >> 1
  const median =
    fractions.length === 0 ? NaN : fractions.length % 2 === 1 ? fractions[mid] : (fractions[mid - 1] + fractions[mid]) / 2
  return { stars: fractions.length, median }
}

export interface PlanetCounts {
  stripped: Record<StripCause, number>
  destroyed: number
  engulfed: number
  rogueSpawned: number
  rogueAbsorbed: number
  capHits: number
  active: number
  impacts: number
  sterilising: number
  showers: number
}

export function planetLedger(region: Region): PlanetCounts | null {
  if (!active(region)) {
    return null
  }
  const ledger = ledgerOf(region)
  return {
    stripped: { ...ledger.stripped },
    destroyed: ledger.destroyed,
    engulfed: ledger.engulfed,
    rogueSpawned: ledger.rogueSpawned,
    rogueAbsorbed: ledger.rogueAbsorbed,
    capHits: ledger.capHits,
    active: rogueCount(region),
    impacts: ledger.impacts ?? 0,
    sterilising: ledger.sterilising ?? 0,
    showers: ledger.showers ?? 0,
  }
}

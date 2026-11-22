import { describe, expect, test } from 'bun:test'
import { GALAXY_A, GAME_SIM, LIMITS } from '../src/config'
import { Region } from '../src/engine/region'
import { accretionFeature } from '../src/features/accretion'
import { attachPair, BINARY_COMPONENT, binariesFeature, type PairRecord } from '../src/features/binaries'
import { collisionsFeature } from '../src/features/collisions'
import { dustCapFeature, type DustCapState } from '../src/features/dustCap'
import { galaxyA, GALAXY_A_ID } from '../src/features/galaxyA'
import { remnantLedger } from '../src/features/remnantLimits'
import { outcomeOf, stellarEvolutionFeature } from '../src/features/stellarEvolution'
import { setFuel } from '../src/features/stellarFuel'
import { Kind } from '../src/sim/bodies'

const LIMIT_SECONDS = 60

function pairRegion(a: boolean): Region {
  const region = new Region(7, GAME_SIM)
    .install(collisionsFeature)
    .install(dustCapFeature)
    .install(accretionFeature)
    .install(stellarEvolutionFeature)
    .install(binariesFeature)
  region.state<DustCapState>('dustCap', () => ({ cap: 0, maxCap: LIMITS.maxDust, collisions: 0 })).cap = 1000
  region.cosmic = { hubble: () => 0, scale: () => 1, settle: () => {}, period: () => ({ size: 1e6, lowX: 0, lowY: 0 }) }
  if (a) {
    region.featureState[GALAXY_A_ID] = true
  }
  return region
}

function totalMass(region: Region): number {
  let m = 0
  for (let i = 0; i < region.bodies.count; i++) {
    m += region.bodies.mass[i]
  }
  return m
}

function runUntil(region: Region, done: () => boolean): void {
  while (!done() && region.time < LIMIT_SECONDS) {
    region.step()
  }
  expect(done()).toBe(true)
}

describe('galaxy A: pair deaths send their wind share out of the box', () => {
  test('a pair supernova loses the wind share of its ejecta, and mass balances with the escaped ledger', () => {
    const region = pairRegion(true)
    expect(galaxyA(region)).toBe(true)
    const id = region.addBody({ kind: Kind.Star, x: 0, y: 0, vx: 0, vy: 0, mass: 90 })
    attachPair(region, id, { regime: 'wide', a0: 100, e: 0, mA: 70, mB: 20 })
    setFuel(region, id, 0.995)
    const before = totalMass(region)
    let dying = 0
    region.events.on('starDied', (event) => {
      if (event.pair === true && event.supernova) {
        dying = event.mass
      }
    })
    runUntil(region, () => dying > 0)
    const expected = GALAXY_A.wind * (dying - outcomeOf(dying).remnantMass)
    expect(expected).toBeGreaterThan(1)
    expect(remnantLedger(region).escaped).toBeCloseTo(expected, 9)
    expect(totalMass(region) + remnantLedger(region).escaped).toBeCloseTo(before, 9)
  }, 60_000)

  test('a binary Type Ia loses the wind share of the dwarf, and mass balances with the escaped ledger', () => {
    const region = pairRegion(true)
    const id = region.addBody({ kind: Kind.Star, x: 0, y: 0, vx: 2, vy: 1, mass: 8.5 })
    attachPair(region, id, { regime: 'close', a0: 0.05, e: 0, mA: 5.5, mB: 3 })
    const record = region.component<PairRecord>(BINARY_COMPONENT).get(id)!
    record.deadA = true
    record.stage = 'accreting'
    record.core = 5.2
    setFuel(region, id, 0.1)
    const before = totalMass(region)
    let core = 0
    region.events.on('typeIa', (event) => {
      core = event.core
    })
    runUntil(region, () => core > 0)
    expect(remnantLedger(region).escaped).toBeGreaterThan(0.5)
    expect(totalMass(region) + remnantLedger(region).escaped).toBeCloseTo(before, 9)
  }, 60_000)

  test('outside galaxy A the same pair supernova sends nothing out', () => {
    const region = pairRegion(false)
    expect(galaxyA(region)).toBe(false)
    const id = region.addBody({ kind: Kind.Star, x: 0, y: 0, vx: 0, vy: 0, mass: 90 })
    attachPair(region, id, { regime: 'wide', a0: 100, e: 0, mA: 70, mB: 20 })
    setFuel(region, id, 0.995)
    const before = totalMass(region)
    let died = false
    region.events.on('starDied', (event) => {
      died ||= event.pair === true
    })
    runUntil(region, () => died)
    expect(remnantLedger(region).escaped).toBe(0)
    expect(totalMass(region)).toBeCloseTo(before, 9)
  }, 60_000)
})

import { describe, expect, test } from 'bun:test'
import { GAME_SIM, LIMITS, STRIP } from '../src/config'
import { Region } from '../src/engine/region'
import { accretionFeature, ignite } from '../src/features/accretion'
import { collisionsFeature } from '../src/features/collisions'
import { dustCapFeature, type DustCapState } from '../src/features/dustCap'
import { METALS } from '../src/features/metals'
import { planetSystemsFeature, recordOf, SYSTEM_COMPONENT, type SystemRecord } from '../src/features/planetSystems'
import { envelopeLedgerOf, stellarEvolutionFeature } from '../src/features/stellarEvolution'
import { setFuel } from '../src/features/stellarFuel'
import { Kind } from '../src/sim/bodies'
import { FORMATION_MAX } from '../src/systems/formation'
import { systemOfStar } from '../src/systems/seed'
import { noWindHooks } from './mass-ledger'

const BOX = 400
const TICK_STEPS = Math.round(1 / STRIP.rateHz / GAME_SIM.dt)

function boxRegion(seed: number): Region {
  const region = new Region(seed, GAME_SIM).install(collisionsFeature).install(dustCapFeature).install(accretionFeature).install(stellarEvolutionFeature).install(planetSystemsFeature)
  region.cosmic = { hubble: () => 0, scale: () => 1, settle: () => {}, period: () => ({ size: BOX, lowX: 0, lowY: 0 }) }
  return region
}

function bornStar(region: Region, x: number, mass: number): number {
  const id = region.addBody({ kind: Kind.Dust, x, y: 50, mass })
  region.bodies.metal[region.bodies.indexOf(id)] = mass * METALS.solar
  ignite(region, region.bodies.indexOf(id), 'pairs')
  const record = recordOf(region, id) as SystemRecord
  region.component<SystemRecord>(SYSTEM_COMPONENT).set(id, { ...record, bornAt: region.time - FORMATION_MAX })
  return id
}

function stripMask(hostX: number, passerX: number): number {
  let seed = 1
  while (systemOfStar(seed, 1).planets.length < 2) {
    seed++
  }
  const saved = STRIP.scale
  Object.assign(STRIP, { scale: 10 })
  try {
    const region = boxRegion(seed)
    const host = bornStar(region, hostX, 12)
    region.addBody({ kind: Kind.Star, x: passerX, y: 50, mass: 0.125 })
    for (let s = 0; s < TICK_STEPS; s++) {
      region.step()
    }
    return recordOf(region, host)?.mask ?? -1
  } finally {
    Object.assign(STRIP, { scale: saved })
  }
}

describe('seam-wrapped neighbour reads in the periodic box', () => {
  noWindHooks()

  test('a star passing across the box seam strips the same planets as the same pass inside the box', () => {
    const inside = stripMask(200, 201.5)
    expect(inside).toBeGreaterThan(0)
    expect(stripMask(0.75, BOX - 0.75)).toBe(inside)
  })

  test('a dying star with the dust cap full hands its envelope to dust across the seam', () => {
    const region = boxRegion(3)
    region.state<DustCapState>('dustCap', () => ({ cap: 0, maxCap: LIMITS.maxDust, collisions: 0 })).cap = 0
    const id = region.addBody({ kind: Kind.Star, x: 2, y: 50, mass: 30 })
    setFuel(region, id, 0.999)
    for (let k = 0; k < 8; k++) {
      region.addBody({ kind: Kind.Dust, x: BOX - 18, y: 46 + k, mass: 1 })
    }
    let died = false
    region.events.on('starDied', () => {
      died = true
    })
    for (let s = 0; s < 200 && !died; s++) {
      region.step()
    }
    expect(died).toBe(true)
    const ledger = envelopeLedgerOf(region)
    expect(ledger.zeroHeadroom).toBe(1)
    expect(ledger.deposited).toBeGreaterThan(10)
    expect(ledger.kept).toBe(0)
  })
})

import { describe, expect, test } from 'bun:test'
import { GAME_SIM, LIMITS } from '../src/config'
import { Region } from '../src/engine/region'
import { accretionFeature } from '../src/features/accretion'
import { attachPair, BINARY_COMPONENT, binariesFeature, type PairRecord } from '../src/features/binaries'
import { collisionsFeature } from '../src/features/collisions'
import { dustCapFeature, type DustCapState } from '../src/features/dustCap'
import { GALAXY_A_ID } from '../src/features/galaxyA'
import { bodyTotal, ledgerTotal, madeTotal, metalLedger, metalsFeature, type MetalChannel } from '../src/features/metals'
import { envelopeLedgerOf, stellarEvolutionFeature } from '../src/features/stellarEvolution'
import { setFuel } from '../src/features/stellarFuel'
import { Kind } from '../src/sim/bodies'

const LIMIT_SECONDS = 60
const STAR_Z = 0.01
const RING = 20
const RING_RADIUS = 55

interface Scene {
  cosmos: boolean
  a: boolean
  cap: number
  ring: boolean
}

function sceneRegion(scene: Scene): { region: Region; metalAtStart: () => number } {
  const region = new Region(7, GAME_SIM)
    .install(collisionsFeature)
    .install(dustCapFeature)
    .install(accretionFeature)
    .install(stellarEvolutionFeature)
    .install(binariesFeature)
    .install(metalsFeature)
  region.state<DustCapState>('dustCap', () => ({ cap: 0, maxCap: LIMITS.maxDust, collisions: 0 })).cap = scene.cap
  if (scene.cosmos) {
    region.cosmic = { hubble: () => 0, scale: () => 1, settle: () => {}, period: () => ({ size: 1e6, lowX: 0, lowY: 0 }) }
  }
  if (scene.a) {
    region.featureState[GALAXY_A_ID] = true
  }
  if (scene.ring) {
    for (let k = 0; k < RING; k++) {
      const angle = (k / RING) * Math.PI * 2
      region.addBody({ kind: Kind.Dust, x: RING_RADIUS * Math.cos(angle), y: RING_RADIUS * Math.sin(angle), mass: 1 })
    }
  }
  let start = 0
  return { region, metalAtStart: () => start || (start = bodyTotal(region)) }
}

function pairStar(region: Region, mass: number, regime: 'wide' | 'close', mA: number, mB: number, a0: number): number {
  const id = region.addBody({ kind: Kind.Star, x: 0, y: 0, vx: 0, vy: 0, mass })
  region.bodies.metal[region.bodies.indexOf(id)] = STAR_Z * mass
  attachPair(region, id, { regime, a0, e: 0, mA, mB })
  return id
}

function runUntil(region: Region, done: () => boolean): void {
  while (!done() && region.time < LIMIT_SECONDS) {
    region.step()
  }
  expect(done()).toBe(true)
  region.step()
}

function expectBalanced(region: Region, start: number, channel: MetalChannel | null): void {
  const ledger = metalLedger(region)
  if (channel !== null) {
    expect(ledger.made[channel]).toBeGreaterThan(0)
  }
  expect(Math.abs(bodyTotal(region) + ledgerTotal(region) - madeTotal(ledger) - start)).toBeLessThan(1e-12)
  expect(Math.abs(ledger.lost)).toBeLessThan(1e-12)
}

function pairSupernova(scene: Scene): { region: Region; start: number } {
  const { region, metalAtStart } = sceneRegion(scene)
  const id = pairStar(region, 90, 'wide', 70, 20, 100)
  setFuel(region, id, 0.995)
  const start = metalAtStart()
  let died = false
  region.events.on('starDied', (event) => {
    died ||= event.pair === true
  })
  runUntil(region, () => died)
  return { region, start }
}

describe('the metals tracer balances on every pair death path', () => {
  test('galaxy A pair supernova with the dust cap full: deposit and wind', () => {
    const { region, start } = pairSupernova({ cosmos: true, a: true, cap: 0, ring: true })
    expect(envelopeLedgerOf(region).deposited).toBeGreaterThan(1)
    expect(metalLedger(region).escaped).toBeGreaterThan(0)
    expectBalanced(region, start, 'cc')
  }, 60_000)

  test('legacy pair supernova with the dust cap full: the deposit stays on the pair body', () => {
    const { region, start } = pairSupernova({ cosmos: false, a: false, cap: 0, ring: true })
    expect(envelopeLedgerOf(region).deposited).toBeGreaterThan(1)
    expectBalanced(region, start, 'cc')
  }, 60_000)

  test('a pair supernova with nowhere to put its envelope owes it, and the drain later carries it out at the body Z', () => {
    const { region, start } = pairSupernova({ cosmos: true, a: false, cap: 0, ring: false })
    const owedAtDeath = region.component<PairRecord>(BINARY_COMPONENT).get(region.bodies.id[0])?.owed ?? 0
    expect(owedAtDeath).toBeGreaterThan(1)
    region.state<DustCapState>('dustCap', () => ({ cap: 0, maxCap: LIMITS.maxDust, collisions: 0 })).cap = 1000
    for (let i = 0; i < 300; i++) {
      region.step()
    }
    expect(region.component<PairRecord>(BINARY_COMPONENT).get(region.bodies.id[0])?.owed ?? 0).toBeLessThan(owedAtDeath)
    let gasMetal = 0
    for (let i = 0; i < region.bodies.count; i++) {
      if (region.bodies.kind[i] === Kind.Dust) {
        gasMetal += region.bodies.metal[i]
      }
    }
    expect(gasMetal).toBeGreaterThan(0)
    expectBalanced(region, start, null)
  }, 60_000)

  test('a pair white dwarf with the dust cap full', () => {
    const { region, metalAtStart } = sceneRegion({ cosmos: true, a: false, cap: 0, ring: true })
    const id = pairStar(region, 25, 'wide', 20, 5, 100)
    setFuel(region, id, 0.995)
    const start = metalAtStart()
    let died = false
    region.events.on('starDied', (event) => {
      died ||= event.pair === true
    })
    runUntil(region, () => died)
    expect(envelopeLedgerOf(region).deposited).toBeGreaterThan(1)
    expectBalanced(region, start, 'agb')
  }, 60_000)

  test('a galaxy A binary Type Ia', () => {
    const { region, metalAtStart } = sceneRegion({ cosmos: true, a: true, cap: 1000, ring: false })
    const id = pairStar(region, 8.5, 'close', 5.5, 3, 0.05)
    const record = region.component<PairRecord>(BINARY_COMPONENT).get(id)!
    record.deadA = true
    record.stage = 'accreting'
    record.core = 5.2
    setFuel(region, id, 0.1)
    const start = metalAtStart()
    let fired = false
    region.events.on('typeIa', () => {
      fired = true
    })
    runUntil(region, () => fired)
    expect(metalLedger(region).escaped).toBeGreaterThan(0)
    expectBalanced(region, start, 'ia')
  }, 60_000)
})

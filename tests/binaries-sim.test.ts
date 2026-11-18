import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { runProfile } from '../src/bench/profileRun'
import { GAME_SIM, LIMITS } from '../src/config'
import type { SimEvent } from '../src/engine/events'
import { Region } from '../src/engine/region'
import { accretionFeature } from '../src/features/accretion'
import { attachPair, BINARY_COMPONENT, binariesFeature, type PairRecord } from '../src/features/binaries'
import { collisionsFeature } from '../src/features/collisions'
import { dustCapFeature, type DustCapState } from '../src/features/dustCap'
import { binaryCounters } from '../src/features/starLedger'
import { stellarEvolutionFeature } from '../src/features/stellarEvolution'
import { setFuel } from '../src/features/stellarFuel'
import { Kind } from '../src/sim/bodies'
import { bodyStateHash } from '../src/sim/stateHash'
import { SimHost } from '../src/worker/simHost'
import { novaThreshold } from '../src/systems/binary'

const GOLDEN_HASH = '65551a9e8475d5b2'
const LONG = 60_000
const TICK_S = 0.5
const MDOT = 0.001

interface BaselineFixture {
  seed: number
  threads: number
  checkpoints: { simTime: number; bodies: number; hash: string }[]
}

function pairRecords(region: Region): [number, PairRecord][] {
  if (!region.hasComponent(BINARY_COMPONENT)) {
    return []
  }
  return region.component<PairRecord>(BINARY_COMPONENT).entries()
}

function massGap(region: Region): number {
  let worst = 0
  for (const [id, record] of pairRecords(region)) {
    const i = region.bodies.indexOf(id)
    if (i < 0) {
      throw new Error(`pair record ${id} has no body`)
    }
    worst = Math.max(worst, Math.abs(region.bodies.mass[i] - (record.mA + record.mB + record.owed)) / Math.max(1, region.bodies.mass[i]))
  }
  return worst
}

function handRegion(seed: number, dustCap = 1000): Region {
  const region = new Region(seed, GAME_SIM)
    .install(collisionsFeature)
    .install(dustCapFeature)
    .install(accretionFeature)
    .install(stellarEvolutionFeature)
    .install(binariesFeature)
  region.state<DustCapState>('dustCap', () => ({ cap: 0, maxCap: LIMITS.maxDust, collisions: 0 })).cap = dustCap
  return region
}

function stateOf(region: Region): string {
  return `${bodyStateHash(region.bodies)}|${JSON.stringify(region.component<PairRecord>(BINARY_COMPONENT).entries())}`
}

describe('binaries sim, switch on', () => {
  test('the mass invariant holds every step for 3000 steps', () => {
    const host = new SimHost({ seed: 2, threads: 0, binaries: true })
    host.handle({ type: 'command', command: { type: 'bang' } })
    const { region } = host
    let worst = 0
    let maxPairs = 0
    for (let s = 0; s < 3000; s++) {
      region.step()
      maxPairs = Math.max(maxPairs, pairRecords(region).length)
      worst = Math.max(worst, massGap(region))
      region.events.drain()
    }
    expect(maxPairs).toBeGreaterThan(0)
    expect(worst).toBeLessThan(1e-9)
  }, LONG)

  test('the feature draws nothing from region.rng before its first divergence from switch off', () => {
    const on = new SimHost({ seed: 2, threads: 0, binaries: true })
    const off = new SimHost({ seed: 2, threads: 0, binaries: false })
    on.handle({ type: 'command', command: { type: 'bang' } })
    off.handle({ type: 'command', command: { type: 'bang' } })
    let pairsBeforeDivergence = 0
    let diverged = false
    for (let s = 0; s < 3000 && !diverged; s++) {
      on.region.step()
      off.region.step()
      pairsBeforeDivergence = Math.max(pairsBeforeDivergence, pairRecords(on.region).length)
      expect(on.region.rng.getState()).toBe(off.region.rng.getState())
      diverged = bodyStateHash(on.region.bodies) !== bodyStateHash(off.region.bodies)
      on.region.events.drain()
      off.region.events.drain()
    }
    expect(pairsBeforeDivergence).toBeGreaterThan(0)
  }, LONG)

  test('a close pair goes through common envelope, accretion and a nova at the predicted tick', () => {
    const region = handRegion(5)
    const id = region.addBody({ kind: Kind.Star, x: 0, y: 0, vx: 0, vy: 0, mass: 15 })
    attachPair(region, id, { regime: 'close', a0: 0.05, e: 0, mA: 12, mB: 3 })
    setFuel(region, id, 0.95)
    const rngStart = region.rng.getState()
    const deaths: Extract<SimEvent, { type: 'starDied' }>[] = []
    const novae: Extract<SimEvent, { type: 'nova' }>[] = []
    region.events.on('starDied', (event) => deaths.push(event))
    region.events.on('nova', (event) => novae.push(event))
    while (novae.length === 0 && region.time < 2000) {
      region.step()
    }
    const counters = binaryCounters(region)
    expect(counters.commonEnvelopes).toBe(1)
    expect(counters.accretionStarts).toBe(1)
    expect(novae.length).toBe(1)
    const pairDeath = deaths.find((event) => event.pair === true)
    expect(pairDeath?.end).toBe('whiteDwarf')
    const threshold = novaThreshold(2.7)
    const ticks = Math.ceil(threshold / (MDOT * TICK_S))
    const predicted = (pairDeath?.time ?? NaN) + (ticks - 1) * TICK_S
    expect(Math.abs(novae[0].time - predicted)).toBeLessThanOrEqual(TICK_S + 1e-9)
    expect(region.rng.getState()).toBe(rngStart)
  }, LONG)

  test('a snapshot restored mid-life continues identically across a nova', () => {
    const region = handRegion(5)
    const id = region.addBody({ kind: Kind.Star, x: 0, y: 0, vx: 0, vy: 0, mass: 15 })
    attachPair(region, id, { regime: 'close', a0: 0.05, e: 0, mA: 12, mB: 3 })
    setFuel(region, id, 0.95)
    while (binaryCounters(region).novae === 0 && region.time < 2000) {
      region.step()
    }
    expect(binaryCounters(region).novae).toBeGreaterThan(0)
    const snapshot = structuredClone(region.snapshot())
    for (let s = 0; s < 600; s++) {
      region.step()
    }
    const restored = handRegion(5)
    restored.restore(snapshot)
    for (let s = 0; s < 600; s++) {
      restored.step()
    }
    expect(stateOf(restored)).toBe(stateOf(region))
    expect(binaryCounters(restored).novae).toBe(binaryCounters(region).novae)
    expect(binaryCounters(region).novae).toBeGreaterThan(0)
  }, LONG)

  test('a white dwarf core at the Chandrasekhar limit gives a Type Ia with no remnant and the companion alive', () => {
    const region = handRegion(7)
    const id = region.addBody({ kind: Kind.Star, x: 0, y: 0, vx: 0, vy: 0, mass: 8.5 })
    attachPair(region, id, { regime: 'close', a0: 0.05, e: 0, mA: 5.5, mB: 3 })
    const record = region.component<PairRecord>(BINARY_COMPONENT).get(id)
    if (record === undefined) {
      throw new Error('pair record missing')
    }
    record.deadA = true
    record.stage = 'accreting'
    record.core = 5.2
    setFuel(region, id, 0.1)
    const rngStart = region.rng.getState()
    const ia: Extract<SimEvent, { type: 'typeIa' }>[] = []
    region.events.on('typeIa', (event) => ia.push(event))
    while (ia.length === 0 && region.time < 10) {
      region.step()
    }
    expect(ia.length).toBe(1)
    expect(ia[0].core).toBe(5.2)
    const kinds = Array.from({ length: region.bodies.count }, (_, i) => region.bodies.kind[i])
    expect(kinds.includes(Kind.WhiteDwarf)).toBe(false)
    expect(kinds.filter((kind) => kind === Kind.Star).length).toBe(1)
    const star = region.bodies.indexOf(id)
    expect(star).toBeGreaterThanOrEqual(0)
    expect(region.bodies.kind[star]).toBe(Kind.Star)
    expect(region.bodies.mass[star]).toBeCloseTo(3, 9)
    expect(region.bodies.count).toBeGreaterThan(1)
    expect(region.rng.getState()).toBe(rngStart)
    expect(binaryCounters(region).typeIa).toBe(1)
  }, LONG)

  test('two runs with the switch on give the same hash', () => {
    const hashes = [0, 1].map(() => {
      const host = new SimHost({ seed: 2, threads: 0, binaries: true })
      host.handle({ type: 'command', command: { type: 'bang' } })
      while (host.region.steps < 900) {
        host.region.step()
        host.region.events.drain()
      }
      return bodyStateHash(host.region.bodies)
    })
    expect(hashes[0]).toBe(hashes[1])
  }, LONG)
})

describe('binaries sim, switch off', () => {
  test('the golden universe hash is unchanged', () => {
    const host = new SimHost({ seed: 2, threads: 0 })
    host.handle({ type: 'command', command: { type: 'bang' } })
    while (host.region.steps < 600) {
      host.region.step()
    }
    expect(bodyStateHash(host.region.bodies)).toBe(GOLDEN_HASH)
  }, LONG)

  test('the 60 s seed 2 fixture checkpoint is unchanged', () => {
    const fixture: BaselineFixture = JSON.parse(readFileSync(new URL('./fixtures/seed2-checkpoints.json', import.meta.url), 'utf8'))
    const run = runProfile({ seed: fixture.seed, duration: 60, runtime: 'test', checkpointS: 60, threads: fixture.threads })
    const expected = fixture.checkpoints.find((cp) => cp.simTime === 60)
    const [checkpoint] = run.checkpoints
    expect(expected).toBeDefined()
    expect(run.checkpoints.length).toBe(1)
    expect(checkpoint?.bodies).toBe(expected?.bodies ?? -1)
    expect(checkpoint?.hash).toBe(expected?.hash ?? '')
  }, LONG)
})

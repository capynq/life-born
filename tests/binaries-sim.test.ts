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
import { Kind, radiusFor } from '../src/sim/bodies'
import { bodyStateHash } from '../src/sim/stateHash'
import { SimHost } from '../src/worker/simHost'
import { novaThreshold } from '../src/systems/binary'

const GOLDEN_HASH = 'e003eb6200a067fe'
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

function totalMomentum(region: Region): [number, number] {
  const { bodies } = region
  let px = 0
  let py = 0
  for (let i = 0; i < bodies.count; i++) {
    px += bodies.mass[i] * bodies.vx[i]
    py += bodies.mass[i] * bodies.vy[i]
  }
  return [px, py]
}

function momentumAcross(region: Region, fired: () => boolean, limit: number): { before: [number, number]; after: [number, number] } {
  for (let s = 0; s < limit; s++) {
    const before = totalMomentum(region)
    region.step()
    if (fired()) {
      return { before, after: totalMomentum(region) }
    }
  }
  throw new Error('event did not fire')
}

function expectMomentumConserved(across: { before: [number, number]; after: [number, number] }): void {
  const scale = Math.hypot(...across.before)
  const drift = Math.hypot(across.after[0] - across.before[0], across.after[1] - across.before[1])
  expect(drift).toBeLessThanOrEqual(1e-9 * scale)
}

function owedOf(region: Region, id: number): number {
  return region.component<PairRecord>(BINARY_COMPONENT).get(id)?.owed ?? 0
}

function expectRadiusFresh(region: Region, id: number): void {
  const index = region.bodies.indexOf(id)
  expect(index).toBeGreaterThanOrEqual(0)
  expect(region.bodies.radius[index]).toBe(radiusFor(Kind.Star, region.bodies.mass[index]))
}

function blackHolePair(dustCap: number): { region: Region; id: number } {
  const region = handRegion(7, dustCap)
  region.physicsEnabled = true
  const id = region.addBody({ kind: Kind.Star, x: 0, y: 0, vx: 2, vy: 1, mass: 90 })
  attachPair(region, id, { regime: 'wide', a0: 100, e: 0, mA: 70, mB: 20 })
  setFuel(region, id, 0.995)
  return { region, id }
}

function typeIaPair(dustCap: number): { region: Region; id: number } {
  const region = handRegion(7, dustCap)
  region.physicsEnabled = true
  const id = region.addBody({ kind: Kind.Star, x: 0, y: 0, vx: 2, vy: 1, mass: 8.5 })
  attachPair(region, id, { regime: 'close', a0: 0.05, e: 0, mA: 5.5, mB: 3 })
  const record = region.component<PairRecord>(BINARY_COMPONENT).get(id)
  if (record === undefined) {
    throw new Error('pair record missing')
  }
  record.deadA = true
  record.stage = 'accreting'
  record.core = 5.2
  setFuel(region, id, 0.1)
  return { region, id }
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
      expect(on.region.rng.getState()).toBe(off.region.rng.getState())
      on.region.step()
      off.region.step()
      pairsBeforeDivergence = Math.max(pairsBeforeDivergence, pairRecords(on.region).length)
      diverged = bodyStateHash(on.region.bodies) !== bodyStateHash(off.region.bodies)
      if (!diverged) {
        expect(on.region.rng.getState()).toBe(off.region.rng.getState())
      }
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

  test('a black-hole pair supernova leaves the survivor alone through the death tick and 5 s after', () => {
    const { region, id } = blackHolePair(0)
    const captures: unknown[] = []
    const breaks: Extract<SimEvent, { type: 'starDied' }>[] = []
    region.events.on('blackHoleCapture', (event) => captures.push(event))
    region.events.on('starDied', (event) => {
      if (event.pair === true) {
        breaks.push(event)
      }
    })
    while (breaks.length === 0 && region.time < 60) {
      region.step()
    }
    expect(breaks[0]?.end).toBe('blackHole')
    for (let s = 0; s < 150; s++) {
      region.step()
    }
    expect(captures.length).toBe(0)
    const survivor = region.bodies.indexOf(id)
    expect(survivor).toBeGreaterThanOrEqual(0)
    expect(region.bodies.kind[survivor]).toBe(Kind.Star)
  }, LONG)

  test('a pair supernova conserves total momentum with owed = 0', () => {
    const { region, id } = blackHolePair(1000)
    let fired = 0
    region.events.on('starDied', (event) => {
      if (event.pair === true) {
        fired++
      }
    })
    const across = momentumAcross(region, () => fired > 0, 4000)
    expect(owedOf(region, id)).toBeLessThan(1e-9)
    expectMomentumConserved(across)
  }, LONG)

  test('a pair supernova conserves total momentum with owed > 0', () => {
    const { region, id } = blackHolePair(2)
    let fired = 0
    region.events.on('starDied', (event) => {
      if (event.pair === true) {
        fired++
      }
    })
    const across = momentumAcross(region, () => fired > 0, 4000)
    expect(owedOf(region, id)).toBeGreaterThan(1)
    expectMomentumConserved(across)
  }, LONG)

  test('a Type Ia conserves total momentum with owed = 0', () => {
    const { region, id } = typeIaPair(1000)
    let fired = 0
    region.events.on('typeIa', () => {
      fired++
    })
    const across = momentumAcross(region, () => fired > 0, 2000)
    expect(owedOf(region, id)).toBeLessThan(1e-9)
    expectMomentumConserved(across)
  }, LONG)

  test('a Type Ia conserves total momentum with owed > 0', () => {
    const { region, id } = typeIaPair(2)
    let fired = 0
    region.events.on('typeIa', () => {
      fired++
    })
    const across = momentumAcross(region, () => fired > 0, 2000)
    expect(owedOf(region, id)).toBeGreaterThan(1)
    expectMomentumConserved(across)
  }, LONG)

  test('the survivor radius is fresh after a pair supernova', () => {
    const { region, id } = blackHolePair(1000)
    let fired = 0
    region.events.on('starDied', (event) => {
      if (event.pair === true) {
        fired++
      }
    })
    momentumAcross(region, () => fired > 0, 4000)
    expectRadiusFresh(region, id)
  }, LONG)

  test('the survivor radius is fresh after a Type Ia', () => {
    const { region, id } = typeIaPair(1000)
    let fired = 0
    region.events.on('typeIa', () => {
      fired++
    })
    momentumAcross(region, () => fired > 0, 2000)
    expectRadiusFresh(region, id)
  }, LONG)

  test('the survivor radius is fresh after a white-dwarf death', () => {
    const region = handRegion(5)
    const id = region.addBody({ kind: Kind.Star, x: 0, y: 0, vx: 0, vy: 0, mass: 15 })
    attachPair(region, id, { regime: 'close', a0: 0.05, e: 0, mA: 12, mB: 3 })
    setFuel(region, id, 0.95)
    let whiteDwarfDeaths = 0
    region.events.on('starDied', (event) => {
      if (event.pair === true && event.end === 'whiteDwarf') {
        whiteDwarfDeaths++
      }
    })
    while (whiteDwarfDeaths === 0 && region.time < 200) {
      region.step()
    }
    expect(whiteDwarfDeaths).toBe(1)
    expectRadiusFresh(region, id)
  }, LONG)

  test('the survivor radius is fresh after an owed drain', () => {
    const { region, id } = blackHolePair(2)
    let fired = 0
    region.events.on('starDied', (event) => {
      if (event.pair === true) {
        fired++
      }
    })
    momentumAcross(region, () => fired > 0, 4000)
    const owedBefore = owedOf(region, id)
    expect(owedBefore).toBeGreaterThan(1)
    region.state<DustCapState>('dustCap', () => ({ cap: 0, maxCap: LIMITS.maxDust, collisions: 0 })).cap = 1000
    for (let s = 0; s < 200 && owedOf(region, id) > 0; s++) {
      region.step()
    }
    expect(owedOf(region, id)).toBe(0)
    expectRadiusFresh(region, id)
    expect(region.bodies.mass[region.bodies.indexOf(id)]).toBeCloseTo(20, 9)
  }, LONG)
})

describe('binaries sim, switch off', () => {
  test('the pre-flip golden universe hash holds with the cap and birth mass switched off', () => {
    const host = new SimHost({ seed: 2, threads: 0, cosmos: false, smbh: false, keepBirthMass: false, binaries: false, envelopeEscapes: false })
    host.handle({ type: 'command', command: { type: 'bang' } })
    while (host.region.steps < 600) {
      host.region.step()
    }
    expect(bodyStateHash(host.region.bodies)).toBe(GOLDEN_HASH)
  }, LONG)

  test('the 60 s seed 2 fixture checkpoint (default universe, binaries on) is unchanged', () => {
    const fixture: BaselineFixture = JSON.parse(readFileSync(new URL('./fixtures/seed2-checkpoints.json', import.meta.url), 'utf8'))
    const run = runProfile({ seed: fixture.seed, duration: 60, runtime: 'test', checkpointS: 60, threads: fixture.threads, cosmos: false })
    const expected = fixture.checkpoints.find((cp) => cp.simTime === 60)
    const [checkpoint] = run.checkpoints
    expect(expected).toBeDefined()
    expect(run.checkpoints.length).toBe(1)
    expect(checkpoint?.bodies).toBe(expected?.bodies ?? -1)
    expect(checkpoint?.hash).toBe(expected?.hash ?? '')
  }, LONG)
})

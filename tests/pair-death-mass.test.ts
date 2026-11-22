import { describe, expect, test } from 'bun:test'
import { GAME_SIM, LIMITS } from '../src/config'
import { Region } from '../src/engine/region'
import { accretionFeature } from '../src/features/accretion'
import { attachPair, binariesFeature } from '../src/features/binaries'
import { collisionsFeature } from '../src/features/collisions'
import { dustCapFeature, type DustCapState } from '../src/features/dustCap'
import { envelopeLedgerOf, stellarEvolutionFeature } from '../src/features/stellarEvolution'
import { setFuel } from '../src/features/stellarFuel'
import { Kind } from '../src/sim/bodies'
import { remnantLedger } from '../src/features/remnantLimits'

const RING = 20
const RING_RADIUS = 55
const RING_GRAIN = 1
const LIMIT_SECONDS = 60

function fullCapPair(mA: number, mB: number): { region: Region; total: () => number; died: () => boolean } {
  const region = new Region(7, GAME_SIM)
    .install(collisionsFeature)
    .install(dustCapFeature)
    .install(accretionFeature)
    .install(stellarEvolutionFeature)
    .install(binariesFeature)
  region.state<DustCapState>('dustCap', () => ({ cap: 0, maxCap: LIMITS.maxDust, collisions: 0 })).cap = 0
  region.cosmic = { hubble: () => 0, scale: () => 1, settle: () => {}, period: () => ({ size: 1e6, lowX: 0, lowY: 0 }) }
  const id = region.addBody({ kind: Kind.Star, x: 0, y: 0, vx: 0, vy: 0, mass: mA + mB })
  attachPair(region, id, { regime: 'wide', a0: 100, e: 0, mA, mB })
  setFuel(region, id, 0.995)
  for (let k = 0; k < RING; k++) {
    const angle = (k / RING) * Math.PI * 2
    region.addBody({ kind: Kind.Dust, x: RING_RADIUS * Math.cos(angle), y: RING_RADIUS * Math.sin(angle), mass: RING_GRAIN })
  }
  let dead = false
  region.events.on('starDied', (event) => {
    if (event.pair === true) {
      dead = true
    }
  })
  const total = (): number => {
    let m = 0
    for (let i = 0; i < region.bodies.count; i++) {
      m += region.bodies.mass[i]
    }
    return m
  }
  return { region, total, died: () => dead }
}

function runToPairDeath(scene: ReturnType<typeof fullCapPair>): void {
  while (!scene.died() && scene.region.time < LIMIT_SECONDS) {
    scene.region.step()
  }
  expect(scene.died()).toBe(true)
  scene.region.step()
}

describe('in the cosmos box, a pair death with the dust cap full conserves baryon mass', () => {
  test('a pair supernova deposits its envelope and the pair body loses it', () => {
    const scene = fullCapPair(70, 20)
    const before = scene.total()
    runToPairDeath(scene)
    const ledger = envelopeLedgerOf(scene.region)
    expect(ledger.zeroHeadroom).toBe(1)
    expect(ledger.deposited).toBeGreaterThan(10)
    expect(scene.total() + remnantLedger(scene.region).escaped).toBeCloseTo(before, 9)
  }, 60_000)

  test('a pair white dwarf deposits its envelope and the pair body loses it', () => {
    const scene = fullCapPair(20, 5)
    const before = scene.total()
    runToPairDeath(scene)
    const ledger = envelopeLedgerOf(scene.region)
    expect(ledger.zeroHeadroom).toBe(1)
    expect(ledger.deposited).toBeGreaterThan(5)
    expect(scene.total()).toBeCloseTo(before, 9)
  }, 60_000)
})

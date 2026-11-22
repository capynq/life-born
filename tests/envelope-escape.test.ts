import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { GAME_SIM, LIMITS, STELLAR } from '../src/config'
import { Region } from '../src/engine/region'
import { accretionFeature } from '../src/features/accretion'
import { collisionsFeature } from '../src/features/collisions'
import { dustCapFeature, type DustCapState } from '../src/features/dustCap'
import { envelopeLedgerOf, outcomeOf, stellarEvolutionFeature } from '../src/features/stellarEvolution'
import { setFuel } from '../src/features/stellarFuel'
import { Kind } from '../src/sim/bodies'
import { noWindHooks } from './mass-ledger'

interface Death {
  remnantId: number
  time: number
}

interface Scene {
  region: Region
  death: Death | undefined
}

const DEATH_LIMIT = 200
const SCENE_SECONDS = 30

function dyingStar(mass: number, vx = 0, vy = 0, capOverride?: number): Scene {
  const region = new Region(3, GAME_SIM)
    .install(collisionsFeature)
    .install(dustCapFeature)
    .install(accretionFeature)
    .install(stellarEvolutionFeature)
  region.state<DustCapState>('dustCap', () => ({ cap: 0, maxCap: LIMITS.maxDust, collisions: 0 })).cap = capOverride ?? 1000
  const id = region.addBody({ kind: Kind.Star, x: 0, y: 0, vx, vy, mass })
  setFuel(region, id, 0.999)
  const scene: Scene = { region, death: undefined }
  region.events.on('starDied', (event) => {
    scene.death = { remnantId: event.remnantId, time: region.time }
  })
  return scene
}

function momentum(region: Region): [number, number] {
  const { bodies } = region
  let px = 0
  let py = 0
  for (let i = 0; i < bodies.count; i++) {
    px += bodies.mass[i] * bodies.vx[i]
    py += bodies.mass[i] * bodies.vy[i]
  }
  return [px, py]
}

function runToDeath(scene: Scene): void {
  for (let s = 0; s < DEATH_LIMIT && scene.death === undefined; s++) {
    scene.region.step()
  }
  if (scene.death === undefined) {
    throw new Error('star did not die')
  }
}

function runFor(scene: Scene, seconds: number): void {
  const { region, death } = scene
  if (death === undefined) {
    throw new Error('star did not die')
  }
  while (region.time < death.time + seconds) {
    region.step()
  }
}

function envelopeOf(region: Region, remnantId: number): { mass: number; beyondFive: number } {
  const { bodies } = region
  const remnant = bodies.indexOf(remnantId)
  const reach = 5 * bodies.radius[remnant]
  let mass = 0
  let beyond = 0
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.kind[i] !== Kind.Dust) {
      continue
    }
    mass += bodies.mass[i]
    if (Math.hypot(bodies.x[i] - bodies.x[remnant], bodies.y[i] - bodies.y[remnant]) > reach) {
      beyond += bodies.mass[i]
    }
  }
  return { mass, beyondFive: mass === 0 ? 0 : beyond / mass }
}

describe('envelope escape', () => {
  noWindHooks()

  const original = STELLAR.envelopeEscapes
  beforeAll(() => {
    Object.assign(STELLAR, { envelopeEscapes: true })
  })
  afterAll(() => {
    Object.assign(STELLAR, { envelopeEscapes: original })
  })

  test.each([
    ['white dwarf', 30],
    ['neutron star', 40],
  ])('a dying star leaving a %s keeps its remnant mass and sheds its envelope', (_label, mass) => {
    const scene = dyingStar(mass)
    runToDeath(scene)
    const death = scene.death
    if (death === undefined) {
      throw new Error('no death')
    }
    runFor(scene, SCENE_SECONDS)
    const { region } = scene
    const remnant = region.bodies.indexOf(death.remnantId)
    const assigned = outcomeOf(mass).remnantMass
    expect(Math.abs(region.bodies.mass[remnant] - assigned) / assigned).toBeLessThanOrEqual(0.1)
    const envelope = envelopeOf(region, death.remnantId)
    expect(envelope.beyondFive).toBeGreaterThanOrEqual(0.9)
  })

  test('mass and momentum are conserved through the death', () => {
    const mass = 30
    const vx = 0.5
    const vy = -0.25
    const scene = dyingStar(mass, vx, vy)
    runToDeath(scene)
    const { region } = scene
    let total = 0
    for (let i = 0; i < region.bodies.count; i++) {
      total += region.bodies.mass[i]
    }
    expect(total).toBeCloseTo(mass, 9)
    const [px, py] = momentum(region)
    expect(px).toBeCloseTo(mass * vx, 9)
    expect(py).toBeCloseTo(mass * vy, 9)
  })

  test('a full dust cap hands the envelope to the nearest dust, conserving mass and momentum', () => {
    const mass = 30
    const vx = 0.5
    const vy = -0.25
    const scene = dyingStar(mass, vx, vy, 0)
    const { region } = scene
    const dustAt = 20
    for (let k = 0; k < 20; k++) {
      const angle = (k / 20) * Math.PI * 2
      region.addBody({ kind: Kind.Dust, x: dustAt * Math.cos(angle), y: dustAt * Math.sin(angle), mass: 1 })
    }
    const dustBefore = totalMassOf(region, Kind.Dust)
    expect(dustBefore).toBeCloseTo(20, 9)
    runToDeath(scene)
    const death = scene.death
    if (death === undefined) {
      throw new Error('no death')
    }
    runFor(scene, SCENE_SECONDS)
    const assigned = outcomeOf(mass).remnantMass
    const remnant = region.bodies.indexOf(death.remnantId)
    expect(Math.abs(region.bodies.mass[remnant] - assigned) / assigned).toBeLessThanOrEqual(0.1)
    const ledger = envelopeLedgerOf(region)
    expect(ledger.zeroHeadroom).toBe(1)
    expect(ledger.deposited).toBeCloseTo(mass - assigned, 6)
    expect(totalMassOf(region)).toBeCloseTo(mass + dustBefore, 6)
    const [px, py] = momentum(region)
    expect(px).toBeCloseTo(mass * vx, 6)
    expect(py).toBeCloseTo(mass * vy, 6)
  })
})

function totalMassOf(region: Region, kind?: number): number {
  let total = 0
  for (let i = 0; i < region.bodies.count; i++) {
    if (kind === undefined || region.bodies.kind[i] === kind) {
      total += region.bodies.mass[i]
    }
  }
  return total
}

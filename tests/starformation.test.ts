import { afterEach, beforeEach, describe, expect, test, afterAll, beforeAll } from 'bun:test'
import { pinLegacyKnobs } from './legacy-knobs'
import { BANG, COOLING, COSMIC, GAME_SIM, INFLOW, LIMITS, STAR_FORMATION } from '../src/config'
import { Region } from '../src/engine/region'
import { accretionFeature } from '../src/features/accretion'
import { bangEpoch } from '../src/features/bang'
import { collisionsFeature } from '../src/features/collisions'
import { coolingFeature } from '../src/features/cooling'
import { dustCap, dustCapFeature, dustCount, type DustCapState } from '../src/features/dustCap'
import { starFormationFeature } from '../src/features/starFormation'
import { Bodies, Kind } from '../src/sim/bodies'
import { pairsWithin } from '../src/sim/neighbors'
import { Rng } from '../src/sim/rng'
import { createGameRegion } from '../src/worker/simHost'

const LONG_RUN_TIMEOUT_MS = 600000

function discPoint(rng: Rng, radius: number): [number, number] {
  let x = 0
  let y = 0
  do {
    x = rng.range(-radius, radius)
    y = rng.range(-radius, radius)
  } while (x * x + y * y > radius * radius)
  return [x, y]
}

function dispersion(b: Bodies): number {
  let mass = 0
  let mvx = 0
  let mvy = 0
  for (let i = 0; i < b.count; i++) {
    mass += b.mass[i]
    mvx += b.mass[i] * b.vx[i]
    mvy += b.mass[i] * b.vy[i]
  }
  const cx = mvx / mass
  const cy = mvy / mass
  let sum = 0
  for (let i = 0; i < b.count; i++) {
    const dx = b.vx[i] - cx
    const dy = b.vy[i] - cy
    sum += b.mass[i] * (dx * dx + dy * dy)
  }
  return Math.sqrt(sum / mass)
}

function countKind(region: Region, kind: number): number {
  const { bodies } = region
  let n = 0
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.kind[i] === kind) {
      n++
    }
  }
  return n
}

let unpinLegacy: () => void = () => {}
beforeAll(() => {
  unpinLegacy = pinLegacyKnobs()
})
afterAll(() => {
  unpinLegacy()
})

describe('fresh no-stick window', () => {
  test('fresh slow dust pairs bounce without merging, settled pairs merge', () => {
    const fresh = new Region(1).install(collisionsFeature).install(dustCapFeature).install(accretionFeature)
    fresh.addBody({ kind: Kind.Dust, x: 0, y: 0, vx: 0.3, vy: 0.1, mass: 3 })
    fresh.addBody({ kind: Kind.Dust, x: 1, y: 0, vx: 0.2, vy: -0.05, mass: 3 })
    fresh.step()
    expect(fresh.bodies.count).toBe(2)

    const settled = new Region(1).install(collisionsFeature).install(dustCapFeature).install(accretionFeature)
    settled.addBody({ kind: Kind.Dust, x: 0, y: 0, vx: 0.3, vy: 0.1, mass: 3 })
    settled.addBody({ kind: Kind.Dust, x: 1, y: 0, vx: 0.2, vy: -0.05, mass: 3 })
    settled.bodies.age[0] = 5
    settled.bodies.age[1] = 5
    settled.step()
    expect(settled.bodies.count).toBe(1)
  })
})

describe('ejecta persistence', () => {
  test('fresh star-collision ejecta disperses without a re-accretion cascade', () => {
    const region = new Region(5, GAME_SIM)
      .install(collisionsFeature)
      .install(dustCapFeature)
      .install(accretionFeature)
      .install(coolingFeature)
      .install(starFormationFeature)
    region.state<DustCapState>('dustCap', () => ({ cap: 0, maxCap: LIMITS.maxDust, collisions: 0 })).cap = 400
    region.addBody({ kind: Kind.Star, x: 0, y: 0, vx: 1, vy: 0, mass: 20 })
    region.addBody({ kind: Kind.Star, x: 3, y: 0, vx: -1, vy: 0, mass: 25 })
    for (let s = 0; s < 60; s++) {
      region.step()
    }
    expect(dustCount(region)).toBeGreaterThanOrEqual(100)
    expect(dustCap(region)).toBeLessThanOrEqual(600)
  })
})

describe('pairsWithin', () => {
  test('matches a brute-force sorted pair list for 700 random bodies', () => {
    const rng = new Rng(4)
    const b = new Bodies()
    for (let k = 0; k < 700; k++) {
      b.add({ kind: Kind.Dust, x: rng.range(-200, 200), y: rng.range(-200, 200), mass: 1 })
    }
    const distance = 15
    const expected: number[] = []
    for (let i = 0; i < b.count; i++) {
      for (let j = i + 1; j < b.count; j++) {
        if (Math.hypot(b.x[j] - b.x[i], b.y[j] - b.y[i]) < distance) {
          expected.push(i, j)
        }
      }
    }
    expect(expected.length).toBeGreaterThan(0)
    expect(Array.from(pairsWithin(b, () => true, distance))).toEqual(expected)
  })
})

describe('gas cooling', () => {
  let savedMinDark = 0
  beforeEach(() => {
    savedMinDark = COOLING.minDarkMass
    Object.assign(COOLING, { minDarkMass: 0 })
  })
  afterEach(() => {
    Object.assign(COOLING, { minDarkMass: savedMinDark })
  })

  test('cooling conserves momentum and shrinks the velocity dispersion', () => {
    const region = new Region(11, { G: 0, dt: 1 / 30, softening: 4 }).install(coolingFeature)
    const rng = new Rng(11)
    for (let k = 0; k < 50; k++) {
      const [x, y] = discPoint(rng, 15)
      const id = region.addBody({ kind: Kind.Dust, x, y, vx: rng.gaussian() * 5, vy: rng.gaussian() * 5, mass: 2.5 })
      region.bodies.age[region.bodies.indexOf(id)] = 5
    }
    const b = region.bodies
    const before = b.momentum()
    const sigmaBefore = dispersion(b)
    let scale = 0
    for (let i = 0; i < b.count; i++) {
      scale += b.mass[i] * Math.hypot(b.vx[i], b.vy[i])
    }
    for (let s = 0; s < 90; s++) {
      region.step()
    }
    const after = b.momentum()
    expect(Math.hypot(after.px - before.px, after.py - before.py)).toBeLessThanOrEqual(1e-9 * scale)
    expect(dispersion(b)).toBeLessThan(0.7 * sigmaBefore)
  })
})

describe('star formation', () => {
  let savedMinDark = 0
  beforeEach(() => {
    savedMinDark = STAR_FORMATION.minDarkMass
    Object.assign(STAR_FORMATION, { minDarkMass: 0 })
  })
  afterEach(() => {
    Object.assign(STAR_FORMATION, { minDarkMass: savedMinDark })
  })

  function denseRegion(sigma: number): Region {
    const region = new Region(21, { G: 0, dt: 1 / 30, softening: 4 }).install(starFormationFeature)
    const rng = new Rng(21)
    for (let k = 0; k < 40; k++) {
      const [x, y] = discPoint(rng, 12)
      const id = region.addBody({
        kind: Kind.Dust,
        x,
        y,
        vx: rng.gaussian() * sigma,
        vy: rng.gaussian() * sigma,
        mass: 2.5,
      })
      region.bodies.age[region.bodies.indexOf(id)] = 5
    }
    return region
  }

  test('a cold dense clump turns many dust parcels into stars, one starBorn per star', () => {
    const region = denseRegion(0)
    for (let s = 0; s < 300; s++) {
      region.step()
    }
    const stars = countKind(region, Kind.Star)
    expect(stars).toBeGreaterThanOrEqual(5)
    const born = region.events.drain().filter((e) => e.type === 'starBorn')
    expect(born).toHaveLength(stars)
  })

  test('a hot clump forms no stars', () => {
    const region = denseRegion(20)
    for (let s = 0; s < 300; s++) {
      region.step()
    }
    expect(countKind(region, Kind.Star)).toBe(0)
  })
})

describe('cosmic inflow', () => {
  test('inflow keeps dust under the cap and adds exactly the spawned mass', () => {
    const region = createGameRegion(3, { cosmos: false })
    region.enqueue({ type: 'bang' })
    let steps = 0
    while (bangEpoch(region) !== 'cosmos' && steps < 200) {
      region.step()
      steps++
    }
    for (let s = 0; s < 900; s++) {
      region.step()
      if (s % 30 === 0) {
        expect(dustCount(region)).toBeLessThanOrEqual(dustCap(region))
      }
    }
    const inflow = region.featureState.inflow as { inflowMass: number; angles: number[] | null }
    expect(inflow.inflowMass).toBeGreaterThan(0)
    expect(inflow.angles).toHaveLength(INFLOW.filaments)
    const initialMass = COSMIC.dmCount * COSMIC.dmMass + BANG.initialDust * COSMIC.gasMass
    expect(Math.abs(region.bodies.totalMass() - (initialMass + inflow.inflowMass)) / initialMass).toBeLessThan(1e-6)
  }, LONG_RUN_TIMEOUT_MS)
})

describe('determinism', () => {
  test('two identically seeded game regions stay bit-identical with identical events', () => {
    const run = (): Region => {
      const region = createGameRegion(8)
      region.enqueue({ type: 'bang' })
      for (let s = 0; s < 900; s++) {
        region.step()
      }
      return region
    }
    const a = run()
    const b = run()
    expect(a.bodies.count).toBe(b.bodies.count)
    for (let i = 0; i < a.bodies.count; i++) {
      expect(a.bodies.x[i] === b.bodies.x[i]).toBe(true)
      expect(a.bodies.y[i] === b.bodies.y[i]).toBe(true)
    }
    expect(a.events.drain()).toEqual(b.events.drain())
  }, LONG_RUN_TIMEOUT_MS)
})

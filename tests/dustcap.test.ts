import { afterEach, beforeEach, describe, expect, test, afterAll, beforeAll } from 'bun:test'
import { pinLegacyKnobs } from './legacy-knobs'
import { ACCRETION, COSMOS, DUST_CAP, GAME_SIM, LIMITS } from '../src/config'
import { Region } from '../src/engine/region'
import { accretionFeature } from '../src/features/accretion'
import { collisionsFeature } from '../src/features/collisions'
import {
  bodyRoom,
  dustCap,
  dustCapFeature,
  dustCount,
  emitEjecta,
  growCap,
  headroom,
  type DustCapState,
} from '../src/features/dustCap'
import { Kind } from '../src/sim/bodies'
import { Camera } from '../src/render/camera'
import { Effects } from '../src/render/effects'
import { Framebuffer } from '../src/render/framebuffer'
import { C } from '../src/render/palette'
import type { FrameData } from '../src/worker/protocol'
import { SimHost } from '../src/worker/simHost'
import { noWindHooks } from './mass-ledger'

const FRAME_MS = 1000 / 60
const EJECTA_SPEED = DUST_CAP.ejectaSpeed

function makeRegion(seed = 5): Region {
  return new Region(seed, GAME_SIM)
    .install(collisionsFeature)
    .install(dustCapFeature)
    .install(accretionFeature)
}

function setCap(region: Region, cap: number): void {
  region.state<DustCapState>('dustCap', () => ({ cap: 0, maxCap: LIMITS.maxDust, collisions: 0 })).cap = cap
}

function addDust(region: Region, count: number): void {
  for (let i = 0; i < count; i++) {
    region.addBody({ kind: Kind.Dust, x: i * 100, y: 500, mass: 1 })
  }
}

function addStars(region: Region, massA: number, massB: number): void {
  region.addBody({ kind: Kind.Star, x: 0, y: 0, vx: 1, vy: 0, mass: massA })
  region.addBody({ kind: Kind.Star, x: 3, y: 0, vx: -1, vy: 0, mass: massB })
}

function starsColliding(region: Region): void {
  region.step()
}

let unpinLegacy: () => void = () => {}
beforeAll(() => {
  unpinLegacy = pinLegacyKnobs()
})
afterAll(() => {
  unpinLegacy()
})

describe('dust cap ejecta', () => {
  test('emitEjecta emits symmetric fine pairs that fit the headroom and conserve mass and momentum', () => {
    const region = makeRegion()
    setCap(region, 100)
    addDust(region, 10)
    const existing = region.bodies.count
    const result = emitEjecta(region, 0, 0, 3, -1, 30, EJECTA_SPEED)
    const { bodies } = region

    expect(result.emitted % 2).toBe(0)
    expect(result.emitted).toBeLessThanOrEqual(90)
    expect(bodies.count - existing).toBe(result.emitted)

    const m = bodies.mass[existing]
    let px = 0
    let py = 0
    for (let i = existing; i < bodies.count; i++) {
      expect(bodies.mass[i]).toBeGreaterThanOrEqual(DUST_CAP.ejectaMinMass - 1e-12)
      expect(bodies.mass[i]).toBeLessThanOrEqual(DUST_CAP.ejectaMaxMass + 1e-12)
      expect(Math.abs(bodies.mass[i] - m)).toBeLessThan(1e-12)
      px += bodies.mass[i] * bodies.vx[i]
      py += bodies.mass[i] * bodies.vy[i]
    }

    expect(Math.abs(result.emitted * m + result.remnantMass - 30)).toBeLessThan(1e-9)
    expect(Math.abs(px - result.emitted * m * 3)).toBeLessThan(1e-9)
    expect(Math.abs(py - result.emitted * m * -1)).toBeLessThan(1e-9)
  })

  test('headroom clamps the emission', () => {
    const region = makeRegion()
    setCap(region, 20)
    addDust(region, 18)
    expect(headroom(region)).toBe(2)
    const result = emitEjecta(region, 0, 0, 0, 0, 30, EJECTA_SPEED)
    expect(result.emitted).toBeLessThanOrEqual(2)
    expect(result.remnantMass).toBeGreaterThanOrEqual(30 - 2 * 2 - 1e-9)
  })

  test('the box keeps a margin of bodies free under the cap, the legacy universe does not', () => {
    const region = makeRegion()
    addDust(region, 10)
    expect(bodyRoom(region)).toBe(LIMITS.maxBodies - 10)
    region.cosmic = { hubble: () => 0, scale: () => 1, settle: () => {}, period: () => ({ size: 1e6, lowX: 0, lowY: 0 }) }
    expect(bodyRoom(region)).toBe(LIMITS.maxBodies - 10 - COSMOS.bodyMargin)
    expect(COSMOS.bodyMargin).toBeGreaterThanOrEqual(50)
  })

  test('zero headroom leaves the whole mass in the remnant', () => {
    const region = makeRegion()
    setCap(region, 18)
    addDust(region, 18)
    const result = emitEjecta(region, 0, 0, 0, 0, 30, EJECTA_SPEED)
    expect(result.emitted).toBe(0)
    expect(result.remnantMass).toBe(30)
    expect(dustCount(region)).toBe(18)
  })

  test('growCap multiplies by the growth factor up to the hard maximum and emits once per change', () => {
    const region = makeRegion()
    setCap(region, 400)
    const caps: number[] = []
    for (let k = 0; k < 25; k++) {
      growCap(region)
      caps.push(dustCap(region))
    }
    expect(caps).toEqual([
      408, 417, 426, 435, 444, 453, 463, 473, 483, 493, 503, 514, 525, 536, 547, 558, 570, 582, 594, 606, 619, 632, 645, 658, 672,
    ])
    setCap(region, 2490)
    growCap(region)
    expect(dustCap(region)).toBe(2500)
    growCap(region)
    expect(dustCap(region)).toBe(2500)
    const grew = region.events.drain().flatMap((e) => (e.type === 'capGrew' ? [e] : []))
    expect(grew.map((e) => [e.cap, e.previous])).toEqual([[408, 400], [417, 408], [426, 417], [435, 426], [444, 435], [453, 444], [463, 453], [473, 463], [483, 473], [493, 483], [503, 493], [514, 503], [525, 514], [536, 525], [547, 536], [558, 547], [570, 558], [582, 570], [594, 582], [606, 594], [619, 606], [632, 619], [645, 632], [658, 645], [672, 658], [2500, 2490]])
  })
})

describe('star-star collisions', () => {
  noWindHooks()

  let savedHitScale = 1
  beforeEach(() => {
    savedHitScale = ACCRETION.starHitScale
    Object.assign(ACCRETION, { starHitScale: 1 })
  })
  afterEach(() => {
    Object.assign(ACCRETION, { starHitScale: savedHitScale })
  })

  test('two stars burst into fine ejecta with mass, momentum and cap growth conserved', () => {
    const region = makeRegion()
    setCap(region, 400)
    addStars(region, 20, 25)
    const before = region.bodies.momentum()
    starsColliding(region)
    const { bodies } = region

    let stars = 0
    for (let i = 0; i < bodies.count; i++) {
      if (bodies.kind[i] === Kind.Star) {
        stars++
      }
    }
    expect(stars).toBe(0)
    expect(Math.abs(bodies.totalMass() - 45)).toBeLessThan(1e-9)
    const after = bodies.momentum()
    expect(Math.hypot(after.px - before.px, after.py - before.py)).toBeLessThanOrEqual(1e-9 * (20 + 25))
    expect(dustCap(region)).toBe(408)

    const events = region.events.drain()
    expect(events.filter((e) => e.type === 'starCollision')).toHaveLength(1)
    expect(events.filter((e) => e.type === 'capGrew')).toHaveLength(1)
  })

  test('a collision above the black-hole mass leaves a black hole with conserved mass and momentum', () => {
    const region = makeRegion()
    setCap(region, 400)
    addStars(region, 90, 80)
    const before = region.bodies.momentum()
    starsColliding(region)
    const { bodies } = region

    const holes: number[] = []
    for (let i = 0; i < bodies.count; i++) {
      if (bodies.kind[i] === Kind.BlackHole) {
        holes.push(i)
      }
    }
    expect(holes).toHaveLength(1)
    expect(bodies.mass[holes[0]]).toBeGreaterThanOrEqual(85 - 1e-9)
    expect(Math.abs(bodies.totalMass() - 170)).toBeLessThan(1e-9)
    const after = bodies.momentum()
    expect(Math.hypot(after.px - before.px, after.py - before.py)).toBeLessThanOrEqual(1e-9 * 170)
  })

  test('two identical regions produce identical bodies and events', () => {
    const run = (): Region => {
      const region = makeRegion()
      setCap(region, 400)
      addStars(region, 90, 80)
      starsColliding(region)
      return region
    }
    const a = run()
    const b = run()
    expect(a.bodies.count).toBe(b.bodies.count)
    for (let i = 0; i < a.bodies.count; i++) {
      expect(a.bodies.x[i] === b.bodies.x[i]).toBe(true)
      expect(a.bodies.y[i] === b.bodies.y[i]).toBe(true)
      expect(a.bodies.vx[i] === b.bodies.vx[i]).toBe(true)
      expect(a.bodies.vy[i] === b.bodies.vy[i]).toBe(true)
      expect(a.bodies.mass[i] === b.bodies.mass[i]).toBe(true)
    }
    expect(a.events.drain()).toEqual(b.events.drain())
  })
})

describe('nebula and frame output', () => {
  test('a nebula effect stays in the palette and paints a visible cloud', () => {
    const fb = new Framebuffer(200, 200)
    const camera = new Camera()
    camera.setView(200, 200)
    const effects = new Effects()
    effects.add({ kind: 'nebula', x: 0, y: 0, born: 0, duration: 60, radius: 80, ramp: 'magenta', seed: 9 })
    effects.draw(fb, camera, 0)
    let max = 0
    let lit = 0
    for (let i = 0; i < fb.pixels.length; i++) {
      max = Math.max(max, fb.pixels[i])
      if (fb.pixels[i] !== C.void) {
        lit++
      }
    }
    expect(max).toBeLessThan(49)
    expect(lit).toBeGreaterThanOrEqual(30)
  })

  test('the worker frame reports the cap right after the big bang', () => {
    const host = new SimHost({ seed: 1, budgetMs: Infinity })
    host.speed = 1
    host.handle({ type: 'command', command: { type: 'bang' } })
    let frame: FrameData | null = null
    for (let t = 0; t < 10; t++) {
      frame = host.tick(FRAME_MS).frame
    }
    expect(frame?.dustCap).toBe(dustCap(host.region))
    expect(frame?.dustCap).toBeGreaterThan(0)
  })
})

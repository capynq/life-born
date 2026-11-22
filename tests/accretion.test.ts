import { describe, expect, test, afterAll, beforeAll } from 'bun:test'
import { pinLegacyKnobs } from './legacy-knobs'
import { SIM } from '../src/config'
import { Region } from '../src/engine/region'
import { accretionFeature } from '../src/features/accretion'
import { collisionsFeature } from '../src/features/collisions'
import { dustCapFeature } from '../src/features/dustCap'
import { bangFeature, haloFeature } from './legacy-bang'
import { Bodies, Kind, radiusFor } from '../src/sim/bodies'
import { dampRelativeVelocity, mergeInto } from '../src/sim/merge'
import { Rng } from '../src/sim/rng'
import { SpatialHash } from '../src/sim/spatialHash'

function pairRegion(): Region {
  return new Region(1).install(collisionsFeature).install(dustCapFeature).install(accretionFeature)
}

function fullRegion(seed: number): Region {
  return new Region(seed, SIM)
    .install(haloFeature())
    .install(bangFeature)
    .install(collisionsFeature)
    .install(dustCapFeature)
    .install(accretionFeature)
}

let unpinLegacy: () => void = () => {}
beforeAll(() => {
  unpinLegacy = pinLegacyKnobs()
})
afterAll(() => {
  unpinLegacy()
})

describe('mergeInto', () => {
  test('combines mass, centre of mass and momentum-weighted velocity into keep', () => {
    const b = new Bodies()
    b.add({ kind: Kind.Dust, x: 0, y: 0, vx: 1, vy: 0, mass: 2 })
    b.add({ kind: Kind.Dust, x: 1, y: 0, vx: 0, vy: 2, mass: 3 })
    mergeInto(b, 0, 1)
    expect(b.mass[0]).toBe(5)
    expect(Math.abs(b.x[0] - 0.6)).toBeLessThan(1e-12)
    expect(Math.abs(b.y[0])).toBeLessThan(1e-12)
    expect(Math.abs(b.vx[0] - 0.4)).toBeLessThan(1e-12)
    expect(Math.abs(b.vy[0] - 1.2)).toBeLessThan(1e-12)
    expect(b.radius[0]).toBe(radiusFor(Kind.Dust, 5))
  })
})

describe('dampRelativeVelocity', () => {
  test('conserves momentum and shrinks the relative velocity by (1 - fraction)', () => {
    const b = new Bodies()
    b.add({ kind: Kind.Dust, x: 0, y: 0, vx: 3, vy: 1, mass: 2 })
    b.add({ kind: Kind.Dust, x: 1, y: 0, vx: -1, vy: 4, mass: 5 })
    const before = b.momentum()
    const uBefore = Math.hypot(b.vx[1] - b.vx[0], b.vy[1] - b.vy[0])
    dampRelativeVelocity(b, 0, 1, 0.15)
    const after = b.momentum()
    expect(Math.abs(after.px - before.px)).toBeLessThan(1e-12)
    expect(Math.abs(after.py - before.py)).toBeLessThan(1e-12)
    const uAfter = Math.hypot(b.vx[1] - b.vx[0], b.vy[1] - b.vy[0])
    expect(Math.abs(uAfter - 0.85 * uBefore)).toBeLessThan(1e-12)
  })
})

describe('SpatialHash', () => {
  test('matches a brute-force overlap search exactly, including big bodies', () => {
    const rng = new Rng(5)
    const b = new Bodies()
    for (let k = 0; k < 500; k++) {
      b.add({
        kind: Kind.Dust,
        x: rng.range(-200, 200),
        y: rng.range(-200, 200),
        mass: 1,
        radius: rng.range(0.5, 6),
      })
    }
    for (let k = 0; k < 5; k++) {
      b.add({ kind: Kind.Dust, x: rng.range(-200, 200), y: rng.range(-200, 200), mass: 1, radius: 30 })
    }

    const expected: [number, number][] = []
    for (let i = 0; i < b.count; i++) {
      for (let j = i + 1; j < b.count; j++) {
        const dist = Math.hypot(b.x[i] - b.x[j], b.y[i] - b.y[j])
        if (dist < b.radius[i] + b.radius[j]) {
          const idA = Math.min(b.id[i], b.id[j])
          const idB = Math.max(b.id[i], b.id[j])
          expected.push([idA, idB])
        }
      }
    }
    expected.sort((p, q) => p[0] - q[0] || p[1] - q[1])
    expect(expected.length).toBeGreaterThan(0)

    const found = new SpatialHash(16).findOverlaps(b, () => true, null)
    expect(Array.from(found)).toEqual(expected.flat())
  })
})

describe('dust accretion', () => {
  test('a slow overlapping dust pair merges into one body of mass 6 with momentum conserved', () => {
    const region = pairRegion()
    region.addBody({ kind: Kind.Dust, x: 0, y: 0, vx: 0.3, vy: 0.1, mass: 3 })
    region.addBody({ kind: Kind.Dust, x: 1, y: 0, vx: 0.2, vy: -0.05, mass: 3 })
    region.bodies.age[0] = 5
    region.bodies.age[1] = 5
    const before = region.bodies.momentum()
    const scale = 3 * Math.hypot(0.3, 0.1) + 3 * Math.hypot(0.2, -0.05)
    region.step()
    expect(region.bodies.count).toBe(1)
    expect(region.bodies.mass[0]).toBe(6)
    const after = region.bodies.momentum()
    expect(Math.hypot(after.px - before.px, after.py - before.py)).toBeLessThanOrEqual(1e-9 * scale)
  })

  test('a fast overlapping dust pair bounces with reduced relative speed and no merge', () => {
    const region = pairRegion()
    region.addBody({ kind: Kind.Dust, x: 0, y: 0, vx: 25, vy: 0, mass: 3 })
    region.addBody({ kind: Kind.Dust, x: 2, y: 0, vx: -25, vy: 0, mass: 3 })
    const b = region.bodies
    const before = Math.hypot(b.vx[1] - b.vx[0], b.vy[1] - b.vy[0])
    region.step()
    expect(region.bodies.count).toBe(2)
    const after = Math.hypot(b.vx[1] - b.vx[0], b.vy[1] - b.vy[0])
    expect(after).toBeLessThan(before)
  })

  test('dust reaching the ignition mass becomes a star and emits one starBorn event', () => {
    const region = pairRegion()
    region.addBody({ kind: Kind.Dust, x: 0, y: 0, mass: 11.5 })
    region.addBody({ kind: Kind.Dust, x: 1, y: 0, mass: 1 })
    region.bodies.age[0] = 5
    region.bodies.age[1] = 5
    region.step()
    expect(region.bodies.count).toBe(1)
    expect(region.bodies.kind[0]).toBe(Kind.Star)
    expect(region.bodies.mass[0]).toBe(12.5)
    const born = region.events.drain().filter((e) => e.type === 'starBorn')
    expect(born).toHaveLength(1)
    expect(born[0]).toMatchObject({ type: 'starBorn', id: region.bodies.id[0], mass: 12.5 })
  })
})

describe('star accretion', () => {
  test('a star absorbs slow settled dust that crosses it', () => {
    const region = pairRegion()
    region.addBody({ kind: Kind.Star, x: 0, y: 0, mass: 20 })
    region.addBody({ kind: Kind.Dust, x: 3, y: 0, vx: -2, mass: 1 })
    region.bodies.age[1] = 5
    region.step()
    expect(region.bodies.count).toBe(1)
    expect(region.bodies.kind[0]).toBe(Kind.Star)
    expect(region.bodies.mass[0]).toBe(21)
  })

  test('a star overlapping a white dwarf passes through it: both survive with mass and momentum unchanged', () => {
    const region = pairRegion()
    const starId = region.addBody({ kind: Kind.Star, x: 0, y: 0, vx: 0.5, vy: 0, mass: 20 })
    const wdId = region.addBody({ kind: Kind.WhiteDwarf, x: 0.1, y: 0, vx: -0.5, vy: 0, mass: 2 })
    const before = region.bodies.momentum()
    region.step()
    expect(region.bodies.count).toBe(2)
    const star = region.bodies.indexOf(starId)
    const wd = region.bodies.indexOf(wdId)
    expect(region.bodies.kind[star]).toBe(Kind.Star)
    expect(region.bodies.kind[wd]).toBe(Kind.WhiteDwarf)
    expect(region.bodies.mass[star]).toBe(20)
    expect(region.bodies.mass[wd]).toBe(2)
    const after = region.bodies.momentum()
    expect(Math.abs(after.px - before.px)).toBeLessThan(1e-9)
    expect(Math.abs(after.py - before.py)).toBeLessThan(1e-9)
  })
})

describe('determinism and smoke', () => {
  test('two identically seeded regions with the full stack stay bit-identical', () => {
    const run = (): Region => {
      const region = fullRegion(21)
      region.enqueue({ type: 'bang' })
      for (let s = 0; s < 1500; s++) {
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
  }, 60000)

  test('a 60 second run forms a star with finite state and never gains mass', () => {
    const region = fullRegion(1)
    region.enqueue({ type: 'bang' })
    for (let s = 0; s < 3600; s++) {
      region.step()
    }
    const b = region.bodies
    let stars = 0
    for (let i = 0; i < b.count; i++) {
      if (b.kind[i] === Kind.Star) {
        stars++
      }
      expect(Number.isNaN(b.x[i]) || Number.isNaN(b.y[i]) || Number.isNaN(b.vx[i]) || Number.isNaN(b.vy[i])).toBe(false)
    }
    expect(stars).toBeGreaterThanOrEqual(1)
    expect(b.totalMass()).toBeLessThanOrEqual(400 * (1 + 1e-6))
    expect(b.totalMass()).toBeGreaterThan(400 * 0.9)
  }, 120000)
})

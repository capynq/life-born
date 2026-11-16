import { describe, expect, test } from 'bun:test'
import { Region } from '../src/engine/region'
import { Bodies, Kind } from '../src/sim/bodies'
import { hash32, Rng } from '../src/sim/rng'

describe('Rng', () => {
  test('is deterministic for a given seed and differs across seeds', () => {
    const a = new Rng(42)
    const b = new Rng(42)
    const first: number[] = []
    for (let i = 0; i < 1000; i++) {
      first.push(a.next())
      expect(b.next()).toBe(first[i])
    }
    expect(new Rng(43).next()).not.toBe(new Rng(42).next())
  })

  test('next() stays in [0, 1)', () => {
    const rng = new Rng(5)
    for (let i = 0; i < 10000; i++) {
      const v = rng.next()
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThan(1)
    }
  })

  test('gaussian has mean near 0 and stddev near 1', () => {
    const rng = new Rng(7)
    const n = 20000
    const samples: number[] = []
    for (let i = 0; i < n; i++) {
      samples.push(rng.gaussian())
    }
    const mean = samples.reduce((sum, v) => sum + v, 0) / n
    const variance = samples.reduce((sum, v) => sum + (v - mean) * (v - mean), 0) / n
    expect(Math.abs(mean)).toBeLessThan(0.05)
    expect(Math.abs(Math.sqrt(variance) - 1)).toBeLessThan(0.05)
  })
})

describe('hash32', () => {
  test('returns unsigned 32-bit integers and is order-sensitive', () => {
    for (let i = 0; i < 1000; i++) {
      const h = hash32(i, i * 7)
      expect(Number.isInteger(h)).toBe(true)
      expect(h).toBeGreaterThanOrEqual(0)
      expect(h).toBeLessThan(2 ** 32)
    }
    expect(hash32(1, 2)).not.toBe(hash32(2, 1))
  })
})

describe('Bodies', () => {
  test('grows past capacity, assigns unique ids and preserves data', () => {
    const bodies = new Bodies(16)
    const xById = new Map<number, number>()
    const ids: number[] = []
    for (let i = 0; i < 3000; i++) {
      const id = bodies.add({ kind: Kind.Dust, x: i, y: -i, mass: 1 })
      ids.push(id)
      xById.set(id, i)
    }
    expect(bodies.count).toBe(3000)
    expect(bodies.capacity).toBeGreaterThanOrEqual(3000)
    expect(new Set(ids).size).toBe(3000)
    for (const id of ids) {
      const index = bodies.indexOf(id)
      expect(index).toBeGreaterThanOrEqual(0)
      expect(bodies.id[index]).toBe(id)
      expect(bodies.x[index]).toBe(xById.get(id) as number)
    }
  })

  test('swap-remove keeps the id-to-index map consistent', () => {
    const bodies = new Bodies()
    const xById = new Map<number, number>()
    const ids: number[] = []
    for (let i = 0; i < 5; i++) {
      const id = bodies.add({ kind: Kind.Dust, x: i, y: 0, mass: 1 })
      ids.push(id)
      xById.set(id, i)
    }
    const removedId = ids[1]
    bodies.remove(1)
    xById.delete(removedId)

    expect(bodies.count).toBe(4)
    expect(bodies.indexOf(removedId)).toBe(-1)
    expect(bodies.indexOf(ids[4])).toBe(1)
    expect(bodies.x[1]).toBe(4)
    for (const [id, x] of xById) {
      const index = bodies.indexOf(id)
      expect(index).toBeGreaterThanOrEqual(0)
      expect(bodies.id[index]).toBe(id)
      expect(bodies.x[index]).toBe(x)
    }
  })

  test('analytic helpers on a symmetric two-body system', () => {
    const bodies = new Bodies()
    bodies.add({ kind: Kind.Dust, x: -1, y: 0, vx: 0, vy: -1, mass: 1 })
    bodies.add({ kind: Kind.Dust, x: 1, y: 0, vx: 0, vy: 1, mass: 1 })

    const { px, py } = bodies.momentum()
    expect(px).toBe(0)
    expect(py).toBe(0)

    const com = bodies.centerOfMass()
    expect(com.x).toBe(0)
    expect(com.y).toBe(0)

    expect(Math.abs(bodies.angularMomentum() - 2)).toBeLessThan(1e-12)
    expect(bodies.kineticEnergy()).toBe(1)
  })
})

describe('Region', () => {
  test('conserves linear momentum under pairwise gravity', () => {
    const region = new Region(1)
    for (let i = 0; i < 50; i++) {
      region.addBody({
        kind: Kind.Dust,
        x: region.rng.range(-100, 100),
        y: region.rng.range(-100, 100),
        vx: region.rng.range(-5, 5),
        vy: region.rng.range(-5, 5),
        mass: region.rng.range(1, 10),
      })
    }
    const b = region.bodies
    let scale = 0
    for (let i = 0; i < b.count; i++) {
      scale += b.mass[i] * Math.hypot(b.vx[i], b.vy[i])
    }
    const p0 = b.momentum()
    for (let s = 0; s < 1000; s++) {
      region.step()
    }
    const p1 = b.momentum()
    expect(Math.abs(p1.px - p0.px)).toBeLessThanOrEqual(1e-9 * scale)
    expect(Math.abs(p1.py - p0.py)).toBeLessThanOrEqual(1e-9 * scale)
  })

  test('circular orbit keeps energy drift small and separation bounded', () => {
    const G = 50
    const eps = 2
    const region = new Region(3, { G, dt: 1 / 60, softening: eps })
    const M = 1000
    const m = 1
    const r = 100
    const vrel = Math.sqrt((G * (M + m) * r * r) / Math.pow(r * r + eps * eps, 1.5))
    const starX = (-m * r) / (M + m)
    const planetX = (M * r) / (M + m)
    const starVy = (-m * vrel) / (M + m)
    const planetVy = (M * vrel) / (M + m)
    region.addBody({ kind: Kind.Star, x: starX, y: 0, vx: 0, vy: starVy, mass: M })
    region.addBody({ kind: Kind.Planet, x: planetX, y: 0, vx: 0, vy: planetVy, mass: m })

    const e0 = region.totalEnergy()
    let maxRelDrift = 0
    let minSep = Infinity
    let maxSep = -Infinity
    for (let s = 0; s < 10000; s++) {
      region.step()
      const b = region.bodies
      const drift = Math.abs(region.totalEnergy() - e0) / Math.abs(e0)
      if (drift > maxRelDrift) maxRelDrift = drift
      const sep = Math.hypot(b.x[1] - b.x[0], b.y[1] - b.y[0])
      if (sep < minSep) minSep = sep
      if (sep > maxSep) maxSep = sep
    }
    expect(maxRelDrift).toBeLessThanOrEqual(1e-4)
    expect(minSep).toBeGreaterThanOrEqual(99)
    expect(maxSep).toBeLessThanOrEqual(101)
  })

  test('identical seeds and initialization produce identical trajectories', () => {
    const build = (): Region => {
      const region = new Region(9)
      for (let i = 0; i < 60; i++) {
        region.addBody({
          kind: Kind.Dust,
          x: region.rng.range(-200, 200),
          y: region.rng.range(-200, 200),
          vx: region.rng.range(-3, 3),
          vy: region.rng.range(-3, 3),
          mass: region.rng.range(0.5, 5),
        })
      }
      return region
    }
    const a = build()
    const b = build()
    for (let s = 0; s < 500; s++) {
      a.step()
      b.step()
    }
    expect(a.bodies.count).toBe(b.bodies.count)
    for (let i = 0; i < a.bodies.count; i++) {
      expect(a.bodies.x[i]).toBe(b.bodies.x[i])
      expect(a.bodies.y[i]).toBe(b.bodies.y[i])
      expect(a.bodies.vx[i]).toBe(b.bodies.vx[i])
      expect(a.bodies.vy[i]).toBe(b.bodies.vy[i])
    }
  })
})

import { describe, expect, test } from 'bun:test'
import { BANG, HALO, SIM } from '../src/config'
import { Region } from '../src/engine/region'
import { bangEpoch, bangFeature } from '../src/features/bang'
import { planBigBang } from '../src/features/bang/plan'
import { haloFeature } from '../src/features/halo'
import { scaledBang } from '../src/features/world'
import { Kind } from '../src/sim/bodies'
import { Rng } from '../src/sim/rng'

function haloRegion(seed: number): Region {
  return new Region(seed, SIM).install(haloFeature())
}

function bangRegion(seed: number): Region {
  return haloRegion(seed).install(bangFeature)
}

describe('planBigBang', () => {
  test('produces finite, centred, momentum-free plans with net rotation', () => {
    const plan = planBigBang(new Rng(1), 400, 50, HALO)
    const n = 400
    expect(plan.tx).toHaveLength(n)
    expect(plan.ty).toHaveLength(n)
    expect(plan.vx).toHaveLength(n)
    expect(plan.vy).toHaveLength(n)
    for (let i = 0; i < n; i++) {
      expect(Number.isFinite(plan.tx[i])).toBe(true)
      expect(Number.isFinite(plan.ty[i])).toBe(true)
      expect(Number.isFinite(plan.vx[i])).toBe(true)
      expect(Number.isFinite(plan.vy[i])).toBe(true)
    }

    let sumTx = 0
    let sumTy = 0
    let sumVx = 0
    let sumVy = 0
    let sumSpeed = 0
    let angular = 0
    let sumRSpeed = 0
    let inside = 0
    for (let i = 0; i < n; i++) {
      sumTx += plan.tx[i]
      sumTy += plan.ty[i]
      sumVx += plan.vx[i]
      sumVy += plan.vy[i]
      const speed = Math.hypot(plan.vx[i], plan.vy[i])
      sumSpeed += speed
      angular += plan.tx[i] * plan.vy[i] - plan.ty[i] * plan.vx[i]
      const r = Math.hypot(plan.tx[i], plan.ty[i])
      sumRSpeed += r * speed
      if (r <= 1.5 * scaledBang().discRadius) {
        inside++
      }
    }

    expect(Math.abs(sumTx / n)).toBeLessThan(1e-9)
    expect(Math.abs(sumTy / n)).toBeLessThan(1e-9)
    expect(Math.abs(sumVx)).toBeLessThanOrEqual(1e-9 * sumSpeed)
    expect(Math.abs(sumVy)).toBeLessThanOrEqual(1e-9 * sumSpeed)
    expect(angular).toBeGreaterThan(0)
    expect(angular / sumRSpeed).toBeGreaterThan(0.3)
    expect(inside).toBeGreaterThanOrEqual(0.99 * n)
  })
})

describe('Region big bang flow', () => {
  test('bang is one-shot and emits a bang event with the dust count', () => {
    const region = bangRegion(3)
    expect(bangEpoch(region)).toBe('singularity')
    for (let s = 0; s < 10; s++) {
      region.step()
    }
    expect(region.bodies.count).toBe(0)
    expect(bangEpoch(region)).toBe('singularity')
    expect(region.time).toBeCloseTo(10 * SIM.dt, 9)

    region.enqueue({ type: 'bang' })
    const dust = scaledBang().initialDust
    region.step()
    expect(region.bodies.count).toBe(dust)
    region.enqueue({ type: 'bang' })
    region.step()
    expect(region.bodies.count).toBe(dust)
    expect(region.events.drain()).toEqual([{ type: 'bang', time: 10 * SIM.dt, count: dust }])
  })

  test('mid-inflation distances stay within their targets and below the final radii', () => {
    const region = bangRegion(5)
    region.enqueue({ type: 'bang' })
    const halfSteps = Math.round(BANG.inflationDuration / 2 / SIM.dt)
    for (let s = 0; s < halfSteps; s++) {
      region.step()
    }
    expect(bangEpoch(region)).toBe('inflation')

    const target = planBigBang(new Rng(5), scaledBang().initialDust, SIM.G, HALO)
    const b = region.bodies
    let midMean = 0
    let targetMean = 0
    for (let i = 0; i < b.count; i++) {
      const d = Math.hypot(b.x[i], b.y[i])
      const td = Math.hypot(target.tx[i], target.ty[i])
      expect(d).toBeLessThanOrEqual(td + 1e-9)
      expect(d).toBeLessThanOrEqual(1.5 * scaledBang().discRadius)
      midMean += d
      targetMean += td
    }
    expect(midMean / b.count).toBeLessThan(targetMean / b.count)
  })

  test('inflation ends in the cosmos epoch with momentum removed and positive angular momentum', () => {
    const region = bangRegion(5)
    region.enqueue({ type: 'bang' })
    let steps = 0
    while (bangEpoch(region) !== 'cosmos' && steps < 1000) {
      region.step()
      steps++
    }
    expect(bangEpoch(region)).toBe('cosmos')
    expect(region.events.drain().some((e) => e.type === 'inflationEnd')).toBe(true)

    const b = region.bodies
    const { px, py } = b.momentum()
    let scale = 0
    for (let i = 0; i < b.count; i++) {
      scale += b.mass[i] * Math.hypot(b.vx[i], b.vy[i])
    }
    expect(Math.hypot(px, py)).toBeLessThanOrEqual(1e-9 * scale)
    expect(b.angularMomentum()).toBeGreaterThan(0)
  })

  test('identically seeded regions produce identical trajectories', () => {
    const build = (): Region => {
      const region = bangRegion(5)
      region.enqueue({ type: 'bang' })
      for (let s = 0; s < 300; s++) {
        region.step()
      }
      return region
    }
    const a = build()
    const b = build()
    expect(a.bodies.count).toBe(b.bodies.count)
    for (let i = 0; i < a.bodies.count; i++) {
      expect(a.bodies.x[i]).toBe(b.bodies.x[i])
      expect(a.bodies.y[i]).toBe(b.bodies.y[i])
    }
  })

  test('a region without the bang feature runs physics from the start', () => {
    const region = new Region(1)
    expect(region.physicsEnabled).toBe(true)
    region.addBody({ kind: Kind.Dust, x: 1, y: 2, mass: 1 })
    expect(region.physicsEnabled).toBe(true)
  })
})

describe('halo', () => {
  test('pulls a body at rest towards the origin only along x', () => {
    const region = haloRegion(1)
    region.addBody({ kind: Kind.Dust, x: 300, y: 0, mass: 1 })
    region.computeAccelerations()
    expect(region.bodies.ax[0]).toBeLessThan(0)
    expect(region.bodies.ay[0]).toBe(0)
  })

  test('without a halo a lone body feels no acceleration', () => {
    const region = new Region(1)
    region.addBody({ kind: Kind.Dust, x: 300, y: 0, mass: 1 })
    region.computeAccelerations()
    expect(region.bodies.ax[0]).toBe(0)
    expect(region.bodies.ay[0]).toBe(0)
  })

  test('a circular orbit in the halo conserves energy and radius', () => {
    const r = 250
    const v = HALO.velocity
    const rc = HALO.coreRadius
    const speed = Math.sqrt((v * v * r * r) / (r * r + rc * rc))
    const region = haloRegion(1)
    region.addBody({ kind: Kind.Dust, x: r, y: 0, vx: 0, vy: speed, mass: 1 })

    const e0 = region.totalEnergy()
    let maxRelDrift = 0
    let minR = Infinity
    let maxR = -Infinity
    for (let s = 0; s < 5000; s++) {
      region.step()
      const b = region.bodies
      const drift = Math.abs(region.totalEnergy() - e0) / Math.abs(e0)
      if (drift > maxRelDrift) maxRelDrift = drift
      const radius = Math.hypot(b.x[0], b.y[0])
      if (radius < minR) minR = radius
      if (radius > maxR) maxR = radius
    }
    expect(maxRelDrift).toBeLessThanOrEqual(1e-4)
    expect(minR).toBeGreaterThanOrEqual(245)
    expect(maxR).toBeLessThanOrEqual(255)
  })
})

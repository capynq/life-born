import { describe, expect, test, afterAll, beforeAll } from 'bun:test'
import { pinLegacyKnobs } from './legacy-knobs'
import { COSMIC, EXPANSION, GAME_SIM, WORLD } from '../src/config'
import { Region } from '../src/engine/region'
import { accretionFeature } from '../src/features/accretion'
import { bangEpoch } from '../src/features/bang'
import { cosmicBangFeature, displacementField, lagrangianPoints, planCosmicWeb } from '../src/features/bang/cosmic'
import { collisionsFeature } from '../src/features/collisions'
import { dustCapFeature } from '../src/features/dustCap'
import { expansionFeature } from '../src/features/expansion'
import { scaledCosmic, scaledExpansion } from '../src/features/world'
import { Kind } from '../src/sim/bodies'
import { AutoGravity } from '../src/sim/autoGravity'
import { friendsOfFriends } from '../src/sim/fof'
import { Rng } from '../src/sim/rng'

const GAS_COUNT = 400
const TOTAL_BODIES = COSMIC.dmCount + GAS_COUNT
const LONG_RUN_TIMEOUT_MS = 600000

function cosmicRegion(seed: number): Region {
  return new Region(seed, GAME_SIM, { solver: new AutoGravity() })
    .install(cosmicBangFeature)
    .install(expansionFeature())
    .install(collisionsFeature)
    .install(dustCapFeature)
    .install(accretionFeature)
}

function canonical(groups: number[][]): number[][] {
  return groups.map((g) => [...g].sort((a, b) => a - b)).sort((a, b) => a[0] - b[0])
}

function bruteForceGroups(x: number[], y: number[], linkingLength: number): number[][] {
  const n = x.length
  const limit = linkingLength * linkingLength
  const seen = new Array<boolean>(n).fill(false)
  const groups: number[][] = []
  for (let start = 0; start < n; start++) {
    if (seen[start]) {
      continue
    }
    seen[start] = true
    const queue = [start]
    const group: number[] = []
    while (queue.length > 0) {
      const i = queue.pop() as number
      group.push(i)
      for (let j = 0; j < n; j++) {
        if (seen[j]) {
          continue
        }
        const dx = x[j] - x[i]
        const dy = y[j] - y[i]
        if (dx * dx + dy * dy < limit) {
          seen[j] = true
          queue.push(j)
        }
      }
    }
    groups.push(group)
  }
  return groups
}

let unpinLegacy: () => void = () => {}
beforeAll(() => {
  unpinLegacy = pinLegacyKnobs()
})
afterAll(() => {
  unpinLegacy()
})

describe('planCosmicWeb', () => {
  test('produces dark matter and gas with exact kinds and masses, centred with spin and Hubble flow', () => {
    const plan = planCosmicWeb(new Rng(1), GAS_COUNT, 3.3)
    const radius = scaledCosmic().radius
    expect(plan.tx).toHaveLength(TOTAL_BODIES)
    expect(plan.kind).toHaveLength(TOTAL_BODIES)
    expect(plan.mass).toHaveLength(TOTAL_BODIES)
    for (let i = 0; i < TOTAL_BODIES; i++) {
      const isDark = i < COSMIC.dmCount
      expect(plan.kind[i]).toBe(isDark ? Kind.DarkMatter : Kind.Dust)
      expect(plan.mass[i]).toBe(isDark ? COSMIC.dmMass : COSMIC.gasMass)
      expect(Number.isFinite(plan.tx[i])).toBe(true)
      expect(Number.isFinite(plan.ty[i])).toBe(true)
      expect(Number.isFinite(plan.vx[i])).toBe(true)
      expect(Number.isFinite(plan.vy[i])).toBe(true)
    }

    let totalMass = 0
    let cx = 0
    let cy = 0
    let px = 0
    let py = 0
    let sumSpeedMass = 0
    let angular = 0
    let radialVelocity = 0
    let inside = 0
    for (let i = 0; i < TOTAL_BODIES; i++) {
      const m = plan.mass[i]
      const x = plan.tx[i]
      const y = plan.ty[i]
      const vx = plan.vx[i]
      const vy = plan.vy[i]
      totalMass += m
      cx += m * x
      cy += m * y
      px += m * vx
      py += m * vy
      sumSpeedMass += m * Math.hypot(vx, vy)
      angular += m * (x * vy - y * vx)
      const r = Math.hypot(x, y)
      if (r > 0) {
        radialVelocity += (m * (vx * x + vy * y)) / r
      }
      if (r <= 1.3 * radius) {
        inside++
      }
    }

    expect(Math.abs(cx / totalMass)).toBeLessThanOrEqual(1e-9 * radius)
    expect(Math.abs(cy / totalMass)).toBeLessThanOrEqual(1e-9 * radius)
    expect(Math.abs(px)).toBeLessThanOrEqual(1e-9 * sumSpeedMass)
    expect(Math.abs(py)).toBeLessThanOrEqual(1e-9 * sumSpeedMass)
    expect(angular).toBeGreaterThan(0)
    expect(radialVelocity / totalMass).toBeGreaterThan(0)
    expect(inside).toBeGreaterThanOrEqual(0.99 * TOTAL_BODIES)
  })

  test('displacement RMS over the dark matter points equals displacementRms times the radius', () => {
    const params = scaledCosmic()
    const voidContrast = WORLD.voidContrast
    Object.assign(WORLD, { voidContrast: 0 })
    try {
      const rng = new Rng(7)
      const q = lagrangianPoints(rng, COSMIC.dmCount, params.radius)
      const psi = displacementField(rng, params, q.x, q.y)
      let sumSq = 0
      for (let i = 0; i < COSMIC.dmCount; i++) {
        const [dx, dy] = psi(q.x[i], q.y[i])
        sumSq += dx * dx + dy * dy
      }
      const rms = Math.sqrt(sumSq / COSMIC.dmCount)
      const target = COSMIC.displacementRms * params.radius
      expect(Math.abs(rms - target) / target).toBeLessThan(1e-6)
    } finally {
      Object.assign(WORLD, { voidContrast })
    }
  })

  test('same seed gives bitwise-identical plans and different seeds differ', () => {
    const a = planCosmicWeb(new Rng(4), GAS_COUNT, 3.3)
    const b = planCosmicWeb(new Rng(4), GAS_COUNT, 3.3)
    const c = planCosmicWeb(new Rng(5), GAS_COUNT, 3.3)
    expect(Array.from(a.tx)).toEqual(Array.from(b.tx))
    expect(Array.from(a.ty)).toEqual(Array.from(b.ty))
    expect(Array.from(a.vx)).toEqual(Array.from(b.vx))
    expect(Array.from(a.vy)).toEqual(Array.from(b.vy))
    expect(Array.from(a.tx)).not.toEqual(Array.from(c.tx))
  })
})

describe('friendsOfFriends', () => {
  test('matches a brute-force connected-components search on clustered points', () => {
    const rng = new Rng(9)
    const x: number[] = []
    const y: number[] = []
    for (let c = 0; c < 8; c++) {
      const cx = rng.range(100, 700)
      const cy = rng.range(100, 700)
      for (let k = 0; k < 60; k++) {
        x.push(cx + rng.gaussian() * 10)
        y.push(cy + rng.gaussian() * 10)
      }
    }
    for (let k = 0; k < 120; k++) {
      x.push(rng.range(0, 800))
      y.push(rng.range(0, 800))
    }
    const ids = x.map((_, i) => i + 1)
    const linkingLength = 6

    const fof = friendsOfFriends(x, y, ids, linkingLength)
    const expected = bruteForceGroups(x, y, linkingLength)
    expect(canonical(fof.groups)).toEqual(canonical(expected))
    expect(fof.groupOf).toHaveLength(x.length)
    for (let g = 0; g < fof.groups.length; g++) {
      for (const k of fof.groups[g]) {
        expect(fof.groupOf[k]).toBe(g)
      }
    }
    for (let g = 1; g < fof.groups.length; g++) {
      expect(fof.groups[g - 1].length).toBeGreaterThanOrEqual(fof.groups[g].length)
    }
  })
})

describe('expansion', () => {
  test('dark energy pushes a body outward with acceleration lambda times its distance', () => {
    const region = new Region(1).install(expansionFeature())
    region.addBody({ kind: Kind.Dust, x: 500, y: 0, mass: 1 })
    region.computeAccelerations()
    expect(Math.abs(region.bodies.ax[0] - EXPANSION.lambda * 500)).toBeLessThan(1e-15)
    expect(region.bodies.ay[0]).toBe(0)
  })

  test('beyond the boundary the soft wall adds a restoring pull proportional to the overshoot', () => {
    const region = new Region(1).install(expansionFeature())
    const boundary = scaledExpansion().boundaryRadius
    const x = boundary + 100
    region.addBody({ kind: Kind.Dust, x, y: 0, mass: 1 })
    region.computeAccelerations()
    const expected = EXPANSION.lambda * x - EXPANSION.boundaryStiffness * (x - boundary)
    expect(Math.abs(region.bodies.ax[0] - expected)).toBeLessThan(1e-12)
  })
})

describe('cosmic bang in a region', () => {
  test('all 1400 bodies exist at cosmos start with exactly one bang and one inflationEnd event', () => {
    const region = cosmicRegion(3)
    region.enqueue({ type: 'bang' })
    let steps = 0
    while (bangEpoch(region) !== 'cosmos' && steps < 200) {
      region.step()
      steps++
    }
    expect(bangEpoch(region)).toBe('cosmos')
    expect(region.bodies.count).toBe(TOTAL_BODIES)

    const events = region.events.drain()
    const bangs = events.filter((e) => e.type === 'bang')
    expect(bangs).toHaveLength(1)
    expect(bangs[0]).toMatchObject({ count: TOTAL_BODIES })
    expect(events.filter((e) => e.type === 'inflationEnd')).toHaveLength(1)
  })

  test('120 simulated seconds stay finite and conserve total mass', () => {
    const region = cosmicRegion(3)
    region.enqueue({ type: 'bang' })
    const totalSteps = Math.round(120 / GAME_SIM.dt)
    for (let s = 0; s < totalSteps; s++) {
      region.step()
    }
    const b = region.bodies
    for (let i = 0; i < b.count; i++) {
      expect(Number.isNaN(b.x[i]) || Number.isNaN(b.y[i]) || Number.isNaN(b.vx[i]) || Number.isNaN(b.vy[i])).toBe(false)
    }
    const expectedMass = COSMIC.dmCount * COSMIC.dmMass + GAS_COUNT * COSMIC.gasMass
    expect(Math.abs(b.totalMass() - expectedMass) / expectedMass).toBeLessThan(1e-6)
  }, LONG_RUN_TIMEOUT_MS)
})

import { describe, expect, test } from 'bun:test'
import { GAME_SIM, HALOS, SMBH } from '../src/config'
import { Region } from '../src/engine/region'
import {
  densityAt,
  enclosedFraction,
  frictionKick,
  frictionRate,
  haloRecords,
  pairForceOnA,
  potentialAt,
  pullFactor,
  relaxRadius,
  sizeTarget,
  truePotential,
} from '../src/features/halos/model'
import { targetFor } from '../src/features/smbh'
import { Rng } from '../src/sim/rng'

const G = GAME_SIM.G
const SOFT2 = GAME_SIM.softening * GAME_SIM.softening
const M = 100
const RT = 320

function radialAccel(r: number, soft2 = 0): number {
  return pullFactor(M, RT, r * r, G, soft2) * r
}

describe('enclosed-fraction table', () => {
  test('m(0) = 0 and m(1) = 1', () => {
    expect(enclosedFraction(0)).toBe(0)
    expect(enclosedFraction(1)).toBe(1)
  })

  test('m is monotone on [0, 1] and saturates beyond x = 1', () => {
    let previous = -1
    for (let k = 0; k <= 1000; k++) {
      const value = enclosedFraction(k / 1000)
      expect(value).toBeGreaterThanOrEqual(previous)
      previous = value
    }
    expect(enclosedFraction(1.5)).toBe(1)
    expect(enclosedFraction(20)).toBe(1)
  })
})

describe('halo force', () => {
  test('equals a softened point mass beyond the truncation radius', () => {
    for (const r of [RT, RT * 1.01, RT * 2, RT * 7]) {
      const expected = (G * M) / Math.pow(r * r + SOFT2, 1.5) * r
      expect(Math.abs(radialAccel(r, SOFT2) + expected) / expected).toBeLessThan(1e-12)
    }
  })

  test('goes to zero at the centre', () => {
    expect(Math.abs(pullFactor(M, RT, 0, G, SOFT2))).toBe(0)
    expect(Math.abs(pullFactor(M, RT, 0, G, 0))).toBe(0)
    expect(Math.abs(radialAccel(1e-6, SOFT2))).toBeLessThan(1e-12)
  })

  test('is minus the gradient of the potential to 1e-3', () => {
    for (const x of [0.2, 0.3, 0.5, 0.8, 1, 1.5, 3]) {
      const r = x * RT
      const h = r * 1e-4
      const dPhi = (potentialAt(M, RT, r + h, G) - potentialAt(M, RT, r - h, G)) / (2 * h)
      const a = radialAccel(r)
      expect(Math.abs(-dPhi - a) / Math.abs(a)).toBeLessThan(1e-3)
    }
  })

  test('the potential is continuous at the truncation radius', () => {
    const inside = potentialAt(M, RT, RT * (1 - 1e-9), G)
    const outside = potentialAt(M, RT, RT * (1 + 1e-9), G)
    expect(Math.abs(inside - outside) / Math.abs(outside)).toBeLessThan(1e-8)
  })
})

describe('halo-halo pair force', () => {
  test('is antisymmetric under swapping the two halos', () => {
    const out = new Float64Array(2)
    const back = new Float64Array(2)
    pairForceOnA(out, 120, 200, 80, 150, 260, -90, G, SOFT2)
    pairForceOnA(back, 80, 150, 120, 200, -260, 90, G, SOFT2)
    expect(back[0]).toBeCloseTo(-out[0], 12)
    expect(back[1]).toBeCloseTo(-out[1], 12)
  })

  test('is exact for non-overlapping spheres', () => {
    const out = new Float64Array(2)
    const rtA = 200
    const rtB = 150
    const dx = 400
    const dy = 300
    pairForceOnA(out, 120, rtA, 80, rtB, dx, dy, G, SOFT2)
    const d2 = dx * dx + dy * dy
    const f = (G * 120 * 80) / Math.pow(d2 + SOFT2, 1.5)
    expect(Math.abs(out[0] - f * dx) / Math.abs(f * dx)).toBeLessThan(1e-12)
    expect(Math.abs(out[1] - f * dy) / Math.abs(f * dy)).toBeLessThan(1e-12)
  })
})

describe('dynamical friction', () => {
  test('the rate is positive inside a heavier host', () => {
    const rate = frictionRate(HALOS.friction, 50, 1000, 300, 150, 4, G)
    expect(rate).toBeGreaterThan(0)
    expect(densityAt(1000, 300, 150)).toBeGreaterThan(0)
  })

  test('the exponential step never reverses the relative velocity', () => {
    const rng = new Rng(11)
    const out = new Float64Array(2)
    for (let k = 0; k < 500; k++) {
      const vx = rng.gaussian() * 5
      const vy = rng.gaussian() * 5
      const rate = Math.abs(rng.gaussian()) * 2
      const dt = Math.abs(rng.gaussian()) * 3
      frictionKick(out, vx, vy, rate, dt)
      const nx = vx + out[0]
      const ny = vy + out[1]
      expect(nx * vx).toBeGreaterThanOrEqual(0)
      expect(ny * vy).toBeGreaterThanOrEqual(0)
      expect(Math.hypot(nx, ny)).toBeLessThanOrEqual(Math.hypot(vx, vy) + 1e-12)
    }
  })
})

describe('size rule', () => {
  test('target scales with the square root of the absorbed mass', () => {
    expect(sizeTarget(15 * 400)).toBeCloseTo(HALOS.sizeFactor * 20, 12)
  })

  test('relaxation moves toward the target without overshoot', () => {
    const target = 200
    let rt = 100
    for (let k = 0; k < 4000; k++) {
      const next = relaxRadius(rt, 6000, G, 0.5, target)
      expect(next).toBeGreaterThanOrEqual(rt - 1e-12)
      expect(next).toBeLessThanOrEqual(target + 1e-12)
      rt = next
    }
    expect(rt).toBeCloseTo(target, 3)
  })
})

describe('black-hole target', () => {
  test('floors at the minimum and scales above it', () => {
    expect(targetFor(0)).toBe(SMBH.floorMass)
    expect(targetFor(1000)).toBe(SMBH.floorMass)
    expect(targetFor(10000)).toBeCloseTo(SMBH.share * 10000, 12)
    expect(targetFor(20000)).toBeCloseTo(2 * targetFor(10000), 12)
  })
})

describe('halo records', () => {
  test('are empty and create no state when no halo feature is installed', () => {
    const region = new Region(3, GAME_SIM)
    expect(haloRecords(region)).toEqual([])
    expect(Object.hasOwn(region.featureState, 'halos')).toBe(false)
  })
})

describe('true potential table', () => {
  test('matches potentialAt to 1e-4 of the potential scale, inside and outside r_t', () => {
    for (let i = 0; i <= 1000; i++) {
      const x = i / 500
      const exact = potentialAt(1, 1, x, 1)
      expect(Math.abs(truePotential(1, 1, x, 1) - exact)).toBeLessThan(1e-4 * Math.max(1, Math.abs(exact)))
    }
  })

  test('a circular-orbit grain at 0.35 r_t is bound, and one at 1.5x escape speed is not', () => {
    const rt = 1
    const wellDepth = -G * M / rt
    const r = 0.35 * rt
    const vCirc2 = (G * M * enclosedFraction(r / rt)) / r
    const boundEnergy = 0.5 * vCirc2 + truePotential(M, rt, r, G)
    expect(boundEnergy).toBeLessThan(wellDepth)

    const vEsc = Math.sqrt(-2 * truePotential(M, rt, r, G))
    const fastEnergy = 0.5 * (1.5 * vEsc) ** 2 + truePotential(M, rt, r, G)
    expect(fastEnergy).toBeGreaterThanOrEqual(wellDepth)
  })
})

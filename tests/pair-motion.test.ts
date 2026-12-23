import { describe, expect, test } from 'bun:test'
import { pairPeriod, type PairDisplay } from '../src/systems/pairDisplay'
import { emptyPlaces, nearestOf, pairAnomaly } from '../src/systems/pairOrbit'
import { calmShare, newPairMotion, pairDrawnInto, pairShapeAt, stepPairMotion, type PairMotion } from '../src/render/pairMotion'
import { CATCH_RATE, ENVELOPE_SHARE, PAIR_GAP_PX } from '../src/render/pairMotion.constants'

const WALL = 1 / 60
const TAU = 2 * Math.PI
const DISCS = { a: 5, b: 4 }

function pair(over: Partial<PairDisplay> = {}): PairDisplay {
  return { regime: 'close', stage: 'pair', mA: 12, mB: 6, sep: 0.1, lum: 1, lightMass: 12, a0: 0.1, e: 0, omega: 0.7, m0: 1.1, ...over }
}

const turned = (from: number, to: number): number => to - from - TAU * Math.round((to - from) / TAU)

/* Runs `seconds` of wall time at a clock rate that may change on the way, and returns the greatest step of the drawn turn, forward and back. */
function run(m: PairMotion, p: PairDisplay, seconds: number, rateAt: (s: number) => number, open = 1, still = false): { most: number; least: number } {
  let { t } = m
  let most = -Infinity
  let least = Infinity
  for (let s = 0; s < seconds; s += WALL) {
    const before = m.mean
    t += rateAt(s) * WALL
    stepPairMotion(m, p, { t, wall: WALL, open, still })
    const step = turned(before, m.mean)
    most = Math.max(most, step)
    least = Math.min(least, step)
  }
  return { most, least }
}

describe('a pair on a changing clock', () => {
  test('at an easy clock it is where the clock says', () => {
    const p = pair()
    const m = newPairMotion(p, 100, true)
    run(m, p, 5, () => 1)
    expect(m.lag).toBe(0)
    expect(m.mean).toBeCloseTo(pairAnomaly(p, m.t), 12)
  })

  test('on the map it stands where it was born, and opening its system sets it going with no jump', () => {
    const p = pair()
    const m = newPairMotion(p, 777)
    expect(turned(p.m0, m.mean)).toBeCloseTo(0, 9)
    run(m, p, 3, () => 1, 0)
    expect(turned(p.m0, m.mean)).toBeCloseTo(0, 9)
    const { most, least } = run(m, p, 8, () => 1)
    expect(least).toBeGreaterThanOrEqual(0)
    expect(most).toBeLessThan((CATCH_RATE + 0.3) * WALL)
    expect(m.lag).toBe(0)
  })

  test('a whirl calms to a stand', () => {
    const p = pair()
    const m = newPairMotion(p, 0, true)
    const fast = pairPeriod(p) * 2
    run(m, p, 4, () => fast)
    expect(m.run).toBe(0)
    const { most, least } = run(m, p, 1, () => fast)
    expect(Math.max(Math.abs(most), Math.abs(least))).toBeLessThan(1e-6)
  })

  test('a fall from the fastest clock to the slowest never jumps, never runs back and ends in the true place', () => {
    for (const e of [0, 0.6]) {
      const p = pair({ regime: 'mid', a0: 1, sep: 1, e })
      const m = newPairMotion(p, 0, true)
      const fast = pairPeriod(p) * 2
      run(m, p, 3, () => fast)
      const slow = 1e-7
      const { most, least } = run(m, p, 10, (s) => Math.max(slow, fast * Math.exp(-s * 6)))
      expect(least).toBeGreaterThanOrEqual(-1e-6)
      /* No frame turns it further than the calmest whirl that is still drawn. */
      expect(most).toBeLessThan(TAU * WALL)
      expect(m.lag).toBe(0)
      expect(turned(m.mean, pairAnomaly(p, m.t))).toBeCloseTo(0, 9)
    }
  })

  test('a pause holds it, and a clock that slips back a hair does not send it round', () => {
    const p = pair()
    const m = newPairMotion(p, 500)
    run(m, p, 0.5, () => 1)
    const held = m.mean
    expect(m.lag).toBeLessThan(0)
    run(m, p, 2, () => 0)
    expect(m.mean).toBe(held)
    const on = newPairMotion(p, 500, true)
    run(on, p, 1, () => 1)
    stepPairMotion(on, p, { t: on.t - 1e-6, wall: WALL, open: 0.5 })
    expect(on.lag).toBeGreaterThan(-1e-3)
  })

  test('reduced motion puts it in place at once', () => {
    const p = pair()
    const m = newPairMotion(p, 500)
    run(m, p, WALL, () => 1, 1, true)
    expect(m.lag).toBe(0)
  })

  test('the calm share falls once, from whole to nothing', () => {
    expect(calmShare(0.4)).toBe(1)
    expect(calmShare(1)).toBe(0)
    expect(calmShare(0.6)).toBeGreaterThan(calmShare(0.8))
  })
})

describe('a pair that changes', () => {
  test('a death and a common envelope ease the stars to their new places', () => {
    const born = pair({ regime: 'mid', a0: 1.2, sep: 1.2, e: 0.5, mA: 20, mB: 6 })
    const sunk = { ...born, stage: 'commonEnvelope' as const, sep: 0.36 }
    const dead = { ...sunk, stage: 'accreting' as const, mA: 1.5 }
    const m = newPairMotion(born, 0, true)
    const [last, now] = [emptyPlaces(), emptyPlaces()]
    pairDrawnInto(last, m, born, 200, DISCS)
    const apart = last.sep
    let t = 0
    for (const p of [sunk, dead]) {
      for (let k = 0; k < 600; k++) {
        t += WALL
        stepPairMotion(m, p, { t, wall: WALL, open: 1 })
        pairDrawnInto(now, m, p, 200, DISCS)
        expect(Math.hypot(now.ax - last.ax, now.ay - last.ay) * 200).toBeLessThan(5)
        expect(Math.hypot(now.bx - last.bx, now.by - last.by) * 200).toBeLessThan(5)
        Object.assign(last, now)
      }
      if (p === sunk) {
        expect(now.sep * 200).toBeCloseTo(ENVELOPE_SHARE * (DISCS.a + DISCS.b), 1)
      }
    }
    expect(now.sep).toBeLessThan(apart)
    expect(now.sep * 200).toBeGreaterThan(DISCS.a + DISCS.b)
  })
})

describe('at any zoom', () => {
  test('discs never touch, and the pair never draws nearer on the way in', () => {
    const p = pair({ regime: 'mid', a0: 1, sep: 1, e: 0.6 })
    const m = newPairMotion(p, 0, true)
    for (const mean of [0, 0.5, 1, 2, Math.PI]) {
      m.mean = mean
      let last = 0
      for (let zoom = 1; zoom < 400; zoom *= 1.05) {
        const px = pairDrawnInto(emptyPlaces(), m, p, zoom, DISCS).sep * zoom
        expect(px).toBeGreaterThanOrEqual(DISCS.a + DISCS.b + PAIR_GAP_PX - 1e-9)
        expect(px).toBeGreaterThanOrEqual(last - 1e-9)
        last = px
      }
    }
    expect(nearestOf(m.shape) * 400).toBeGreaterThan(DISCS.a + DISCS.b + PAIR_GAP_PX)
    expect(pairShapeAt(m, 400, DISCS)).toEqual(m.shape)
  })

  test('no zoom swings a pair round: only its distance grows', () => {
    for (const e of [0.1, 0.35, 0.6]) {
      const p = pair({ e })
      const m = newPairMotion(p, 0, true)
      for (let mean = 0; mean < 6.3; mean += 0.3) {
        m.mean = mean
        const near = pairDrawnInto(emptyPlaces(), m, p, 4000, DISCS)
        for (let zoom = 1; zoom < 400; zoom *= 1.2) {
          const at = pairDrawnInto(emptyPlaces(), m, p, zoom, DISCS)
          expect(at.ux).toBeCloseTo(near.ux, 6)
          expect(at.uy).toBeCloseTo(near.uy, 6)
        }
      }
    }
  })

  test('past Z0 no zoom moves a star in its world', () => {
    const p = pair({ stage: 'accreting', sep: 0.02 })
    const m = newPairMotion(p, 0, true)
    const [one, two] = [emptyPlaces(), emptyPlaces()]
    pairDrawnInto(one, m, p, 400, DISCS)
    pairDrawnInto(two, m, p, 4000, { a: DISCS.a * 10, b: DISCS.b * 10 })
    expect(two.ax).toBeCloseTo(one.ax, 12)
    expect(two.by).toBeCloseTo(one.by, 12)
  })
})

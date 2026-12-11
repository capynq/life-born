import { describe, expect, test } from 'bun:test'
import { AU_PER_X } from '../src/systems/constants'
import { aimCometInto, barkerD, cometAtInto, cometDisplayOffsetInto, cometDrawnOffsetInto, cometPathPointsInto, cometAtTimeInto, emptyAim, emptyCometState, yearsBeforeHit, type CometTarget } from '../src/systems/comet'
import { hazardRow } from '../src/systems/bombardment'
import { displayOffsetInto } from '../src/systems/display'
import { drawnOffsetInto } from '../src/systems/drawn'
import { impactorsOfBin, scratchImpactors } from '../src/systems/impactor'
import { YEARS_PER_GAME_SECOND } from '../src/systems/star'
import type { Offset } from '../src/systems/types'

const MU = 4 * Math.PI * Math.PI

interface Hit {
  target: CometTarget
  approach: number
  epoch: number
}

function hitsOf(seeds: readonly number[], want: number): Hit[] {
  const out: Hit[] = []
  const impactors = scratchImpactors()
  const perSeed = Math.ceil(want / seeds.length)
  for (const seed of seeds) {
    let got = 0
    for (let sysId = 1; got < perSeed && sysId < 100_000; sysId++) {
      const row = hazardRow(seed, sysId)
      for (let bin = 0; bin < 40; bin++) {
        const n = impactorsOfBin(row, bin, 0, bin % 5 === 0, impactors)
        for (let k = 0; k < n; k++) {
          const planet = row.planets.find((p) => p.index === impactors[k].slot)
          if (planet !== undefined) {
            out.push({ target: planet, approach: impactors[k].approach, epoch: bin + 1 + k * 1e-3 + sysId * 0.37 })
            got++
          }
        }
      }
    }
  }
  return out
}

describe('the comet path ends on its target', () => {
  test('for 1,000 generated hits over seeds 1 to 3 the path’s last position is the planet’s drawn and displayed position at the hit', () => {
    const hits = hitsOf([1, 2, 3], 1000).slice(0, 1000)
    expect(hits.length).toBe(1000)
    const aim = emptyAim()
    const drawn: Offset = { dx: 0, dy: 0 }
    const planet: Offset = { dx: 0, dy: 0 }
    let worst = 0
    for (const { target, approach, epoch } of hits) {
      aimCometInto(aim, target, epoch, approach)
      cometDrawnOffsetInto(drawn, aim, 0)
      drawnOffsetInto(planet, target.x, target.e, target.omega, target.m0, target.period, epoch)
      worst = Math.max(worst, Math.abs(drawn.dx - planet.dx), Math.abs(drawn.dy - planet.dy))
      cometDisplayOffsetInto(drawn, aim, 0)
      displayOffsetInto(planet, target.x, target.e, target.omega, target.m0, target.period, epoch)
      worst = Math.max(worst, Math.abs(drawn.dx - planet.dx), Math.abs(drawn.dy - planet.dy))
    }
    expect(worst).toBeLessThan(1e-9)
  })

  test('on the time clock the planets use: at t = hit epoch the comet is at the planet, years before are game-s times the year rate', () => {
    const { target, approach, epoch } = hitsOf([2], 20)[0]
    const aim = aimCometInto(emptyAim(), target, epoch, approach)
    expect(yearsBeforeHit(aim, epoch)).toBe(0)
    expect(yearsBeforeHit(aim, epoch - 3)).toBeCloseTo(3 * YEARS_PER_GAME_SECOND, 3)
    const now = emptyCometState()
    cometAtTimeInto(now, aim, epoch)
    expect(now.yearsToHit).toBe(0)
    expect(now.rAU).toBeCloseTo(aim.rEndAU, 9)
  })
})

describe('the path is a parabola walked by Barker’s equation', () => {
  const hits = hitsOf([1, 3], 200)

  test('the distance only falls on the way in, to the hit; the heading turns one way; it grows without bound going back', () => {
    const aim = emptyAim()
    const at = emptyCometState()
    for (const { target, approach, epoch } of hits.slice(0, 120)) {
      aimCometInto(aim, target, epoch, approach)
      let last = Infinity
      let lastAngle = NaN
      let turned = 0
      for (let i = 0; i <= 400; i++) {
        const years = 3e6 * Math.pow(1 - i / 400, 4)
        cometAtInto(at, aim, years)
        expect(Number.isFinite(at.dx) && Number.isFinite(at.dy) && Number.isFinite(at.rAU)).toBe(true)
        expect(at.rAU).toBeLessThanOrEqual(last * (1 + 1e-12))
        last = at.rAU
        expect(Math.hypot(at.tx, at.ty)).toBeCloseTo(1, 12)
        expect(Math.hypot(at.dx, at.dy) * AU_PER_X).toBeCloseTo(at.rAU, 9)
        const angle = Math.atan2(at.ty, at.tx)
        if (!Number.isNaN(lastAngle)) {
          const step = Math.atan2(Math.sin(angle - lastAngle), Math.cos(angle - lastAngle))
          turned += step * aim.sweep
          expect(step * aim.sweep).toBeGreaterThanOrEqual(-1e-9)
        }
        lastAngle = angle
      }
      expect(turned).toBeGreaterThan(0)
      expect(turned).toBeLessThan(Math.PI)
      cometAtInto(at, aim, 1e9)
      expect(at.rAU).toBeGreaterThan(1e5)
      cometAtInto(at, aim, 1e18)
      expect(Number.isFinite(at.rAU)).toBe(true)
      expect(at.rAU).toBeGreaterThan(1e10)
    }
  })

  test('the speed along the path is the parabolic one, sqrt(2 mu / r), for any star mass', () => {
    const aim = emptyAim()
    const a = emptyCometState()
    const b = emptyCometState()
    for (const suns of [0.3, 1, 4]) {
      for (const { target, approach, epoch } of hits.slice(0, 40)) {
        aimCometInto(aim, target, epoch, approach, suns)
        for (const years of [40, 6, 1.2, 0.05]) {
          const eps = Math.min(years * 1e-5, 1e-4)
          cometAtInto(a, aim, years + eps)
          cometAtInto(b, aim, years - eps)
          const speed = (Math.hypot(a.dx - b.dx, a.dy - b.dy) * AU_PER_X) / (2 * eps)
          cometAtInto(a, aim, years)
          const parabolic = Math.sqrt((2 * MU * suns) / a.rAU)
          expect(Math.abs(speed / parabolic - 1)).toBeLessThan(1e-4)
        }
      }
    }
  })

  test('the cubic is solved to the root, for large and small arguments of either sign', () => {
    for (const w of [-1e15, -1e6, -3.5, -1e-9, 0, 1e-9, 0.4, 2, 77, 1e8, 1e15]) {
      const d = barkerD(w)
      expect(Math.abs(d + (d * d * d) / 3 - w)).toBeLessThanOrEqual(1e-12 * Math.max(1, Math.abs(w)))
    }
  })

  test('the side and perihelion come from the approach unit: low half prograde, high half retrograde, q between 0.05 and 0.9 of the hit distance', () => {
    const { target, epoch } = hits[0]
    const aim = emptyAim()
    for (const approach of [0, 0.01, 0.25, 0.499999, 0.5, 0.75, 0.999999]) {
      aimCometInto(aim, target, epoch, approach)
      expect(aim.sweep).toBe(approach < 0.5 ? 1 : -1)
      expect(aim.q).toBeGreaterThanOrEqual(0.05 * aim.rEndAU * (1 - 1e-12))
      expect(aim.q).toBeLessThan(0.9 * aim.rEndAU)
    }
  })

  test('no NaN for extreme eccentricity, orbit size and approach', () => {
    const aim = emptyAim()
    const at = emptyCometState()
    const drawn: Offset = { dx: 0, dy: 0 }
    const points = new Float64Array(2 * 50)
    for (const x of [1e-3, 0.2, 1, 30, 1e3]) {
      for (const e of [0, 0.3, 0.9, 0.999]) {
        for (const approach of [0, 0.4999999, 0.5, 0.9999999]) {
          const target: CometTarget = { x, e, omega: 1.3, m0: 2.9, period: 60 + 600 * Math.pow(x, 1.5) }
          for (const epoch of [0, 17.25, 1e5]) {
            aimCometInto(aim, target, epoch, approach, 0.1)
            for (const years of [-5, 0, 1e-9, 3, 1e4, 1e9]) {
              cometAtInto(at, aim, years)
              cometDrawnOffsetInto(drawn, aim, years)
              expect(Number.isFinite(at.dx + at.dy + at.rAU + at.tx + at.ty + drawn.dx + drawn.dy)).toBe(true)
            }
            cometPathPointsInto(points, 50, aim, 100, 0)
            expect(points.every(Number.isFinite)).toBe(true)
          }
        }
      }
    }
  })

  test('the dotted path runs from the far end to the hit and its last point is the target', () => {
    const { target, approach, epoch } = hits[3]
    const aim = aimCometInto(emptyAim(), target, epoch, approach)
    const points = new Float64Array(2 * 12)
    cometPathPointsInto(points, 12, aim, 30, 0)
    const planet: Offset = { dx: 0, dy: 0 }
    drawnOffsetInto(planet, target.x, target.e, target.omega, target.m0, target.period, epoch)
    expect(points[22]).toBeCloseTo(planet.dx, 9)
    expect(points[23]).toBeCloseTo(planet.dy, 9)
    const far = Math.hypot(points[0], points[1])
    const near = Math.hypot(points[20], points[21])
    expect(far).toBeGreaterThan(near)
  })

  test('a pinned sample', () => {
    const target: CometTarget = { x: 1, e: 0.2, omega: 0.7, m0: 1.1, period: 660 }
    const aim = aimCometInto(emptyAim(), target, 100, 0.3, 1)
    const at = emptyCometState()
    const out: number[] = []
    for (const years of [0, 0.5, 3, 25, 400]) {
      cometAtInto(at, aim, years)
      out.push(at.rAU, at.dx, at.dy)
    }
    const got = [aim.q, aim.sweep, aim.phiPeri, aim.dEnd, aim.scaleYears, ...out]
    got.forEach((value, i) => expect(value).toBeCloseTo(PINNED[i], 9))
  })
})

const PINNED = [
  1.692942817916404, 1, 4.515108960739943, -0.8864052604279182, 0.4957909139180667, 3.023112174850722, -1.1163543997588463, 0.086118501000673, 4.708455740579678, -1.5451891668540656, 0.8083821637841335, 11.637752788946141, -2.3813972920991526, 3.5926940258434863, 47.13909587106082, -3.1951133610801357, 17.164069788344378, 303.7841159456391, 5.380323535963993, 112.38391910667214,
]

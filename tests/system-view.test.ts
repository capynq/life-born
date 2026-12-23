import { giantSizeAt } from '../src/render/starSize'
import { describe, expect, test } from 'bun:test'
import { Flag, Kind } from '../src/sim/bodies'
import { R_IN, WORLD_PER_X, displayOffset, displayRadius, drawnOffsetInto, orbitOffset, systemReachWorld, SYSTEM_REACH_BOUND_WORLD, generateSystem, hostIsStar, planetPeriod, starSystemSeed, systemOfStar } from '../src/systems'
import { planetAnchorInto, planetRadiusPx } from '../src/render/planets'
import { markerReachPx, SYSTEM_DRAW_CAP } from '../src/render/scene'
import { STAR_SIZE } from '../src/render/star.constants'
import { starReachPx } from '../src/render/starDisc'
import { Camera, MAX_PX_PER_WORLD_CSS } from '../src/render/camera'
import { ART_SCALE } from '../src/config'

const TAU = 2 * Math.PI

describe('display mapping', () => {
  test('displayRadius is monotonic and the innermost orbit is outside the inner radius', () => {
    let previous = -Infinity
    for (let r = 0; r <= 100; r += 0.01) {
      const d = displayRadius(r)
      expect(d).toBeGreaterThan(previous - 1e-12)
      previous = d
    }
    expect(displayRadius(0.03)).toBeGreaterThan(R_IN)
    expect(R_IN).toBe(0.25)
  })

  test('displayOffset keeps the angle of orbitOffset and sets the length to displayRadius of the true radius', () => {
    const cases = [
      { x: 0.05, e: 0.1, omega: 0.4, m0: 1.2, period: planetPeriod(0.05) },
      { x: 1.3, e: 0.3, omega: 2.5, m0: 4.0, period: planetPeriod(1.3) },
      { x: 9, e: 0, omega: 5.9, m0: 0.1, period: planetPeriod(9) },
    ]
    for (const c of cases) {
      for (let k = 0; k < 50; k++) {
        const t = (k * c.period) / 50
        const raw = orbitOffset(c.x, c.e, c.omega, c.m0, c.period, t)
        const shown = displayOffset(c.x, c.e, c.omega, c.m0, c.period, t)
        const rawLen = Math.hypot(raw.dx, raw.dy)
        const shownLen = Math.hypot(shown.dx, shown.dy)
        expect(Math.atan2(shown.dy, shown.dx) - Math.atan2(raw.dy, raw.dx)).toBeCloseTo(0, 9)
        expect(shownLen).toBeCloseTo(displayRadius(rawLen / WORLD_PER_X), 9)
      }
    }
  })

  test('the system reach stays under the bound for 2000 seeds', () => {
    for (let seed = 1; seed <= 2000; seed++) {
      expect(systemReachWorld(generateSystem(seed))).toBeLessThanOrEqual(SYSTEM_REACH_BOUND_WORLD)
    }
  })
})

describe('star seeds and host helpers', () => {
  test('the per-star seed is deterministic for (world seed, id) and differs across ids', () => {
    expect(starSystemSeed(42, 7)).toBe(starSystemSeed(42, 7))
    expect(starSystemSeed(42, 7)).not.toBe(starSystemSeed(42, 8))
    expect(starSystemSeed(42, 7)).not.toBe(starSystemSeed(43, 7))
    expect(systemOfStar(42, 7)).toEqual(systemOfStar(42, 7))
  })

  test('the host check', () => {
    expect(hostIsStar(Kind.Star)).toBe(true)
    expect(hostIsStar(Kind.WhiteDwarf)).toBe(false)
  })
})

describe('ring and hover radius', () => {
  test('the drawn star core and the ring reach stay bounded at max zoom', () => {
    const maxZoom = new Camera().maxZoom
    const view = (flags: number) => ({ radius: [1000], mass: [1e6], flags: [flags], life: [1], id: [1] })
    const star = starReachPx(view(0), 0, maxZoom, 1)
    expect(star).toBeLessThanOrEqual(STAR_SIZE.most)
    expect(markerReachPx(star, 2, 4)).toBeLessThanOrEqual(STAR_SIZE.most + 2)
    const giant = starReachPx(view(Flag.Giant), 0, maxZoom, 1)
    expect(giant).toBeLessThanOrEqual(giantSizeAt(1, 1e6, maxZoom))
    expect(markerReachPx(giant, 2, 4)).toBeLessThanOrEqual(giantSizeAt(1, 1e6, maxZoom) + 2)
  })

  test('the system draw cap is 24 and the max zoom is 1200 css px per world', () => {
    expect(SYSTEM_DRAW_CAP).toBe(24)
    expect(MAX_PX_PER_WORLD_CSS).toBe(1200)
    expect(ART_SCALE).toBeGreaterThan(0)
  })
})

describe('planet anchors', () => {
  test('a planet anchor is the star position plus its display offset scaled by pixels per world', () => {
    const spec = generateSystem(starSystemSeed(1, 5))
    const p = spec.planets[0] ?? generateSystem(3).planets[0]
    const anchor = planetAnchorInto({ x: 0, y: 0 }, 100, 50, 20, p, 2)
    const offset = drawnOffsetInto({ dx: 0, dy: 0 }, p.x, p.e, p.omega, p.m0, p.period, 2)
    expect(anchor.x).toBeCloseTo(100 + offset.dx * 20, 9)
    expect(anchor.y).toBeCloseTo(50 + offset.dy * 20, 9)
    expect(planetRadiusPx(p.radiusEarth)).toBeGreaterThanOrEqual(1)
    expect(TAU).toBeGreaterThan(0)
  })
})

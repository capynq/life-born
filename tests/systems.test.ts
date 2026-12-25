import { describe, expect, test } from 'bun:test'
import { LIMITS } from '../src/config'
import {
  AU_PER_X,
  MIN_PERIOD,
  ORBIT_CACHE_CAP,
  P0,
  SYSTEM_CACHE_CAP,
  WORLD_PER_X,
  generateSystem,
  orbitOffset,
  planetPeriod,
  planetState,
  solveKepler,
  starLight,
  type PlanetSpec,
} from '../src/systems'

const TAU = 2 * Math.PI

function residual(E: number, M: number, e: number): number {
  const r = E - e * Math.sin(E) - M
  return r - TAU * Math.round(r / TAU)
}

function spec(overrides: Partial<PlanetSpec>): PlanetSpec {
  return {
    name: 'test b',
    index: 0,
    x: 1,
    e: 0,
    omega: 0,
    m0: 0,
    period: P0,
    composition: 'rocky',
    massEarth: 1,
    radiusEarth: 1,
    wet: false,
    moons: [],
    ...overrides,
  }
}

describe('solveKepler', () => {
  test('the residual of Kepler equation is below 1e-10 for e in [0, 0.9]', () => {
    for (const e of [0, 0.1, 0.3, 0.6, 0.8, 0.9]) {
      for (let k = -40; k <= 40; k++) {
        const M = (k / 40) * 10
        expect(Math.abs(residual(solveKepler(M, e), M, e))).toBeLessThan(1e-10)
      }
    }
  })
})

describe('orbitOffset', () => {
  test('the offset is periodic with the planet period', () => {
    const period = 600
    for (const t of [0, 37, 123.4, 555]) {
      const a = orbitOffset(1.3, 0.4, 0.7, 1.1, period, t)
      const b = orbitOffset(1.3, 0.4, 0.7, 1.1, period, t + period)
      expect(Math.abs(a.dx - b.dx)).toBeLessThan(1e-9)
      expect(Math.abs(a.dy - b.dy)).toBeLessThan(1e-9)
    }
  })

  test('the distance stays between x(1-e) and x(1+e)', () => {
    const x = 2
    const e = 0.5
    for (let t = 0; t < 600; t += 3) {
      const o = orbitOffset(x, e, 0.3, 0.9, 600, t)
      const r = Math.hypot(o.dx, o.dy)
      expect(r).toBeGreaterThanOrEqual(x * WORLD_PER_X * (1 - e) - 1e-9)
      expect(r).toBeLessThanOrEqual(x * WORLD_PER_X * (1 + e) + 1e-9)
    }
  })

  test('the offset does not depend on the star mass', () => {
    const p = spec({ x: 0.42, e: 0.1, omega: 1, m0: 2, period: 600 })
    const first = orbitOffset(p.x, p.e, p.omega, p.m0, p.period, 50)
    const low = planetState(p, 3)
    const high = planetState(p, 30)
    const second = orbitOffset(p.x, p.e, p.omega, p.m0, p.period, 50)
    expect(second).toEqual(first)
    expect(high.aAU).toBeCloseTo(low.aAU, 12)
    expect(high.aAU).toBeCloseTo(p.x * AU_PER_X, 12)
  })
})

describe('generateSystem', () => {
  test('the same seed gives a deep-equal spec even after the cache evicts it', () => {
    const first = generateSystem(42)
    for (let i = 0; i <= SYSTEM_CACHE_CAP; i++) {
      generateSystem(100000 + i)
    }
    const again = generateSystem(42)
    expect(again).not.toBe(first)
    expect(again).toEqual(first)
  })

  test('the spec and pair orbit caches hold every live host at the body cap', () => {
    expect(SYSTEM_CACHE_CAP).toBeGreaterThan(LIMITS.maxBodies)
    expect(ORBIT_CACHE_CAP).toBeGreaterThan(LIMITS.maxBodies)
  })

  test('a second pass over a body cap of hosts reads every spec from the cache', () => {
    const first = Array.from({ length: LIMITS.maxBodies }, (_, i) => generateSystem(500000 + i))
    expect(first.every((spec, i) => generateSystem(500000 + i) === spec)).toBe(true)
  })

  test('different seeds give different systems', () => {
    expect(generateSystem(7)).not.toEqual(generateSystem(8))
  })

  test('the share of empty systems over 2000 seeds is between 10% and 20%', () => {
    let empty = 0
    for (let seed = 1; seed <= 2000; seed++) {
      if (generateSystem(seed).planets.length === 0) {
        empty++
      }
    }
    expect(empty / 2000).toBeGreaterThanOrEqual(0.1)
    expect(empty / 2000).toBeLessThanOrEqual(0.2)
  })

  test('planet periods follow min_period + P0 x^1.5 and rise strictly with x', () => {
    for (let seed = 1; seed <= 300; seed++) {
      for (const p of generateSystem(seed).planets) {
        expect(p.period).toBeCloseTo(MIN_PERIOD + P0 * Math.pow(p.x, 1.5), 9)
      }
    }
    expect(planetPeriod(0.03)).toBeGreaterThan(MIN_PERIOD)
    expect(planetPeriod(0.03)).toBeLessThan(planetPeriod(0.031))
  })

  test('the innermost planet orbits in at least 3 real seconds at 20x (60 game seconds)', () => {
    expect(planetPeriod(0.03)).toBeGreaterThanOrEqual(60)
    expect(planetPeriod(0.03) / 20).toBeGreaterThanOrEqual(3)
  })

  test('the first planet lies in the inner range [0.03, 0.25], or closer for a hot Jupiter or an ultra-short-period rock', () => {
    for (let seed = 1; seed <= 500; seed++) {
      const planets = generateSystem(seed).planets.filter((p) => p.wide !== true)
      if (planets.length > 0) {
        expect(planets[0].x).toBeGreaterThanOrEqual(0.003)
        expect(planets[0].x).toBeLessThanOrEqual(0.25)
        if (planets[0].x < 0.03) {
          expect(planets[0].composition === 'hotJupiter' || planets[0].composition === 'rocky').toBe(true)
        }
      }
    }
  })

  test('moons follow the 10 s floor and planets have ordered x values', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const { planets } = generateSystem(seed)
      planets.forEach((p, i) => {
        if (i > 0) {
          expect(p.x).toBeGreaterThan(planets[i - 1].x)
        }
        for (const m of p.moons) {
          expect(m.period).toBeGreaterThanOrEqual(10)
          expect(m.xm).toBeGreaterThanOrEqual(0.02)
          expect(m.xm).toBeLessThanOrEqual(0.15)
        }
      })
    }
  })
})

describe('starLight', () => {
  test('the habitable zone inner edge is below the outer edge, and a Sun-like zone is inside the frost line', () => {
    for (const gameMass of [3, 12, 30]) {
      const light = starLight(gameMass)
      expect(light.hzInnerAU).toBeLessThan(light.hzOuterAU)
    }
    expect(starLight(12).hzOuterAU).toBeLessThan(starLight(12).frostAU)
  })

  test('luminosity grows with mass and the zone distances scale with its square root, while the frost line stays at 2.7 AU', () => {
    const low = starLight(3)
    const high = starLight(30)
    expect(high.lum).toBeGreaterThan(low.lum)
    expect(high.hzOuterAU / low.hzOuterAU).toBeCloseTo(Math.sqrt(high.lum / low.lum), 9)
    expect(high.frostAU).toBe(low.frostAU)
  })
})

describe('planetState classification', () => {
  test('a hot rocky planet is lava', () => {
    const state = planetState(spec({ x: 0.01, composition: 'rocky' }), 12)
    expect(state.tempK).toBeGreaterThan(1000)
    expect(state.cls).toBe('lava')
  })

  test('a rocky planet in the habitable zone is ocean, temperate or desert', () => {
    const wet = planetState(spec({ x: 0.42, composition: 'rocky', wet: true, massEarth: 1 }), 12)
    const heavyWet = planetState(spec({ x: 0.42, composition: 'rocky', wet: true, massEarth: 4 }), 12)
    const dry = planetState(spec({ x: 0.42, composition: 'rocky', wet: false }), 12)
    expect(wet.inHabitableZone).toBe(true)
    expect(wet.cls).toBe('temperate')
    expect(heavyWet.cls).toBe('ocean')
    expect(dry.cls).toBe('desert')
    expect(['ocean', 'temperate', 'desert']).toContain(wet.cls)
  })

  test('a cold rocky planet is frozen and a cold icy planet is frozen', () => {
    expect(planetState(spec({ x: 2, composition: 'rocky' }), 12).cls).toBe('frozen')
    expect(planetState(spec({ x: 2, composition: 'icy' }), 12).cls).toBe('frozen')
  })

  test('a cold heavy rocky planet outside the habitable zone is a super-earth', () => {
    const state = planetState(spec({ x: 0.6, composition: 'rocky', massEarth: 5 }), 12)
    expect(state.inHabitableZone).toBe(false)
    expect(state.tempK).toBeGreaterThan(200)
    expect(state.cls).toBe('super-earth')
  })

  test('giants keep their class', () => {
    expect(planetState(spec({ x: 1.5, composition: 'gasGiant' }), 12).cls).toBe('gas-giant')
    expect(planetState(spec({ x: 5, composition: 'iceGiant' }), 12).cls).toBe('ice-giant')
  })

  test('the same rocky planet at x=0.3 is frozen around a mass-3 star and hot or desert around a mass-30 star', () => {
    const p = spec({ x: 0.3, composition: 'rocky' })
    expect(planetState(p, 3).cls).toBe('frozen')
    expect(['desert', 'lava']).toContain(planetState(p, 30).cls)
  })

  test('over 500 seeds at mass 30 there is at least one lava planet, and at mass 12 there is at least one HZ planet', () => {
    let lava30 = 0
    let hz12 = 0
    for (let seed = 1; seed <= 500; seed++) {
      const system = generateSystem(seed)
      for (const p of system.planets) {
        if (planetState(p, 30).cls === 'lava') {
          lava30++
        }
        if (planetState(p, 12).inHabitableZone) {
          hz12++
        }
      }
    }
    expect(lava30).toBeGreaterThan(0)
    expect(hz12).toBeGreaterThan(0)
  })

  test('the habitable zone in x units scales as sqrt(L)', () => {
    const low = starLight(3)
    const high = starLight(30)
    expect(high.hzInnerX / low.hzInnerX).toBeCloseTo(Math.sqrt(high.lum / low.lum), 9)
    expect(high.hzOuterX / low.hzOuterX).toBeCloseTo(Math.sqrt(high.lum / low.lum), 9)
    expect(starLight(12).frostX).toBeCloseTo(1, 12)
  })
})

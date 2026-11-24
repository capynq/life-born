import { describe, expect, test } from 'bun:test'
import { P0, generateSystem, lightOfLum, planetStateFor, starLight, type PlanetSpec } from '../src/systems'
import { barrenMask, formsWith } from '../src/systems/formation'
import { GAME_MASS_PER_SUN } from '../src/systems/star'
import { HOT_CLEAR_X } from '../src/systems/variety'
import { isHabitable, holdsHiddenOcean } from '../src/systems/habitability'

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

const SUN = lightOfLum(1)
const RED_DWARF = lightOfLum(Math.pow(0.3, 3.5))
const SYSTEMS = 6000

function allPlanets(): PlanetSpec[] {
  const out: PlanetSpec[] = []
  for (let id = 1; id <= SYSTEMS; id++) {
    out.push(...generateSystem(id).planets)
  }
  return out
}

describe('generator: the new kinds', () => {
  const planets = allPlanets()

  test('sub-Neptunes are 2 to 15 Earth masses and 2 to 4 Earth radii, with no moon count beyond a rocky planet', () => {
    const subs = planets.filter((p) => p.composition === 'subNeptune')
    expect(subs.length / planets.length).toBeGreaterThan(0.15)
    expect(subs.length / planets.length).toBeLessThan(0.3)
    for (const p of subs) {
      expect(p.massEarth).toBeGreaterThanOrEqual(2)
      expect(p.massEarth).toBeLessThanOrEqual(15)
      expect(p.radiusEarth).toBeGreaterThanOrEqual(2)
      expect(p.radiusEarth).toBeLessThanOrEqual(4.1)
      expect(p.wet).toBe(false)
      expect(p.moons.length).toBeLessThanOrEqual(2)
    }
  })

  test('hot Jupiters are the innermost slot, inside 0.1 AU, puffy, circular and moonless; about 2% of systems carry one', () => {
    const hot: PlanetSpec[] = []
    for (let id = 1; id <= SYSTEMS; id++) {
      const system = generateSystem(id)
      for (const p of system.planets) {
        if (p.composition === 'hotJupiter') {
          expect(p.index).toBe(0)
          expect(system.planets[1]?.x ?? Infinity).toBeGreaterThan(p.x)
          hot.push(p)
        }
      }
    }
    expect(hot.length / SYSTEMS).toBeGreaterThan(0.012)
    expect(hot.length / SYSTEMS).toBeLessThan(0.03)
    for (const p of hot) {
      expect(p.x * 2.7).toBeLessThan(0.1)
      expect(p.massEarth).toBeGreaterThanOrEqual(100)
      expect(p.massEarth).toBeLessThanOrEqual(1000)
      expect(p.radiusEarth).toBeGreaterThan(12)
      expect(p.e).toBeLessThan(0.07)
      expect(p.moons).toEqual([])
    }
  })

  test('the gas giant radius law meets the ice giant at 30 Earth masses and never exceeds Jupiter plateau', () => {
    const giants = planets.filter((p) => p.composition === 'gasGiant')
    const ice = planets.filter((p) => p.composition === 'iceGiant')
    const near30 = giants.filter((p) => p.massEarth < 32)
    expect(near30.length).toBeGreaterThan(0)
    for (const p of near30) {
      expect(p.radiusEarth).toBeCloseTo(3.9 * Math.sqrt(p.massEarth / 17), 6)
    }
    for (const p of giants) {
      expect(p.radiusEarth).toBeLessThanOrEqual(11 * Math.pow(p.massEarth / 318, 0.05) + 1e-9)
    }
    for (const p of ice) {
      expect(p.radiusEarth).toBeCloseTo(3.9 * Math.sqrt(p.massEarth / 17), 6)
    }
  })

  test('some innermost rocks sit close enough to turn lava around a dim star', () => {
    const closest = planets.filter((p) => p.index === 0 && p.composition === 'rocky' && p.x < 0.03)
    expect(closest.length).toBeGreaterThan(SYSTEMS * 0.02)
    const dim = lightOfLum(0.1)
    const lava = closest.filter((p) => planetStateFor(p, dim).tempK > 1000 && p.massEarth >= 0.2)
    expect(lava.length).toBeGreaterThan(0)
  })
})

describe('formation: hot Jupiters', () => {
  function hotSystems(): { sysId: number; hot: PlanetSpec; rest: PlanetSpec[] }[] {
    const out: { sysId: number; hot: PlanetSpec; rest: PlanetSpec[] }[] = []
    for (let id = 1; id <= SYSTEMS; id++) {
      const planets = generateSystem(id).planets
      if (planets[0]?.composition === 'hotJupiter') {
        out.push({ sysId: id, hot: planets[0], rest: planets.slice(1) })
      }
    }
    return out
  }
  const systems = hotSystems()
  const keepShare = (zRel: number, mass: number): number =>
    systems.filter((s) => formsWith(1, s.sysId, s.hot, zRel, mass)).length / systems.length

  test('about 0.7% of Sun-like stars at solar metals keep one, and richer stars gain, poorer lose', () => {
    const solar = keepShare(1, GAME_MASS_PER_SUN)
    expect(solar).toBeGreaterThan(0.2)
    expect(solar).toBeLessThan(0.5)
    expect(keepShare(2, GAME_MASS_PER_SUN)).toBeGreaterThan(solar)
    expect(keepShare(0.3, GAME_MASS_PER_SUN)).toBeLessThan(solar * 0.5)
  })

  test('red dwarfs keep far fewer', () => {
    expect(keepShare(1, 0.3 * GAME_MASS_PER_SUN)).toBeLessThan(0.25 * keepShare(1, GAME_MASS_PER_SUN))
  })

  test('a hot Jupiter that forms clears every other slot inside 0.4 AU and leaves the rest', () => {
    const formed = systems.filter((s) => formsWith(1, s.sysId, s.hot, 1.5, GAME_MASS_PER_SUN))
    expect(formed.length).toBeGreaterThan(10)
    for (const s of formed) {
      const bits = barrenMask(1, s.sysId, [s.hot, ...s.rest], 1.5, GAME_MASS_PER_SUN)
      for (const p of s.rest) {
        if (p.x < HOT_CLEAR_X) {
          expect((bits >>> p.index) & 1).toBe(1)
        } else if (formsWith(1, s.sysId, p, 1.5, GAME_MASS_PER_SUN)) {
          expect((bits >>> p.index) & 1).toBe(0)
        }
      }
      expect(bits & 1).toBe(0)
    }
  })

  test('a hot Jupiter that fails to form clears nothing', () => {
    const failed = systems.find((s) => !formsWith(1, s.sysId, s.hot, 1, 0.3 * GAME_MASS_PER_SUN))
    expect(failed).toBeDefined()
    if (failed !== undefined) {
      const bits = barrenMask(1, failed.sysId, [failed.hot, ...failed.rest], 1, 0.3 * GAME_MASS_PER_SUN)
      expect(bits & 1).toBe(1)
      for (const p of failed.rest) {
        if (formsWith(1, failed.sysId, p, 1, 0.3 * GAME_MASS_PER_SUN)) {
          expect((bits >>> p.index) & 1).toBe(0)
        }
      }
    }
  })
})

describe('classes: the new kinds', () => {
  test('sub-Neptunes and hot Jupiters keep their class at any temperature and are never habitable', () => {
    for (const light of [SUN, RED_DWARF]) {
      const sub = planetStateFor(spec({ composition: 'subNeptune', massEarth: 6, radiusEarth: 3, x: 0.4 }), light)
      expect(sub.cls).toBe('sub-neptune')
      expect(isHabitable(sub)).toBe(false)
      const hot = planetStateFor(spec({ composition: 'hotJupiter', massEarth: 300, radiusEarth: 14, x: 0.02 }), light)
      expect(hot.cls).toBe('hot-jupiter')
      expect(isHabitable(hot)).toBe(false)
    }
  })

  test('a wet world of half an Earth mass or more beyond the cold edge is an icy ocean world, rock or ice, at any star', () => {
    for (const composition of ['rocky', 'icy'] as const) {
      for (const light of [SUN, RED_DWARF, lightOfLum(10)]) {
        const x = (light.hzOuterAU * 1.5) / 2.7
        const wet = planetStateFor(spec({ composition, wet: true, massEarth: 0.8, x }), light)
        expect(wet.cls).toBe('icy-ocean')
        expect(isHabitable(wet)).toBe(false)
        expect(holdsHiddenOcean(wet)).toBe(true)
        expect(planetStateFor(spec({ composition, wet: true, massEarth: 0.3, x }), light).cls).not.toBe('icy-ocean')
        expect(planetStateFor(spec({ composition, wet: false, massEarth: 0.8, x }), light).cls).not.toBe('icy-ocean')
      }
    }
  })

  test('icy worlds follow the same rules as rock: tiny ones are barren, hot ones lose their ice', () => {
    const star = lightOfLum(10)
    const zone = (star.hzInnerAU + star.hzOuterAU) / 2 / 2.7
    expect(planetStateFor(spec({ composition: 'icy', wet: true, massEarth: 0.15, x: zone }), star).cls).toBe('barren')
    expect(planetStateFor(spec({ composition: 'icy', wet: true, massEarth: 1, x: zone }), star).cls).toBe('ocean')
    const hot = planetStateFor(spec({ composition: 'icy', wet: false, massEarth: 2, x: (star.hzInnerAU * 0.5) / 2.7 }), star)
    expect(hot.cls).toBe('desert')
    expect(planetStateFor(spec({ composition: 'icy', wet: false, massEarth: 2, x: 1.2 }), SUN).cls).toBe('frozen')
  })

  test('one frost line: every star has it at 2.7 AU, the composition cutoff', () => {
    for (const mass of [1, 4, 12, 40, 200]) {
      const light = starLight(mass)
      expect(light.frostAU).toBe(2.7)
      expect(light.frostX).toBe(1)
    }
    expect(lightOfLum(0.01).frostX).toBe(1)
    expect(lightOfLum(30).frostX).toBe(1)
  })
})

describe('tidal locking', () => {
  const zoneWorld = (light: ReturnType<typeof lightOfLum>, overrides: Partial<PlanetSpec> = {}): PlanetSpec =>
    spec({ composition: 'rocky', wet: true, massEarth: 1, x: ((light.hzInnerAU + light.hzOuterAU) / 2) / 2.7, ...overrides })

  test('a world in a red dwarf zone is locked and a Sun-like zone world is free', () => {
    expect(planetStateFor(zoneWorld(RED_DWARF), RED_DWARF).lock).toBe('locked')
    expect(planetStateFor(zoneWorld(SUN), SUN).lock).toBe('free')
    expect(planetStateFor(zoneWorld(lightOfLum(Math.pow(0.6, 3.5))), lightOfLum(Math.pow(0.6, 3.5))).lock).toBe('free')
  })

  test('Mercury sits just inside the lock radius of the Sun, and an eccentric orbit there is the 3:2 resonance', () => {
    expect(planetStateFor(spec({ x: 0.39 / 2.7 }), SUN).lock).toBe('locked')
    expect(planetStateFor(spec({ x: 0.39 / 2.7, e: 0.21 }), SUN).lock).toBe('resonant')
    expect(planetStateFor(spec({ x: 0.72 / 2.7 }), SUN).lock).toBe('free')
  })

  test('hot Jupiters are locked at any ordinary star', () => {
    expect(planetStateFor(spec({ composition: 'hotJupiter', massEarth: 300, radiusEarth: 14, x: 0.02 }), SUN).lock).toBe('locked')
  })

  test('a locked zone world is habitable only if massive enough to carry heat to its night side', () => {
    const big = planetStateFor(zoneWorld(RED_DWARF, { massEarth: 1 }), RED_DWARF)
    const small = planetStateFor(zoneWorld(RED_DWARF, { massEarth: 0.3 }), RED_DWARF)
    expect(big.cls).toBe('temperate')
    expect(isHabitable(big)).toBe(true)
    expect(small.cls).toBe('temperate')
    expect(small.nightFrozen).toBe(true)
    expect(isHabitable(small)).toBe(false)
    const free = planetStateFor(zoneWorld(SUN, { massEarth: 0.3 }), SUN)
    expect(isHabitable(free)).toBe(true)
  })
})

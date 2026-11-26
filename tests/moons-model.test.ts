import { describe, expect, test } from 'bun:test'
import { MOONS } from '../src/config'
import { AU_PER_X, ICY_OCEAN_MASS, P0, generateSystem, lightOfLum, planetStateFor, type Composition, type MoonSpec, type PlanetSpec } from '../src/systems'
import { ladderOf, MINDS_RUNG } from '../src/systems/life'
import {
  DARK_LIGHT,
  airRatio,
  candidatesOf,
  isMoonCandidate,
  moonCandidates,
  moonDrawSlot,
  moonFacts,
  moonFactsOf,
  moonKey,
  moonLadderOf,
  moonSlotStateOf,
  moonStateFor,
  moonTopRung,
  moonWetDraw,
  moonWetNow,
  nextMoonRung,
  rogueDrawSlot,
  rogueMode,
  rogueStateOf,
} from '../src/systems/moons'
import { starSystemSeed } from '../src/systems/seed'
import { specFor } from '../src/systems/specMemo'

/* Reference values: NASA NSSDCA fact sheets (nssdc.gsfc.nasa.gov/planetary/factsheet), read 2026-11-26. Planetary table: mass 10^24 kg (Earth 5.97, Jupiter 1898, Saturn 568), distance from the Sun 10^6 km (Earth 149.6, Jupiter 778.5, Saturn 1432.0). Earth sheet: volumetric mean radius 6371.000 km, density 5513. Jovian satellites: a 10^3 km, e, mean radius km, density (Io 421.8, 0.004, 1821.5, 3530; Europa 671.1, 0.009, 1560.8, 3010; Ganymede 1070.4, 0.001, 2631.2, 1940; Callisto 1882.7, 0.007, 2410.3, 1830). Saturnian: Titan 1221.87, 0.0292, 2575, 1880. Moon sheet: 0.3844 10^6 km, 0.0549, 1737.4 km, 3344. Moon orbits map to xm with Europa's at the heat normalisation's 0.085; parents sit at x = AU / AU_PER_X. */
const EARTH_MASS = 5.97
const EARTH_RADIUS_KM = 6371
const EARTH_DENSITY = 5513
const AU_KM = 149.6e6
const EUROPA_A_KM = 671.1e3
const XM_EUROPA = 0.085
const SUN = lightOfLum(1)

function planet(overrides: Partial<PlanetSpec>): PlanetSpec {
  return { name: 'test b', index: 0, x: 1, e: 0, omega: 0, m0: 0, period: P0, composition: 'rocky', massEarth: 1, radiusEarth: 1, wet: false, moons: [], ...overrides }
}

function parentAt(composition: Composition, massE24: number, distanceMKm: number): PlanetSpec {
  return planet({ composition, massEarth: massE24 / EARTH_MASS, x: (distanceMKm * 1e6) / AU_KM / AU_PER_X })
}

function moon(radiusKm: number, aKm: number, e: number): MoonSpec {
  return { name: 'test b I', xm: (XM_EUROPA * aKm) / EUROPA_A_KM, e, omega: 0, m0: 0, period: 10, radiusEarth: radiusKm / EARTH_RADIUS_KM }
}

const JUPITER = parentAt('gasGiant', 1898, 778.5)
const SATURN = parentAt('gasGiant', 568, 1432.0)
const EARTH = parentAt('rocky', 5.97, 149.6)

interface Reference {
  name: string
  parent: PlanetSpec
  spec: MoonSpec
  density: number
}

const REFERENCE: Record<string, Reference> = {
  io: { name: 'Io', parent: JUPITER, spec: moon(1821.5, 421.8e3, 0.004), density: 3530 },
  europa: { name: 'Europa', parent: JUPITER, spec: moon(1560.8, 671.1e3, 0.009), density: 3010 },
  ganymede: { name: 'Ganymede', parent: JUPITER, spec: moon(2631.2, 1070.4e3, 0.001), density: 1940 },
  callisto: { name: 'Callisto', parent: JUPITER, spec: moon(2410.3, 1882.7e3, 0.007), density: 1830 },
  titan: { name: 'Titan', parent: SATURN, spec: moon(2575, 1221.87e3, 0.0292), density: 1880 },
  moon: { name: 'the Moon', parent: EARTH, spec: moon(1737.4, 384.4e3, 0.0549), density: 3344 },
}

function read(ref: Reference, wet?: boolean) {
  const facts = moonFacts(1, ref.parent, ref.spec, 0)
  return { facts, state: moonStateFor(ref.parent, facts, SUN, wet ?? facts.wetByNature) }
}

describe('moon model: the reference moons under the Sun', () => {
  test('Io is volcanic: a giant moon past H23v, rock and airless', () => {
    const { facts, state } = read(REFERENCE.io)
    expect(facts.heat).toBeGreaterThan(MOONS.volcanicHeat)
    expect(facts.composition).toBe('rocky')
    expect(state.cls).toBe('volcanic')
    expect(state.mode).toBe(0)
    expect(state.air).toBe(false)
  })

  test('Europa is an ocean under ice in the heat band, with no air', () => {
    const { facts, state } = read(REFERENCE.europa)
    expect(facts.heat).toBeGreaterThanOrEqual(MOONS.oceanHeat)
    expect(facts.heat).toBeLessThan(MOONS.volcanicHeat)
    expect(Math.abs(facts.heat - 1)).toBeLessThan(0.01)
    expect(state.cls).toBe('icy-ocean')
    expect(state.mode).toBe(2)
    expect(state.air).toBe(false)
    expect(state.haze).toBe(false)
  })

  test('Ganymede keeps a radiogenic ocean (cold, but big) and holds no air', () => {
    const { facts, state } = read(REFERENCE.ganymede)
    expect(facts.heat).toBeLessThan(MOONS.oceanHeat)
    expect(facts.radiusEarth).toBeGreaterThanOrEqual(MOONS.radiogenicRadius)
    expect(state.cls).toBe('icy-ocean')
    expect(state.mode).toBe(2)
    expect(state.q).toBeLessThan(MOONS.airQ)
    expect(state.haze).toBe(false)
  })

  test('Callisto is frozen through: too cold and too small for an ocean', () => {
    const { facts, state } = read(REFERENCE.callisto)
    expect(facts.heat).toBeLessThan(MOONS.oceanHeat)
    expect(facts.radiusEarth).toBeLessThan(MOONS.radiogenicRadius)
    expect(state.cls).toBe('frozen')
    expect(state.mode).toBe(0)
    expect(state.air).toBe(false)
  })

  test('Titan keeps a radiogenic ocean and its air, which reads as haze', () => {
    const { facts, state } = read(REFERENCE.titan)
    expect(facts.heat).toBeLessThan(MOONS.oceanHeat)
    expect(facts.radiusEarth).toBeGreaterThanOrEqual(MOONS.radiogenicRadius)
    expect(state.q).toBeGreaterThanOrEqual(MOONS.airQ)
    expect(state.cls).toBe('icy-ocean')
    expect(state.mode).toBe(2)
    expect(state.air).toBe(true)
    expect(state.haze).toBe(true)
  })

  test('the Moon is barren and airless, wet or dry', () => {
    for (const wet of [false, true]) {
      const { facts, state } = read(REFERENCE.moon, wet)
      expect(facts.composition).toBe('rocky')
      expect(state.inHabitableZone).toBe(true)
      expect(state.air).toBe(false)
      expect(state.cls).toBe('barren')
      expect(state.mode).toBe(0)
    }
  })

  test('mass is density x R^3: the icy and rocky references within their densities, Europa (rock under a thin shell) a third light', () => {
    const ratio = (ref: Reference): number => read(ref).facts.massEarth / ((ref.density / EARTH_DENSITY) * Math.pow(ref.spec.radiusEarth, 3))
    for (const ref of [REFERENCE.ganymede, REFERENCE.callisto, REFERENCE.titan]) {
      expect(Math.abs(ratio(ref) - 1)).toBeLessThan(0.1)
    }
    for (const ref of [REFERENCE.io, REFERENCE.moon]) {
      expect(Math.abs(ratio(ref) - 1)).toBeLessThan(0.2)
    }
    expect(ratio(REFERENCE.europa)).toBeGreaterThan(0.6)
    expect(ratio(REFERENCE.europa)).toBeLessThan(0.7)
  })
})

describe('moon model: composition, air, water and class', () => {
  const small = moon(1000, 1882.7e3, 0.001)

  test('icy from the snow line out (x >= 1), rocky inside it', () => {
    expect(moonFacts(1, planet({ composition: 'icy', x: 1, massEarth: 1 }), small, 0).composition).toBe('icy')
    expect(moonFacts(1, planet({ composition: 'rocky', x: 0.999, massEarth: 1 }), small, 0).composition).toBe('rocky')
  })

  test('only a giant heats a moon volcanic; a hot moon of a smaller world keeps its own rows', () => {
    const hot = moon(3500, 150e3, 0.05)
    const rocky = planet({ composition: 'rocky', x: 0.37, massEarth: 8 })
    const icy = planet({ composition: 'icy', x: 2, massEarth: 5 })
    const rockyFacts = moonFacts(1, rocky, hot, 0)
    const icyFacts = moonFacts(1, icy, hot, 0)
    expect(rockyFacts.heat).toBeGreaterThan(MOONS.volcanicHeat)
    expect(icyFacts.heat).toBeGreaterThan(MOONS.volcanicHeat)
    expect(rockyFacts.volcanic).toBe(false)
    expect(moonStateFor(rocky, rockyFacts, SUN, true).cls).toBe('temperate')
    expect(moonStateFor(icy, icyFacts, SUN).cls).toBe('icy-ocean')
  })

  test('in the zone a rocky moon of R 0.48 holds air everywhere and one of R 0.43 nowhere; wet is temperate, dry is desert', () => {
    for (let i = 0; i <= 20; i++) {
      const aAU = SUN.hzInnerAU + ((SUN.hzOuterAU - SUN.hzInnerAU) * (i + 0.5)) / 21
      const parent = planet({ x: aAU / AU_PER_X })
      const big = moonFacts(1, parent, { ...small, radiusEarth: 0.48 }, 0)
      const thin = moonFacts(1, parent, { ...small, radiusEarth: 0.43 }, 0)
      expect(moonStateFor(parent, big, SUN, true).cls).toBe('temperate')
      expect(moonStateFor(parent, big, SUN, true).mode).toBe(1)
      expect(moonStateFor(parent, big, SUN, false).cls).toBe('desert')
      expect(moonStateFor(parent, big, SUN, false).mode).toBe(0)
      expect(moonStateFor(parent, thin, SUN, true).air).toBe(false)
      expect(moonStateFor(parent, thin, SUN, true).cls).toBe('barren')
    }
  })

  test('outside the zone a rocky moon is barren or frozen by temperature, whatever its air', () => {
    const big = { ...small, radiusEarth: 0.55 }
    const cool = planet({ x: 0.6 })
    const cold = planet({ x: 0.95 })
    const coolState = moonStateFor(cool, moonFacts(1, cool, big, 0), SUN, true)
    expect(coolState.air).toBe(true)
    expect(coolState.cls).toBe('barren')
    expect(moonStateFor(cold, moonFacts(1, cold, big, 0), SUN, true).cls).toBe('frozen')
  })

  test('an icy moon whose parent is inside the cold edge has lost its ice and holds no air', () => {
    const bright = lightOfLum(100)
    const { facts } = read(REFERENCE.titan)
    const state = moonStateFor(SATURN, facts, bright)
    expect(SATURN.x * AU_PER_X).toBeLessThan(bright.hzOuterAU)
    expect(state.cls).toBe('barren')
    expect(state.wet).toBe(false)
    expect(state.air).toBe(false)
    expect(state.haze).toBe(false)
    expect(state.mode).toBe(0)
  })

  test('a rocky moon is wet on a keyed draw about 30% of the time; a comet key makes a dry one wet', () => {
    let wet = 0
    let total = 0
    for (let sysSeed = 1; sysSeed <= 3000; sysSeed++) {
      for (let slot = 0; slot < 4; slot++) {
        for (let k = 0; k < 2; k++) {
          const u = moonWetDraw(sysSeed, slot, k)
          expect(u).toBe(moonWetDraw(sysSeed, slot, k))
          wet += u < MOONS.rockyWet ? 1 : 0
          total++
        }
      }
    }
    expect(wet / total).toBeGreaterThan(0.28)
    expect(wet / total).toBeLessThan(0.32)
    let seed = 1
    while (moonWetDraw(seed, 0, 0) < MOONS.rockyWet) {
      seed++
    }
    const dry = moonFacts(seed, EARTH, small, 0)
    expect(dry.wetByNature).toBe(false)
    expect(moonWetNow(dry, undefined)).toBe(false)
    expect(moonWetNow(dry, [moonKey(0, 0)])).toBe(true)
    expect(moonWetNow(dry, [moonKey(0, 1)])).toBe(false)
  })

  test('a moon follows its parent slot: an engulfed parent leaves no state', () => {
    const { facts } = read(REFERENCE.europa)
    expect(moonSlotStateOf(JUPITER, facts, SUN, 0, 0, 0, null)).toEqual(moonStateFor(JUPITER, facts, SUN))
    expect(moonSlotStateOf(JUPITER, facts, SUN, 0, JUPITER.x + 0.01, 0, null)).toBeNull()
  })

  test('every generated moon weighs 0.00035 to 0.152 Earth masses, under the planets 0.2 floor', () => {
    for (let id = 1; id <= 2000; id++) {
      for (const parent of generateSystem(id).planets) {
        parent.moons.forEach((spec, k) => {
          const facts = moonFacts(id, parent, spec, k)
          expect(facts.massEarth).toBeGreaterThanOrEqual(0.00035)
          expect(facts.massEarth).toBeLessThan(0.152)
        })
      }
    }
  })
})

describe('moon model: the candidate memo', () => {
  const LIGHTS = [1e-3, 1e-2, 0.1, 1, 10, 100, 1000].map(lightOfLum)

  test('a moon that any light gives life is a natural candidate', () => {
    for (let sysId = 1; sysId <= 1500; sysId++) {
      const spec = specFor(7, sysId)
      const sysSeed = starSystemSeed(7, sysId)
      for (const parent of spec.planets) {
        parent.moons.forEach((spec, k) => {
          const facts = moonFacts(sysSeed, parent, spec, k)
          const lives = LIGHTS.some((light) => moonStateFor(parent, facts, light).mode !== 0)
          if (lives) {
            expect(isMoonCandidate(facts)).toBe(true)
          }
        })
      }
    }
  })

  test('candidates are the lowest (slot, moon) first, at most H25, memoised per world and system', () => {
    let capped = 0
    for (let sysId = 1; sysId <= 4000; sysId++) {
      const list = moonCandidates(7, sysId)
      expect(moonCandidates(7, sysId)).toBe(list)
      expect(list.length).toBeLessThanOrEqual(MOONS.maxLife)
      const all: number[] = []
      for (const parent of specFor(7, sysId).planets) {
        parent.moons.forEach((_, k) => {
          const facts = moonFactsOf(7, sysId, parent.index, k)
          if (isMoonCandidate(facts)) {
            all.push(facts.key)
          }
        })
      }
      expect(list.map((facts) => facts.key)).toEqual(all.slice(0, MOONS.maxLife))
      capped += all.length > MOONS.maxLife ? 1 : 0
    }
    expect(capped).toBeGreaterThan(0)
    expect(candidatesOf(starSystemSeed(8, 3), specFor(8, 3))).toEqual([...moonCandidates(8, 3)])
  })

  test('draw keys clear every planet slot and each other', () => {
    const keys = new Set<number>()
    for (let slot = 0; slot < 8; slot++) {
      for (let k = 0; k < 8; k++) {
        keys.add(moonDrawSlot(slot, k))
      }
      keys.add(rogueDrawSlot(slot))
    }
    expect(keys.size).toBe(72)
    expect(Math.min(...keys)).toBeGreaterThanOrEqual(64)
  })
})

describe('rogue model: the dark light', () => {
  const ORBITS = [0.05, 0.37, 2]

  test('the dark light has no luminosity and the zone at 0', () => {
    expect(DARK_LIGHT.lum).toBe(0)
    expect(DARK_LIGHT.hzInnerAU).toBe(0)
    expect(DARK_LIGHT.hzOuterAU).toBe(0)
  })

  test('a wet rogue of 1 Earth mass is an icy ocean under the dark light, at any origin orbit', () => {
    for (const x of ORBITS) {
      const wet = planet({ x, wet: true })
      const state = planetStateFor(wet, DARK_LIGHT)
      expect(state.cls).toBe('icy-ocean')
      expect(state.inHabitableZone).toBe(false)
      expect(state.tempK).toBe(0)
      expect(state.nightFrozen).toBe(false)
      expect(rogueStateOf(wet).cls).toBe('icy-ocean')
      expect(rogueMode(wet)).toBe(2)
    }
  })

  test('a dry rogue is barren (classify alone would freeze it), a wet light one frost, a dry icy one frozen', () => {
    for (const x of ORBITS) {
      const dry = planet({ x })
      expect(planetStateFor(dry, DARK_LIGHT).cls).toBe('frozen')
      expect(rogueStateOf(dry).cls).toBe('barren')
      expect(rogueMode(dry)).toBe(0)
      expect(rogueStateOf(planet({ x, wet: true, massEarth: 0.3 })).cls).toBe('frozen')
      expect(rogueStateOf(planet({ x, composition: 'icy', massEarth: 2 })).cls).toBe('frozen')
      expect(rogueStateOf(planet({ x, composition: 'icy', massEarth: 2, wet: true })).cls).toBe('icy-ocean')
      expect(rogueStateOf(planet({ x, wet: true, bare: true })).cls).toBe('barren')
      expect(rogueMode(planet({ x, composition: 'gasGiant', massEarth: 300, radiusEarth: 11 }))).toBe(0)
    }
  })

  test('the rogue ocean starts at the classifier ICY_OCEAN_MASS (H29)', () => {
    expect(rogueMode(planet({ wet: true, massEarth: ICY_OCEAN_MASS }))).toBe(2)
    expect(rogueMode(planet({ wet: true, massEarth: ICY_OCEAN_MASS * 0.99 }))).toBe(0)
  })
})

describe('moon and rogue ladders: no minds in this build', () => {
  test('the surface ladder stops at land, the under-ice ladder at many-celled life', () => {
    expect(moonTopRung(1)).toBe(6)
    expect(moonTopRung(2)).toBe(5)
    expect(moonTopRung(0)).toBe(0)
    expect(moonLadderOf(1).map((step) => step.rung)).toEqual([1, 2, 3, 4, 5, 6])
    expect(moonLadderOf(2).map((step) => step.rung)).toEqual([1, 4, 5])
    expect(moonLadderOf(0)).toEqual([])
    expect(nextMoonRung(1, 6)).toBeUndefined()
    expect(nextMoonRung(2, 5)).toBeUndefined()
    expect(nextMoonRung(2, 1)?.rung).toBe(4)
  })

  test('the caps keep the planets rungs, passes and floors and drop only minds', () => {
    for (const mode of [1, 2] as const) {
      const full = ladderOf(mode)
      const capped = moonLadderOf(mode)
      expect(capped).toEqual(full.slice(0, capped.length))
      expect(full.slice(capped.length).map((step) => step.rung)).toEqual([MINDS_RUNG])
      expect(capped.every((step, i) => step === full[i])).toBe(true)
    }
  })

  test('the air ratio is escape over thermal speed: Earth at 288 K reads 1', () => {
    expect(airRatio(1, 1, 288)).toBe(1)
  })
})

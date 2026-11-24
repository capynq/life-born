import { describe, expect, test } from 'bun:test'
import { LEGEND } from '../src/ui/help'
import { PLANET_CLASS_LABEL, planetCardLines, systemSummary } from '../src/ui/describe'
import { PlanetToasts } from '../src/ui/toastPolicy'
import type { KeyValueStorage } from '../src/ui/onboarding'
import { planetState, starLight } from '../src/systems'
import type { MoonSpec, PlanetClass, PlanetSpec, PlanetState, SystemSpec } from '../src/systems/types'
import { say } from '../src/ui/messages'

const HOST = 'Hearth'

function planet(overrides: Partial<PlanetSpec>): PlanetSpec {
  return {
    name: 'Planet',
    index: 0,
    x: 1,
    e: 0,
    omega: 0,
    m0: 0,
    period: 100,
    composition: 'rocky',
    massEarth: 1,
    radiusEarth: 1,
    wet: false,
    moons: [],
    ...overrides,
  }
}

function state(cls: PlanetClass, inHabitableZone: boolean, aAU = 1, tempK = 300): PlanetState {
  return { aAU, tempK, cls, inHabitableZone }
}

function system(planets: PlanetSpec[]): SystemSpec {
  return { designation: 'TEST-1', planets, belts: [] }
}

class MemoryStore implements KeyValueStorage {
  private readonly values = new Map<string, string>()

  get(key: string): string | null {
    return this.values.get(key) ?? null
  }

  set(key: string, value: string): void {
    this.values.set(key, value)
  }
}

const TOAST_SYSTEM = say('planetarySystem')
const TOAST_HABITABLE = say('temperateHabitable')
const TOAST_LAVA = say('lavaWorld')

describe('planetCardLines', () => {
  test('a temperate world in the habitable zone at mass 12', () => {
    const p = planet({ name: 'Terra', x: 0.5, period: 754, wet: true, massEarth: 1, radiusEarth: 1 })
    const st = planetState(p, 12)
    expect(st.cls).toBe('temperate')
    expect(st.inHabitableZone).toBe(true)
    const lines = planetCardLines(p, st, HOST, starLight(12))
    expect(lines).toEqual({
      title: 'Terra',
      cls: 'COLD WORLD · WATER POSSIBLE',
      mass: 'MASS 1 EARTH',
      radius: 'RADIUS 1 EARTH',
      orbit: "ORBIT 1.4× EARTH'S",
      year: 'YEAR 1.6 EARTH YEARS',
      temp: 'TEMP 239 K (−34 °C)',
      zone: 'IN HABITABLE ZONE',
      moons: 'MOONS 0',
      host: 'ORBITS Hearth',
    })
  })

  test('a lava world inside the habitable zone reads as too hot', () => {
    const p = planet({ name: 'Cinder', x: 0.02, period: 40, massEarth: 0.8, radiusEarth: 0.9 })
    const st = planetState(p, 12)
    expect(st.cls).toBe('lava')
    expect(st.inHabitableZone).toBe(false)
    const lines = planetCardLines(p, st, HOST, starLight(12))
    expect(lines.cls).toBe('LAVA WORLD · LOCKED')
    expect(lines.zone).toBe('OUTSIDE HABITABLE ZONE · TOO HOT')
    expect(lines.orbit).toBe("ORBIT 0.054× EARTH'S")
    expect(lines.year).toBe('YEAR 0.013 EARTH YEARS')
    expect(planetCardLines(p, st, HOST).zone).toBe('OUTSIDE HABITABLE ZONE · TOO HOT')
  })

  test('a world just inside the hot edge of the zone reads as warming, not too hot', () => {
    const p = planet({ name: 'Edge', wet: true })
    const light = { hzInnerAU: 1 }
    expect(planetCardLines(p, state('temperate', false, 0.97, 286), HOST, light).zone).toBe('OUTSIDE HABITABLE ZONE · WARMING')
    expect(planetCardLines(p, state('desert', false, 0.9, 300), HOST, light).zone).toBe('OUTSIDE HABITABLE ZONE · TOO HOT')
  })

  test('a gas giant beyond the habitable zone at mass 30 shows Jupiter masses and moons', () => {
    const moon: MoonSpec = { name: 'Io', xm: 0.05, e: 0, omega: 0, m0: 0, period: 100, radiusEarth: 0.3 }
    const p = planet({
      name: 'Jove',
      x: 3,
      period: 4000,
      composition: 'gasGiant',
      massEarth: 318,
      radiusEarth: 11.21,
      moons: [moon],
    })
    const st = planetState(p, 30)
    expect(st.cls).toBe('gas-giant')
    const lines = planetCardLines(p, st, HOST, starLight(30), 30)
    expect(lines.cls).toBe('GAS GIANT')
    expect(lines.mass).toBe('MASS 318 EARTH · 1 JUPITER')
    expect(lines.radius).toBe('RADIUS 11 EARTH')
    expect(lines.orbit).toBe("ORBIT 8.1× EARTH'S")
    expect(lines.year).toBe('YEAR 15 EARTH YEARS')
    expect(lines.zone).toBe('OUTSIDE HABITABLE ZONE · TOO COLD')
    expect(lines.moons).toBe('MOONS 1')
    expect(lines.host).toBe('ORBITS Hearth')
  })

  test('the class label covers every planet class', () => {
    expect(PLANET_CLASS_LABEL).toEqual({
      lava: 'LAVA WORLD',
      desert: 'DESERT WORLD',
      ocean: 'OCEAN WORLD',
      temperate: 'TEMPERATE WORLD',
      frozen: 'FROZEN WORLD',
      'super-earth': 'SUPER-EARTH',
      'gas-giant': 'GAS GIANT',
      'ice-giant': 'ICE GIANT',
      barren: 'BARREN WORLD',
      greenhouse: 'GREENHOUSE WORLD',
      'sub-neptune': 'SUB-NEPTUNE',
      'hot-jupiter': 'HOT JUPITER',
      'icy-ocean': 'ICY OCEAN WORLD',
    })
  })
})

describe('systemSummary', () => {
  test('no planets', () => {
    expect(systemSummary(system([]), [])).toBe('NO PLANETS')
  })

  test('counts habitable ocean and temperate worlds in the zone', () => {
    const planets = [planet({ name: 'a' }), planet({ name: 'b' }), planet({ name: 'c' }), planet({ name: 'd' }), planet({ name: 'e' })]
    const states = [
      state('lava', false),
      state('desert', true),
      state('temperate', true),
      state('frozen', false),
      state('super-earth', false),
    ]
    expect(systemSummary(system(planets), states)).toBe('PLANETS 5 · 1 HABITABLE')
  })

  test('an ocean world in the zone is habitable; a desert in the zone is not', () => {
    const planets = [planet({ name: 'a' }), planet({ name: 'b' })]
    expect(systemSummary(system(planets), [state('ocean', true), state('desert', true)])).toBe('PLANETS 2 · 1 HABITABLE')
    expect(systemSummary(system(planets), [state('ocean', false), state('temperate', false)])).toBe('PLANETS 2 · NONE HABITABLE')
  })

  test('planets but none habitable', () => {
    const planets = [planet({ name: 'a' }), planet({ name: 'b' }), planet({ name: 'c' })]
    const states = [state('frozen', false), state('lava', false), state('gas-giant', false)]
    expect(systemSummary(system(planets), states)).toBe('PLANETS 3 · NONE HABITABLE')
  })

  test('an in-zone frozen world is not habitable and its zone line names the shortfall', () => {
    const p = planet({ name: 'Frost', x: 0.5, period: 754, wet: false, composition: 'icy', massEarth: 1, radiusEarth: 1 })
    const st = planetState(p, 12)
    expect(st.inHabitableZone).toBe(true)
    expect(st.cls).toBe('frozen')
    expect(planetCardLines(p, st, HOST, starLight(12)).zone).toBe('IN ZONE · TOO COLD')
  })
})

describe('PlanetToasts', () => {
  test('each planet toast fires once, one per call, in order', () => {
    const toasts = new PlanetToasts(new MemoryStore())
    const all = { systemVisible: true, habitableVisible: true, lavaVisible: true }
    expect(toasts.observe(all)).toEqual([TOAST_SYSTEM])
    expect(toasts.observe(all)).toEqual([TOAST_HABITABLE])
    expect(toasts.observe(all)).toEqual([TOAST_LAVA])
    expect(toasts.observe(all)).toEqual([])
    expect(toasts.observe({ systemVisible: false, habitableVisible: false, lavaVisible: false })).toEqual([])
  })

  test('a toast becomes visible later and still fires', () => {
    const toasts = new PlanetToasts(new MemoryStore())
    expect(toasts.observe({ systemVisible: false, habitableVisible: false, lavaVisible: false })).toEqual([])
    expect(toasts.observe({ systemVisible: false, habitableVisible: false, lavaVisible: true })).toEqual([TOAST_LAVA])
    expect(toasts.observe({ systemVisible: false, habitableVisible: false, lavaVisible: true })).toEqual([])
  })

  test('a queued toast waits for a later call rather than being dropped', () => {
    const toasts = new PlanetToasts(new MemoryStore())
    expect(toasts.observe({ systemVisible: true, habitableVisible: false, lavaVisible: true })).toEqual([TOAST_SYSTEM])
    expect(toasts.observe({ systemVisible: false, habitableVisible: false, lavaVisible: false })).toEqual([TOAST_LAVA])
    expect(toasts.observe({ systemVisible: false, habitableVisible: false, lavaVisible: false })).toEqual([])
  })

  test('shown toasts persist across instances that share a store', () => {
    const store = new MemoryStore()
    const all = { systemVisible: true, habitableVisible: true, lavaVisible: true }
    const first = new PlanetToasts(store)
    expect(first.observe(all)).toEqual([TOAST_SYSTEM])
    expect(first.observe(all)).toEqual([TOAST_HABITABLE])
    const second = new PlanetToasts(store)
    expect(second.observe(all)).toEqual([TOAST_LAVA])
    expect(second.observe(all)).toEqual([])
    expect(new PlanetToasts(store).observe(all)).toEqual([])
  })

  test('a fresh store starts over', () => {
    const all = { systemVisible: true, habitableVisible: true, lavaVisible: true }
    expect(new PlanetToasts(new MemoryStore()).observe(all)).toEqual([TOAST_SYSTEM])
  })
})

describe('help legend for planets', () => {
  test('the legend contains the four planet entries', () => {
    const names = LEGEND.map((entry) => entry.name)
    expect(names).toContain('Planets')
    expect(names).toContain('Habitable zone')
    expect(names).toContain('Frost line')
    expect(names).toContain('Belts')
  })
})

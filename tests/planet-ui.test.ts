import { describe, expect, test } from 'bun:test'
import { LEGEND } from '../src/ui/help'
import { PLANET_CLASS_LABEL, planetCardLines, systemSummary } from '../src/ui/describe'
import { PlanetToasts } from '../src/ui/toastPolicy'
import { planetState, starLight } from '../src/systems'
import type { MoonSpec, PlanetClass, PlanetSpec, PlanetState, SystemSpec } from '../src/systems/types'
import { say } from '../src/ui/messages'
import { OnceKeys } from '../src/ui/onceKeys'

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
      cls: 'Cold world · water possible',
      mass: 'Mass 1 Earth',
      radius: 'Radius 1 Earth',
      orbit: "Orbit 1.4× Earth's",
      year: 'Year 1.6 Earth years',
      temp: 'Temp 239 K (−34 °C)',
      zone: 'In habitable zone',
      moons: 'Moons 0',
      host: 'Orbits Hearth',
    })
  })

  test('a lava world inside the habitable zone reads as too hot', () => {
    const p = planet({ name: 'Cinder', x: 0.02, period: 40, massEarth: 0.8, radiusEarth: 0.9 })
    const st = planetState(p, 12)
    expect(st.cls).toBe('lava')
    expect(st.inHabitableZone).toBe(false)
    const lines = planetCardLines(p, st, HOST, starLight(12))
    expect(lines.cls).toBe('Lava world · locked')
    expect(lines.zone).toBe('Outside habitable zone · too hot')
    expect(lines.orbit).toBe("Orbit 0.054× Earth's")
    expect(lines.year).toBe('Year 0.013 Earth years')
    expect(planetCardLines(p, st, HOST).zone).toBe('Outside habitable zone · too hot')
  })

  test('a world just inside the hot edge of the zone reads as warming, not too hot', () => {
    const p = planet({ name: 'Edge', wet: true })
    const light = { hzInnerAU: 1 }
    expect(planetCardLines(p, state('temperate', false, 0.97, 286), HOST, light).zone).toBe('Outside habitable zone · warming')
    expect(planetCardLines(p, state('desert', false, 0.9, 300), HOST, light).zone).toBe('Outside habitable zone · too hot')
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
    expect(lines.cls).toBe('Gas giant')
    expect(lines.mass).toBe('Mass 318 Earth · 1 Jupiter')
    expect(lines.radius).toBe('Radius 11 Earth')
    expect(lines.orbit).toBe("Orbit 8.1× Earth's")
    expect(lines.year).toBe('Year 15 Earth years')
    expect(lines.zone).toBe('Outside habitable zone · too cold')
    expect(lines.moons).toBe('Moons 1')
    expect(lines.host).toBe('Orbits Hearth')
  })

  test('the class label covers every planet class', () => {
    expect(PLANET_CLASS_LABEL).toEqual({
      lava: 'Lava world',
      desert: 'Desert world',
      ocean: 'Ocean world',
      temperate: 'Temperate world',
      frozen: 'Frozen world',
      'super-earth': 'Super-Earth',
      'gas-giant': 'Gas giant',
      'ice-giant': 'Ice giant',
      barren: 'Barren world',
      greenhouse: 'Greenhouse world',
      'sub-neptune': 'Sub-Neptune',
      'hot-jupiter': 'Hot Jupiter',
      'icy-ocean': 'Icy ocean world',
    })
  })
})

describe('systemSummary', () => {
  test('no planets', () => {
    expect(systemSummary(system([]), [])).toBe('No planets')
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
    expect(systemSummary(system(planets), states)).toBe('Planets 5 · 1 habitable')
  })

  test('an ocean world in the zone is habitable; a desert in the zone is not', () => {
    const planets = [planet({ name: 'a' }), planet({ name: 'b' })]
    expect(systemSummary(system(planets), [state('ocean', true), state('desert', true)])).toBe('Planets 2 · 1 habitable')
    expect(systemSummary(system(planets), [state('ocean', false), state('temperate', false)])).toBe('Planets 2 · none habitable')
  })

  test('planets but none habitable', () => {
    const planets = [planet({ name: 'a' }), planet({ name: 'b' }), planet({ name: 'c' })]
    const states = [state('frozen', false), state('lava', false), state('gas-giant', false)]
    expect(systemSummary(system(planets), states)).toBe('Planets 3 · none habitable')
  })

  test('an in-zone frozen world is not habitable and its zone line names the shortfall', () => {
    const p = planet({ name: 'Frost', x: 0.5, period: 754, wet: false, composition: 'icy', massEarth: 1, radiusEarth: 1 })
    const st = planetState(p, 12)
    expect(st.inHabitableZone).toBe(true)
    expect(st.cls).toBe('frozen')
    expect(planetCardLines(p, st, HOST, starLight(12)).zone).toBe('In zone · too cold')
  })
})

describe('PlanetToasts', () => {
  test('each planet toast fires once, one per call, in order', () => {
    const toasts = new PlanetToasts(new OnceKeys())
    const all = { systemVisible: true, habitableVisible: true, lavaVisible: true }
    expect(toasts.observe(all)).toEqual([TOAST_SYSTEM])
    expect(toasts.observe(all)).toEqual([TOAST_HABITABLE])
    expect(toasts.observe(all)).toEqual([TOAST_LAVA])
    expect(toasts.observe(all)).toEqual([])
    expect(toasts.observe({ systemVisible: false, habitableVisible: false, lavaVisible: false })).toEqual([])
  })

  test('a toast becomes visible later and still fires', () => {
    const toasts = new PlanetToasts(new OnceKeys())
    expect(toasts.observe({ systemVisible: false, habitableVisible: false, lavaVisible: false })).toEqual([])
    expect(toasts.observe({ systemVisible: false, habitableVisible: false, lavaVisible: true })).toEqual([TOAST_LAVA])
    expect(toasts.observe({ systemVisible: false, habitableVisible: false, lavaVisible: true })).toEqual([])
  })

  test('a queued toast waits for a later call rather than being dropped', () => {
    const toasts = new PlanetToasts(new OnceKeys())
    expect(toasts.observe({ systemVisible: true, habitableVisible: false, lavaVisible: true })).toEqual([TOAST_SYSTEM])
    expect(toasts.observe({ systemVisible: false, habitableVisible: false, lavaVisible: false })).toEqual([TOAST_LAVA])
    expect(toasts.observe({ systemVisible: false, habitableVisible: false, lavaVisible: false })).toEqual([])
  })

  test('shown toasts persist across instances that share one set of once-keys', () => {
    const store = new OnceKeys()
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
    expect(new PlanetToasts(new OnceKeys()).observe(all)).toEqual([TOAST_SYSTEM])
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

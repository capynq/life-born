import { describe, expect, test } from 'bun:test'
import { Kind } from '../src/sim/bodies'
import { HabitabilityCache, habitabilityLight, habitabilityOf, summarizeSystem, type StarFrame } from '../src/render/planetOverlay'
import type { PairDisplay } from '../src/systems/pairDisplay'
import { planetState, starLight, type PlanetSpec, type SystemSpec } from '../src/systems'
import { AU_PER_X } from '../src/systems/constants'
import { planetCardLines } from '../src/ui/describe'

/* Owner report: seed 4103374828, Next habitable landed on "Tevyn d", card "DESERT WORLD · OUTSIDE HABITABLE ZONE ·
   too hot · orbit 1.64 AU · temp 302 K". 302 K at 1.64 AU puts the host near game mass 17.5. */
function world(overrides: Partial<PlanetSpec>): PlanetSpec {
  return {
    name: 'Tevyn d',
    index: 0,
    x: 1.64 / AU_PER_X,
    e: 0,
    omega: 0,
    m0: 0,
    period: 1,
    composition: 'rocky',
    massEarth: 0.4,
    radiusEarth: 0.8,
    wet: true,
    moons: [],
    ...overrides,
  }
}

const tevyn: SystemSpec = {
  designation: 'Tevyn',
  planets: [
    world({}),
    world({ name: 'Tevyn e', index: 1, x: 2.1 / AU_PER_X, massEarth: 1 }),
  ],
  belts: [],
}

const frameAt = (mass: number): StarFrame => ({
  count: 1,
  kind: [Kind.Star],
  id: [7],
  mass: [mass],
  x: [0],
  y: [0],
})

const cardSaysHabitable = (p: PlanetSpec, mass: number): boolean =>
  planetCardLines(p, planetState(p, mass), 'Tevyn', starLight(mass), mass).zone === 'IN HABITABLE ZONE'

describe('one habitability definition', () => {
  test('the card puts Tevyn d outside the zone at the host mass of the report', () => {
    const lines = planetCardLines(tevyn.planets[0], planetState(tevyn.planets[0], 17.5), 'Tevyn', starLight(17.5), 17.5)
    expect(lines.zone).toBe('OUTSIDE HABITABLE ZONE · TOO HOT')
    expect(lines.temp).toContain('302')
  })

  test('a star that grows inside one cache step no longer counts a world the card calls too hot', () => {
    const cache = new HabitabilityCache((_id, mass, _sysId, mask, cut, pair) => summarizeSystem(tevyn, mass, mask, cut, pair))
    cache.refresh(frameAt(16), 0)
    expect(cardSaysHabitable(tevyn.planets[0], 16)).toBe(true)
    cache.refresh(frameAt(17.5), 1000)
    expect(cardSaysHabitable(tevyn.planets[0], 17.5)).toBe(false)
    expect(cache.habitableTotal).toBe(1)
    expect(cache.habitableTotal).toBe(tevyn.planets.filter((p) => cardSaysHabitable(p, 17.5)).length)
  })

  test('the habitable count always equals the worlds the card calls habitable while the host grows', () => {
    const cache = new HabitabilityCache((_id, mass, _sysId, mask, cut, pair) => summarizeSystem(tevyn, mass, mask, cut, pair))
    let t = 0
    for (let mass = 10; mass <= 30; mass += 0.25) {
      cache.refresh(frameAt(mass), t)
      t += 1000
      const card = tevyn.planets.filter((p) => cardSaysHabitable(p, mass)).length
      expect({ mass, count: cache.habitableTotal }).toEqual({ mass, count: card })
    }
  })
})

describe('one habitability definition around a close pair', () => {
  const mA = 14
  const mB = 10
  const lum = starLight(mA).lum + starLight(mB).lum
  const pair: PairDisplay = {
    regime: 'close',
    stage: 'single',
    mA,
    mB,
    sep: 0,
    lum,
    lightMass: 12 * Math.pow(lum, 1 / 3.5),
    a0: 1e-6,
    e: 0,
    omega: 0,
    m0: 0,
  }
  const spread: SystemSpec = {
    designation: 'Duo',
    planets: Array.from({ length: 40 }, (_, k) => world({ name: `Duo ${k}`, index: k, x: (0.3 + k * 0.12) / AU_PER_X })),
    belts: [],
  }
  const cardInZone = (p: PlanetSpec, light: ReturnType<typeof starLight>, state: ReturnType<typeof planetState>): boolean =>
    planetCardLines(p, state, 'Duo', light, pair.lightMass).zone === 'IN HABITABLE ZONE'

  test('ring, card and close-up globe agree on every world of a binary host', () => {
    const light = habitabilityLight(mA, pair)
    const ring = (summarizeSystem(spread, mA, 0, 0, pair).worlds ?? []).slice().sort((a, b) => a - b)
    const card = spread.planets.filter((p) => cardInZone(p, light, habitabilityOf(p, mA, pair))).map((p) => p.index)
    const globe = spread.planets.filter((p) => habitabilityOf(p, pair.lightMass, pair).inHabitableZone).map((p) => p.index)
    expect(ring.length).toBeGreaterThan(0)
    expect(card).toEqual(ring)
    expect(globe).toEqual(ring)
  })

  test('the primary star alone would put a different set of worlds in the zone', () => {
    const lone = spread.planets.filter((p) => cardInZone(p, starLight(mA), planetState(p, mA))).map((p) => p.index)
    const ring = (summarizeSystem(spread, mA, 0, 0, pair).worlds ?? []).slice().sort((a, b) => a - b)
    expect(lone).not.toEqual(ring)
  })
})

import { describe, expect, test } from 'bun:test'
import { NamedSystems, namedSystem } from '../src/names/namedSystem'
import { systemOfStar } from '../src/systems/seed'
import type { SystemSpec } from '../src/systems/types'

const SEED = 2

function starWithMoons(): { id: number; spec: SystemSpec } {
  for (let id = 1; id < 5000; id++) {
    const spec = systemOfStar(SEED, id)
    if (spec.planets.some((planet) => planet.moons.length > 0)) {
      return { id, spec }
    }
  }
  throw new Error('no system with moons in range')
}

function lastToken(name: string): string {
  return name.slice(name.lastIndexOf(' ') + 1)
}

describe('named systems', () => {
  test('planets and moons take the star\'s name and keep their letters', () => {
    const { spec } = starWithMoons()
    const named = namedSystem(spec, 'Vela')
    expect(named.designation).toBe('Vela')
    expect(named.planets.length).toBe(spec.planets.length)
    spec.planets.forEach((planet, i) => {
      const renamed = named.planets[i]
      expect(renamed.name).toBe(`Vela ${lastToken(planet.name)}`)
      expect(renamed.moons.length).toBe(planet.moons.length)
      planet.moons.forEach((moon, k) => {
        expect(renamed.moons[k].name).toBe(`${renamed.name} ${lastToken(moon.name)}`)
      })
    })
  })

  test('the cached spec is not mutated', () => {
    const { id, spec } = starWithMoons()
    const before = JSON.stringify(spec)
    namedSystem(spec, 'Orin')
    const again = systemOfStar(SEED, id)
    expect(JSON.stringify(again)).toBe(before)
    expect(again.planets[0].name).toBe(spec.planets[0].name)
    expect(again.designation).toMatch(/^LB-\d{4}$/)
  })

  test('a rename re-labels the memoised system', () => {
    const { id } = starWithMoons()
    const systems = new NamedSystems(SEED)
    const first = systems.of(id, 'Vela')
    expect(first.planets[0].name.startsWith('Vela ')).toBe(true)
    const second = systems.of(id, 'Orin')
    expect(second.designation).toBe('Orin')
    expect(second.planets[0].name.startsWith('Orin ')).toBe(true)
    expect(systems.of(id, 'Orin')).toBe(second)
  })
})

import { describe, expect, test } from 'bun:test'
import { moonStripOf } from '../src/ui/moonStrip'
import { planetIndexOfSlot } from '../src/ui/planetStrip'
import type { MoonSpec, PlanetSpec, PlanetState } from '../src/systems/types'

function moon(name: string, radiusEarth: number): MoonSpec {
  return { name, xm: 5, e: 0, omega: 0, m0: 0, period: 1, radiusEarth }
}

const PARENT: PlanetSpec = {
  name: 'Vela b',
  index: 2,
  x: 1,
  e: 0,
  omega: 0,
  m0: 0,
  period: 1,
  composition: 'gasGiant',
  massEarth: 300,
  radiusEarth: 11,
  wet: false,
  moons: [moon('Vela b I', 0.3), moon('Vela b II', 0.4), moon('Vela b III', 0.2)],
}

const STATE: PlanetState = { aAU: 5, tempK: 120, cls: 'gas-giant', inHabitableZone: false }

describe('the strip of a moon card', () => {
  test('lists the parent planet moons with the selected one current', () => {
    const strip = moonStripOf(77, 12345, PARENT, STATE, 1)
    expect(strip.moons).toBe(true)
    expect(strip.planets.map((p) => p.name)).toEqual(['Vela b I', 'Vela b II', 'Vela b III'])
    expect(strip.current).toBe(1)
    expect(strip.states).toHaveLength(3)
    expect(strip.tips?.[1]).toContain('Vela b II')
  })

  test('a slot selects by the moon own index, not the planet index', () => {
    const strip = moonStripOf(77, 12345, PARENT, STATE, 0)
    expect(strip.planets.map((_, slot) => planetIndexOfSlot(strip.planets, slot))).toEqual([0, 1, 2])
  })

  test('two parents of one star do not share a strip key', () => {
    const other = { ...PARENT, index: 3 }
    expect(moonStripOf(77, 1, PARENT, STATE, 0).key).not.toBe(moonStripOf(77, 1, other, STATE, 0).key)
  })

  test('no moon of a strip is marked habitable', () => {
    expect(moonStripOf(77, 12345, PARENT, STATE, 0).states.every((s) => !s.inHabitableZone)).toBe(true)
  })
})

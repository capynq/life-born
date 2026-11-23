import { describe, expect, test } from 'bun:test'
import { Kind } from '../src/sim/bodies'
import { cardLines, namedHoverText, runawayNote, swallowedNote, type CardNaming } from '../src/ui/describe'
import { NamedSystems, namedVisible } from '../src/names/namedSystem'
import { systemOfStar } from '../src/systems/seed'

const VELA: CardNaming = { name: 'Vela', tag: 'LB-5064', generated: 'Vela', editable: true }

describe('star names on the card', () => {
  test('the star card shows the name and the LB tag', () => {
    const lines = cardLines(Kind.Star, 1, 0, 0, 0, VELA)
    expect(lines.title).toBe('Vela')
    expect(lines.kind).toBe('RED DWARF')
    expect(lines.naming).toEqual(VELA)
  })

  test('a remnant card keeps the name and says what it is', () => {
    const lines = cardLines(Kind.WhiteDwarf, 0.6, 0, 0, 0, VELA)
    expect(lines.title).toBe('Vela')
    expect(lines.kind).toBe('WHITE DWARF')
    expect(lines.naming?.tag).toBe('LB-5064')
  })

  test('a central hole names itself beneath the Heart title', () => {
    const lines = cardLines(Kind.BlackHole, 9, 0, 0, 0, { ...VELA, beneath: 'black hole' })
    expect(lines.naming).toMatchObject({ name: 'Vela', beneath: 'black hole' })
    expect(lines.kind).toBeUndefined()
  })

  test('a card without a record keeps today title', () => {
    expect(cardLines(Kind.WhiteDwarf, 0.6).title).toBe('WHITE DWARF')
    expect(cardLines(Kind.Star, 1).naming).toBeUndefined()
  })

  test('a runaway card adds its galaxy, or plain Runaway outside one', () => {
    expect(runawayNote('Veniarmo')).toBe('Runaway from Veniarmo')
    expect(runawayNote('')).toBe('Runaway')
    expect(runawayNote(undefined)).toBeUndefined()
  })

  test('the card lists what the star swallowed, with a count past three', () => {
    expect(swallowedNote(['Orin'], 1)).toBe('Swallowed Orin')
    expect(swallowedNote(['Orin', 'Kesu', 'Mira'], 3)).toBe('Swallowed Orin, Kesu and Mira')
    expect(swallowedNote(['Orin', 'Kesu', 'Mira', 'Ada'], 4)).toBe('Swallowed Mira, Ada and 2 more')
    expect(swallowedNote([], 0)).toBeUndefined()
  })

  test('planet, moon and strip names use the star name, and the hover line carries the tag', () => {
    const planets = new NamedSystems(2).of(4, 'Vela').planets
    expect(planets.length).toBeGreaterThan(0)
    for (const planet of planets) {
      expect(planet.name.startsWith('Vela ')).toBe(true)
      for (const moon of planet.moons) {
        expect(moon.name.startsWith(`${planet.name} `)).toBe(true)
      }
    }
    expect(namedHoverText({ name: 'Vela', tag: 'LB-5064' }, 'STAR · 1.0 M☉')).toBe('Vela · STAR · 1.0 M☉ · LB-5064')
  })

  test('a named labelled system keeps every planet findable in its full spec, so moon bounds never see a missing planet', () => {
    const id = Array.from({ length: 300 }, (_, i) => i + 1).find((k) => systemOfStar(2, k).planets.length > 1) ?? 1
    const full = systemOfStar(2, id)
    const visible = { ...full, planets: full.planets.slice(1) }
    const named = new NamedSystems(2).of(id, 'Vela')
    const view = namedVisible(visible, full, named)
    expect(view.planets).toHaveLength(visible.planets.length)
    for (const planet of view.planets) {
      expect(named.planets.indexOf(planet)).toBeGreaterThanOrEqual(0)
      expect(planet.name.startsWith('Vela ')).toBe(true)
    }
    expect(view.designation).toBe('Vela')
  })
})

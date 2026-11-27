import { describe, expect, test } from 'bun:test'
import { CivChronicle } from '../src/app/civChronicle'
import type { SimEvent } from '../src/engine/events'
import { LIFE_CAUSE } from '../src/systems/life'
import type { PlanetSpec, PlanetState } from '../src/systems/types'
import { OPTION, TP } from '../src/systems/civ/config'
import { cardCase } from '../src/ui/cardCase'
import { worldPicture, type WorldInput } from '../src/ui/worldFacts'

const PLANET = { name: 'x c', index: 2, composition: 'rocky', massEarth: 1, radiusEarth: 1, wet: true } as unknown as PlanetSpec
const LIGHT = { hzInnerAU: 0.9, hzOuterAU: 1.6, frostAU: 2.7 }

function input(state: Partial<PlanetState>, extra: Partial<WorldInput> = {}): WorldInput {
  return { planet: PLANET, state: { aAU: 1, tempK: 288, cls: 'temperate', inHabitableZone: true, ...state }, light: LIGHT, tone: 0.6, epochNow: 0, gameNow: 100, ...extra }
}

describe('card voice', () => {
  test('caps data lines read in sentence case; names, numbers, units and proper nouns keep theirs', () => {
    expect(cardCase('TEMPERATE WORLD · LOCKED')).toBe('Temperate world · locked')
    expect(cardCase('TEMP 287 K (−16 °C)')).toBe('Temp 287 K (−16 °C)')
    expect(cardCase("ORBIT 0.88× EARTH'S")).toBe("Orbit 0.88× Earth's")
    expect(cardCase('SUPERMASSIVE BLACK HOLE · Heart of Oraiven')).toBe('Supermassive black hole · Heart of Oraiven')
    expect(cardCase('LB-9193 c · OCEAN WORLD · 281 K')).toBe('LB-9193 c · ocean world · 281 K')
    expect(cardCase('Farus d II')).toBe('Farus d II')
    expect(cardCase('MOON OF Odelis c I · PRESS (F)')).toBe('Moon of Odelis c I · press (F)')
    expect(cardCase('FEEDING A WHITE DWARF')).toBe('Feeding a white dwarf')
    expect(cardCase('STAGE A WHITE DWARF, B RED GIANT')).toBe('Stage A white dwarf, B red giant')
    expect(cardCase('A civilisation for 1.2 billion years')).toBe('A civilisation for 1.2 billion years')
  })
})

describe('world pictures', () => {
  test('a temperate world in the zone lights water and air, and sits inside the green band', () => {
    const p = worldPicture(input({}))
    expect(p.elems.map((e) => [e.icon, e.on])).toEqual([['water', true], ['air', true], ['ice', false]])
    expect(p.band.at).toBeGreaterThan(p.band.inner)
    expect(p.band.at).toBeLessThan(p.band.outer)
    expect(p.ladder).toBeNull()
  })

  test('a lifeless rock shows no ladder and dark water and air', () => {
    const p = worldPicture(input({ cls: 'barren', tempK: 700, aAU: 0.3, inHabitableZone: false }, { planet: { ...PLANET, wet: false, bare: true } }))
    expect(p.elems.filter((e) => e.on)).toEqual([])
    expect(p.ladder).toBeNull()
    expect(p.band.tip).toContain('too hot')
  })

  test('the ladder lights the steps reached, marks the one now, and an under-ice ladder has four steps', () => {
    const surface = worldPicture(input({}, { life: { mode: 1, rung: 5, since: 0, endedAt: -1 } }))
    expect(surface.ladder?.steps.map((s) => s.state)).toEqual(['on', 'on', 'on', 'on', 'now', 'off', 'off'])
    const ice = worldPicture(input({ cls: 'icy-ocean', tempK: 150 }, { life: { mode: 2, rung: 4, since: 0, endedAt: -1 } }))
    expect(ice.ladder?.steps.map((s) => s.rung)).toEqual([1, 4, 5, 7])
    expect(ice.ladder?.steps[1].state).toBe('now')
  })

  test('a fall heard this session leaves a cause mark; a loss on a dead world names its cause', () => {
    const fell = worldPicture(input({}, { life: { mode: 1, rung: 2, since: 0, endedAt: -1 }, fall: { cause: LIFE_CAUSE.impact, time: 50, from: 5, to: 1 } }))
    expect(fell.ladder?.mark?.icon).toBe('impact')
    const dead = worldPicture(input({}, { life: { mode: 1, rung: 0, since: 0, endedAt: 40, cause: LIFE_CAUSE.star }, loss: { cause: LIFE_CAUSE.star, time: 40 } }))
    expect(dead.ladder?.mark?.icon).toBe('star')
    expect(dead.ladder?.steps.every((s) => s.state === 'off')).toBe(true)
  })
})

describe('civ chronicle', () => {
  test('keeps each civ\'s answered turning points and whom it met first', () => {
    const c = new CivChronicle()
    c.noteEvent({ type: 'civContact', civ: 1, other: 2, year: 10 } as SimEvent)
    c.noteEvent({ type: 'civTurn', civ: 1, tp: TP.contact, option: OPTION.trade, year: 12 } as SimEvent)
    c.noteEvent({ type: 'civTurn', civ: 1, tp: TP.leap, option: -1, year: 14 } as SimEvent)
    expect(c.turnsOf(1).map((t) => [t.tp, t.other])).toEqual([[TP.contact, 2]])
    expect(c.metOf(2).get(1)).toBe(10)
  })
})

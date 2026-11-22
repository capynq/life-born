import { describe, expect, test } from 'bun:test'
import { PAUSED_FOCUS, focusLineOf } from '../src/ui/focusLine'
import { formatYears } from '../src/ui/timeScale'
import { YEARS_PER_GAME_SECOND } from '../src/systems/star'
import { galaxyFact, moonFact, planetFact, starFact } from '../src/ui/focusFacts'

describe('focus line', () => {
  test('with nothing selected it shows the time scale at the effective speed', () => {
    expect(focusLineOf(undefined, 1, false)).toBe(`1 s = ${formatYears(YEARS_PER_GAME_SECOND)}`)
    expect(focusLineOf(undefined, 8, false)).toBe(`1 s = ${formatYears(8 * YEARS_PER_GAME_SECOND)}`)
  })

  test('paused with nothing selected shows Paused', () => {
    expect(focusLineOf(undefined, 0, true)).toBe(PAUSED_FOCUS)
  })

  test('a selection shows its fact', () => {
    expect(focusLineOf('g star · 3 planets · 4.2 gyr', 4, false)).toBe('g star · 3 planets · 4.2 gyr')
  })
})

describe('focus facts', () => {
  test('a star names its kind, planets and age', () => {
    expect(starFact('G STAR', 3, '4.2 GYR')).toBe('3 planets · 4.2 gyr')
    expect(starFact('BINARY · a 0.6 + b 0.6', 5, '280 MYR')).toBe('5 planets · 280 myr')
    expect(starFact('PULSAR', 0, '170 MYR')).toBe('pulsar · 170 myr')
    expect(starFact('STAR', 1, '1 GYR')).toBe('1 planet · 1 gyr')
  })

  test('a planet names its class and temperature', () => {
    expect(planetFact({ cls: 'TEMPERATE WORLD', temp: 'TEMP 283 K (10 °C)' })).toBe('temperate world · 283 K')
    expect(planetFact({ cls: 'COLD WORLD · water possible', temp: 'TEMP 254 K' })).toBe('cold world · 254 K')
  })

  test('a galaxy names its shape and member count', () => {
    expect(galaxyFact({ type: 'TYPE GIANT DISC · grew by mergers', members: '120 stars · 2 dead stars' })).toBe('disc · 120 stars')
    expect(moonFact({ type: 'TYPE BARREN MOON', size: 'RADIUS 0.14 EARTH' })).toBe('barren moon · 0.14 earth')
  })
})

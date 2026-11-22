import { describe, expect, test } from 'bun:test'
import { PAUSED_FOCUS, focusLineOf } from '../src/ui/focusLine'
import { formatYears } from '../src/ui/timeScale'
import { YEARS_PER_GAME_SECOND } from '../src/systems/star'
import { galaxyFact, moonFact, planetFact, starFact } from '../src/ui/focusFacts'

describe('focus line', () => {
  test('with nothing selected it shows the time scale at the effective speed', () => {
    expect(focusLineOf(undefined, 1, false)).toBe(`1 SEC = ${formatYears(YEARS_PER_GAME_SECOND)}`)
    expect(focusLineOf(undefined, 8, false)).toBe(`1 SEC = ${formatYears(8 * YEARS_PER_GAME_SECOND)}`)
  })

  test('paused with nothing selected shows Paused', () => {
    expect(focusLineOf(undefined, 0, true)).toBe(PAUSED_FOCUS)
  })

  test('a selection shows its fact', () => {
    expect(focusLineOf('G STAR · 3 PLANETS · 4.2 GYR', 4, false)).toBe('G STAR · 3 PLANETS · 4.2 GYR')
  })
})

describe('focus facts', () => {
  test('a star names its kind, planets and age', () => {
    expect(starFact('G STAR', 3, '4.2 GYR')).toBe('3 PLANETS · 4.2 GYR')
    expect(starFact('BINARY · a 0.6 + b 0.6', 5, '280 MYR')).toBe('5 PLANETS · 280 MYR')
    expect(starFact('PULSAR', 0, '170 MYR')).toBe('PULSAR · 170 MYR')
    expect(starFact('STAR', 1, '1 GYR')).toBe('1 PLANET · 1 GYR')
  })

  test('a planet names its class and temperature', () => {
    expect(planetFact({ cls: 'TEMPERATE WORLD', temp: 'TEMP 283 K (10 °C)' })).toBe('TEMPERATE WORLD · 283 K')
    expect(planetFact({ cls: 'COLD WORLD · WATER POSSIBLE', temp: 'TEMP 254 K' })).toBe('COLD WORLD · 254 K')
  })

  test('a galaxy names its shape and member count', () => {
    expect(galaxyFact({ type: 'TYPE GIANT DISC · SINCE 1.4 GYR', members: '120 STARS · 2 DEAD STARS' })).toBe('DISC · 120 STARS')
    expect(moonFact({ type: 'TYPE BARREN MOON', size: 'RADIUS 0.14 EARTH' })).toBe('BARREN MOON · 0.14 EARTH')
  })
})

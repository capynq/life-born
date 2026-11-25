import { describe, expect, test } from 'bun:test'
import { PAUSED_FOCUS, focusLineOf, spanOf } from '../src/ui/focusLine'
import { RUNG_SCALE } from '../src/worker/pace'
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

describe('focus line at every rung', () => {
  const at = (rung: keyof typeof RUNG_SCALE, speed: number): string => focusLineOf(undefined, speed * RUNG_SCALE[rung], false, rung !== 'cosmic')

  test('the cosmic rung reads the speed ladder in millions of years', () => {
    expect(at('cosmic', 1)).toBe('1 SEC = 2.8 MILLION YEARS')
    expect(at('cosmic', 64)).toBe('1 SEC = 180 MILLION YEARS')
    expect(at('cosmic', 0.25)).toBe('1 SEC = 694 THOUSAND YEARS')
  })

  test('the galaxy, system and world rungs say what one second is at 0.25, 1 and 64x', () => {
    expect(at('galaxy', 0.25)).toBe('1 SEC = 25 THOUSAND YEARS')
    expect(at('galaxy', 1)).toBe('1 SEC = 100 THOUSAND YEARS')
    expect(at('galaxy', 64)).toBe('1 SEC = 6.4 MILLION YEARS')
    expect(at('system', 0.25)).toBe('1 SEC = 250 YEARS')
    expect(at('system', 1)).toBe('1 SEC = 1 THOUSAND YEARS')
    expect(at('system', 64)).toBe('1 SEC = 64 THOUSAND YEARS')
    expect(at('world', 0.25)).toBe('1 SEC = 3 MONTHS')
    expect(at('world', 0.5)).toBe('1 SEC = 6 MONTHS')
    expect(at('world', 1)).toBe('1 SEC = 1 YEAR')
    expect(at('world', 64)).toBe('1 SEC = 64 YEARS')
  })

  test('below a year the span reads in months, then days, and never as zero', () => {
    expect(spanOf(0.5)).toBe('6 MONTHS')
    expect(spanOf(1 / 12)).toBe('1 MONTH')
    expect(spanOf(0.97)).toBe('1 YEAR')
    expect(spanOf(0.02)).toBe('7 DAYS')
    expect(spanOf(0.0001)).toBe('1 DAY')
  })

  test('below the cosmic rung the time scale stays under a selection and paused still reads Paused', () => {
    expect(focusLineOf('G STAR · 3 PLANETS', RUNG_SCALE.world, false, true)).toBe('1 SEC = 1 YEAR')
    expect(focusLineOf('G STAR · 3 PLANETS', 1, false, false)).toBe('G STAR · 3 PLANETS')
    expect(focusLineOf(undefined, RUNG_SCALE.world, true, true)).toBe(PAUSED_FOCUS)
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

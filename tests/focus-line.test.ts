import { describe, expect, test } from 'bun:test'
import { PAUSED_FOCUS, focusLineOf, spanOf } from '../src/ui/focusLine'
import { SPEED_LADDER } from '../src/speedLadder'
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

describe('focus line at every stop', () => {
  const at = (rate: number): string => focusLineOf(undefined, rate, false)
  const words: ReadonlyArray<readonly [number, string]> = [
    [SPEED_LADDER[0], '1 SEC = 1 YEAR'],
    [SPEED_LADDER[1], '1 SEC = 10 YEARS'],
    [SPEED_LADDER[2], '1 SEC = 100 YEARS'],
    [SPEED_LADDER[3], '1 SEC = 1 THOUSAND YEARS'],
    [SPEED_LADDER[4], '1 SEC = 10 THOUSAND YEARS'],
    [SPEED_LADDER[5], '1 SEC = 100 THOUSAND YEARS'],
    [0.25, '1 SEC = 694 THOUSAND YEARS'],
    [0.5, '1 SEC = 1.4 MILLION YEARS'],
    [1, '1 SEC = 2.8 MILLION YEARS'],
    [2, '1 SEC = 5.6 MILLION YEARS'],
    [4, '1 SEC = 11 MILLION YEARS'],
    [8, '1 SEC = 22 MILLION YEARS'],
    [16, '1 SEC = 44 MILLION YEARS'],
    [32, '1 SEC = 89 MILLION YEARS'],
    [64, '1 SEC = 180 MILLION YEARS'],
  ]

  test('every stop of the ladder says what one second is', () => {
    expect(words.map(([rate]) => rate)).toEqual([...SPEED_LADDER])
    for (const [rate, line] of words) {
      expect(at(rate)).toBe(line)
    }
  })

  test('a selection shows its fact at every stop, and paused still reads Paused', () => {
    for (const rate of SPEED_LADDER) {
      expect(focusLineOf('G STAR · 3 PLANETS', rate, false)).toBe('G STAR · 3 PLANETS')
    }
    expect(focusLineOf(undefined, SPEED_LADDER[0], true)).toBe(PAUSED_FOCUS)
  })

  test('below a year the span reads in months, then days, and never as zero', () => {
    expect(spanOf(0.5)).toBe('6 MONTHS')
    expect(spanOf(1 / 12)).toBe('1 MONTH')
    expect(spanOf(0.97)).toBe('1 YEAR')
    expect(spanOf(0.02)).toBe('7 DAYS')
    expect(spanOf(0.0001)).toBe('1 DAY')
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

import { describe, expect, test } from 'bun:test'
import { PAUSED_FOCUS, focusLineOf, spanOf } from '../src/ui/focusLine'
import { SPEED_LADDER } from '../src/speedLadder'
import { formatYears } from '../src/ui/timeScale'
import { YEARS_PER_GAME_SECOND } from '../src/systems/star'
import { galaxyFact, moonFact, planetFact, starFact } from '../src/ui/focusFacts'

describe('focus line', () => {
  test('with nothing selected it shows the time scale at the effective speed', () => {
    expect(focusLineOf(undefined, 1, false)).toBe(`1 sec = ${formatYears(YEARS_PER_GAME_SECOND)}`)
    expect(focusLineOf(undefined, 8, false)).toBe(`1 sec = ${formatYears(8 * YEARS_PER_GAME_SECOND)}`)
  })

  test('paused with nothing selected shows Paused', () => {
    expect(focusLineOf(undefined, 0, true)).toBe(PAUSED_FOCUS)
  })

  test('a selection shows its fact', () => {
    expect(focusLineOf('G star · 3 planets · 4.2 Gyr', 4, false)).toBe('G star · 3 planets · 4.2 Gyr')
  })
})

describe('focus line at every stop', () => {
  const at = (rate: number): string => focusLineOf(undefined, rate, false)
  const words: ReadonlyArray<readonly [number, string]> = [
    [SPEED_LADDER[0], '1 sec = 3 months'],
    [SPEED_LADDER[1], '1 sec = 6 months'],
    [SPEED_LADDER[2], '1 sec = 1 year'],
    [SPEED_LADDER[3], '1 sec = 2 years'],
    [SPEED_LADDER[4], '1 sec = 5 years'],
    [SPEED_LADDER[5], '1 sec = 10 years'],
    [SPEED_LADDER[6], '1 sec = 25 years'],
    [SPEED_LADDER[7], '1 sec = 50 years'],
    [SPEED_LADDER[8], '1 sec = 100 years'],
    [SPEED_LADDER[9], '1 sec = 250 years'],
    [SPEED_LADDER[10], '1 sec = 500 years'],
    [SPEED_LADDER[11], '1 sec = 1 thousand years'],
    [SPEED_LADDER[12], '1 sec = 2.5 thousand years'],
    [SPEED_LADDER[13], '1 sec = 5 thousand years'],
    [SPEED_LADDER[14], '1 sec = 10 thousand years'],
    [SPEED_LADDER[15], '1 sec = 25 thousand years'],
    [SPEED_LADDER[16], '1 sec = 50 thousand years'],
    [SPEED_LADDER[17], '1 sec = 100 thousand years'],
    [SPEED_LADDER[18], '1 sec = 250 thousand years'],
    [0.25, '1 sec = 694 thousand years'],
    [0.5, '1 sec = 1.4 million years'],
    [1, '1 sec = 2.8 million years'],
    [2, '1 sec = 5.6 million years'],
    [4, '1 sec = 11 million years'],
    [8, '1 sec = 22 million years'],
    [16, '1 sec = 44 million years'],
    [32, '1 sec = 89 million years'],
    [64, '1 sec = 180 million years'],
  ]

  test('every stop of the ladder says what one second is', () => {
    expect(words.map(([rate]) => rate)).toEqual([...SPEED_LADDER])
    for (const [rate, line] of words) {
      expect(at(rate)).toBe(line)
    }
  })

  test('a selection shows its fact at every stop, and paused still reads Paused', () => {
    for (const rate of SPEED_LADDER) {
      expect(focusLineOf('G star · 3 planets', rate, false)).toBe('G star · 3 planets')
    }
    expect(focusLineOf(undefined, SPEED_LADDER[0], true)).toBe(PAUSED_FOCUS)
  })

  test('below a year the span reads in months, then days, and never as zero', () => {
    expect(spanOf(0.5)).toBe('6 months')
    expect(spanOf(1 / 12)).toBe('1 month')
    expect(spanOf(0.97)).toBe('1 year')
    expect(spanOf(0.02)).toBe('7 days')
    expect(spanOf(0.0001)).toBe('1 day')
  })
})

describe('focus facts', () => {
  test('a star names its kind, planets and age', () => {
    expect(starFact('G star', 3, '4.2 Gyr')).toBe('3 planets · 4.2 Gyr')
    expect(starFact('Binary · a 0.6 + b 0.6', 5, '280 Myr')).toBe('5 planets · 280 Myr')
    expect(starFact('Pulsar', 0, '170 Myr')).toBe('Pulsar · 170 Myr')
    expect(starFact('Star', 1, '1 Gyr')).toBe('1 planet · 1 Gyr')
  })

  test('a planet names its class and temperature', () => {
    expect(planetFact({ cls: 'Temperate world', temp: 'Temp 283 K (10 °C)' })).toBe('Temperate world · 283 K')
    expect(planetFact({ cls: 'Cold world · water possible', temp: 'Temp 254 K' })).toBe('Cold world · 254 K')
  })

  test('a galaxy names its shape and member count', () => {
    expect(galaxyFact({ type: 'Type giant disc · since 1.4 Gyr', members: '120 stars · 2 dead stars' })).toBe('Disc · 120 stars')
    expect(moonFact({ type: 'Type barren moon', size: 'Radius 0.14 Earth' })).toBe('Barren moon · 0.14 Earth')
  })
})

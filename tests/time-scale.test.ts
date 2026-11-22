import { describe, expect, test } from 'bun:test'
import { STELLAR } from '../src/config'
import { lifetimeOf } from '../src/features/stellarEvolution'
import { formatOrbit, formatYears, formatYearsShort, keplerYears, yearsOf } from '../src/ui/timeScale'
import { starLifetimeYears, YEARS_PER_GAME_SECOND } from '../src/systems/star'

describe('the mapping from game time to years', () => {
  test('a Sun-like star (massRef) lives about 10 billion years', () => {
    expect(starLifetimeYears(STELLAR.massRef)).toBeCloseTo(1e10, -2)
    expect(yearsOf(STELLAR.tauRef)).toBeCloseTo(1e10, -2)
  })

  test('one game second is about 2.78 million years', () => {
    expect(YEARS_PER_GAME_SECOND).toBeCloseTo(2.7778e6, -2)
    expect(yearsOf(60)).toBeCloseTo(1.6667e8, -4)
  })

  test('the star lifetime matches the simulation lifetime at every mass', () => {
    for (const mass of [0.5, 2, 6, 12, 30, 60, 200]) {
      expect(starLifetimeYears(mass)).toBeCloseTo(lifetimeOf(mass) * YEARS_PER_GAME_SECOND, 0)
    }
  })

  test('negative game time reads as zero years', () => {
    expect(yearsOf(-5)).toBe(0)
  })
})

describe('formatYears', () => {
  test('whole years and thousands below a million', () => {
    expect(formatYears(0)).toBe('0 YEARS')
    expect(formatYears(340)).toBe('340 YEARS')
    expect(formatYears(340e3)).toBe('340 THOUSAND YEARS')
    expect(formatYears(999e3)).toBe('999 THOUSAND YEARS')
  })

  test('two significant figures below 100 million, so 1x focus reads 2.8 MILLION', () => {
    expect(formatYears(2.78e6)).toBe('2.8 MILLION YEARS')
    expect(formatYears(3.4e6)).toBe('3.4 MILLION YEARS')
    expect(formatYears(13.9e6)).toBe('14 MILLION YEARS')
    expect(formatYears(99.4e6)).toBe('99 MILLION YEARS')
    expect(formatYears(999.6e3)).toBe('1 MILLION YEARS')
  })

  test('two significant figures from 100 million to a billion', () => {
    expect(formatYears(340e6)).toBe('340 MILLION YEARS')
    expect(formatYears(123e6)).toBe('120 MILLION YEARS')
    expect(formatYears(990e6)).toBe('990 MILLION YEARS')
  })

  test('two significant figures in billions', () => {
    expect(formatYears(1.2e9)).toBe('1.2 BILLION YEARS')
    expect(formatYears(9.96e9)).toBe('10 BILLION YEARS')
    expect(formatYears(999.6e6)).toBe('1 BILLION YEARS')
  })
})

describe('formatYearsShort', () => {
  test('astronomers abbreviations for the event log', () => {
    expect(formatYearsShort(180e6)).toBe('180 MYR')
    expect(formatYearsShort(1.7e9)).toBe('1.7 GYR')
    expect(formatYearsShort(13.9e6)).toBe('14 MYR')
    expect(formatYearsShort(340e3)).toBe('340 KYR')
    expect(formatYearsShort(0)).toBe('0 YR')
  })
})

describe('formatOrbit', () => {
  test('days under one Earth year', () => {
    expect(formatOrbit(0.32)).toBe('117 DAYS')
    expect(formatOrbit(1 / 365.25)).toBe('1 DAY')
    expect(formatOrbit(1e-4)).toBe('LESS THAN A DAY')
  })

  test('Earth years from one year up', () => {
    expect(formatOrbit(1)).toBe('1 EARTH YEAR')
    expect(formatOrbit(3.4)).toBe('3.4 EARTH YEARS')
    expect(formatOrbit(12.34)).toBe('12 EARTH YEARS')
  })
})

describe('keplerYears', () => {
  test('one AU around a Sun is one Earth year, and a star of 4 suns halves the period', () => {
    expect(keplerYears(1, 12)).toBeCloseTo(1, 10)
    expect(keplerYears(4, 48)).toBeCloseTo(4, 10)
  })
})

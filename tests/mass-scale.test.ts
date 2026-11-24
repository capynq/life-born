import { describe, expect, test } from 'bun:test'
import { GALAXY_A, SMBH, STAR_FORMATION, STELLAR } from '../src/config'
import { Kind } from '../src/sim/bodies'
import { GAME_MASS_PER_SUN } from '../src/systems/star'
import {
  CENTRAL_FLOOR_SUNS,
  HOLE_MIN_SUNS,
  LIGHT_STARS,
  NS_MAX_SUNS,
  NS_MIN_SUNS,
  SUPERNOVA_SUNS,
  TRUE_UP_TO_SUNS,
  WD_MAX_SUNS,
  WD_MIN_SUNS,
  holeSuns,
  massSuns,
  centralHoleSuns,
  massSunsText,
  sunsWords,
  neutronStarSuns,
  starSuns,
  whiteDwarfSuns,
} from '../src/ui/massScale'

const KNEE = TRUE_UP_TO_SUNS * GAME_MASS_PER_SUN
const WD_FLOOR = STELLAR.wdBase + STELLAR.wdSlope * STAR_FORMATION.imfMinMass

describe('stars: true up to the knee, supernova threshold reads 8, smooth and monotone above', () => {
  const rows: { game: number; suns: number }[] = [
    { game: 1.2, suns: 0.1 },
    { game: GAME_MASS_PER_SUN, suns: 1 },
    { game: KNEE, suns: TRUE_UP_TO_SUNS },
    { game: STELLAR.wdMax, suns: SUPERNOVA_SUNS },
  ]
  for (const row of rows) {
    test(`${row.game} game mass reads ${row.suns} suns`, () => {
      expect(starSuns(row.game)).toBeCloseTo(row.suns, 9)
    })
  }

  test('the top birth and the black-hole threshold read sensibly', () => {
    expect(starSuns(STAR_FORMATION.maxStarMass)).toBeCloseTo(11.85, 2)
    expect(starSuns(STELLAR.nsMax)).toBeCloseTo(36.03, 2)
  })

  test('the slope is 1 at the knee and the curve never falls', () => {
    const step = 1e-6
    expect((starSuns(KNEE + step) - starSuns(KNEE - step)) / (2 * step / GAME_MASS_PER_SUN)).toBeCloseTo(1, 4)
    let last = 0
    for (let m = 0.5; m <= 200; m += 0.5) {
      expect(starSuns(m)).toBeGreaterThan(last)
      last = starSuns(m)
    }
  })
})

describe('remnants read their own realistic ranges', () => {
  const rows: { name: string; of: (m: number) => number; lo: number; loSuns: number; hi: number; hiSuns: number }[] = [
    { name: 'white dwarf', of: whiteDwarfSuns, lo: WD_FLOOR, loSuns: WD_MIN_SUNS, hi: STELLAR.wdLimit, hiSuns: WD_MAX_SUNS },
    { name: 'neutron star', of: neutronStarSuns, lo: STELLAR.nsMass, loSuns: NS_MIN_SUNS, hi: GALAXY_A.nsLimit, hiSuns: NS_MAX_SUNS },
  ]
  for (const row of rows) {
    test(`a ${row.name} spans ${row.loSuns} to ${row.hiSuns} over its sim range, and clamps outside it`, () => {
      expect(row.of(row.lo)).toBeCloseTo(row.loSuns, 9)
      expect(row.of(row.hi)).toBeCloseTo(row.hiSuns, 9)
      expect(row.of(row.hi * 10)).toBe(row.hiSuns)
      expect(row.of((row.lo + row.hi) / 2)).toBeGreaterThan(row.loSuns)
      expect(row.of((row.lo + row.hi) / 2)).toBeLessThan(row.hiSuns)
      expect(row.of(row.lo / 2)).toBeLessThan(row.loSuns)
    })
  }

  test('a white dwarf born from the lightest star reads about 0.6 and from a supernova-mass progenitor 1.4', () => {
    expect(whiteDwarfSuns(STELLAR.wdBase + STELLAR.wdSlope * STAR_FORMATION.imfMinMass)).toBeCloseTo(0.6, 9)
    expect(whiteDwarfSuns(Math.min(STELLAR.wdMax, STELLAR.wdLimit, STELLAR.wdBase + STELLAR.wdSlope * STELLAR.wdMax))).toBe(1.4)
  })

  test('holes start at 5 at the neutron-star collapse mass and only rise: a promotion changes nothing', () => {
    expect(holeSuns(GALAXY_A.nsLimit)).toBe(HOLE_MIN_SUNS)
    expect(holeSuns(1)).toBe(HOLE_MIN_SUNS)
    expect(holeSuns(STELLAR.bhFraction * STELLAR.nsMax)).toBeGreaterThan(9)
    expect(holeSuns(150)).toBeGreaterThan(holeSuns(STELLAR.bhFraction * STELLAR.nsMax))
    expect(holeSuns(1000)).toBeGreaterThan(holeSuns(150))
  })

  test('the kinds dispatch to their own map', () => {
    expect(massSuns(Kind.Star, STELLAR.wdMax)).toBeCloseTo(8, 9)
    expect(massSuns(Kind.WhiteDwarf, STELLAR.wdLimit)).toBe(1.4)
    expect(massSuns(Kind.NeutronStar, STELLAR.nsMass)).toBeCloseTo(1.4, 9)
    expect(massSuns(Kind.BlackHole, 21)).toBe(holeSuns(21))
    expect(massSunsText(Kind.WhiteDwarf, 1.75)).toBe('0.60')
    expect(massSunsText(Kind.Star, STELLAR.wdMax)).toBe('8.0')
  })
})

describe('galaxy scale and central holes', () => {
  test('a light stands for 100 million stars; a central hole is proportional to game mass, the floor reading 4 million', () => {
    expect(LIGHT_STARS).toBe(1e8)
    const rows: { game: number; suns: number }[] = [
      { game: SMBH.floorMass, suns: CENTRAL_FLOOR_SUNS },
      { game: 300, suns: 2 * CENTRAL_FLOOR_SUNS },
      { game: 1000, suns: (1000 / SMBH.floorMass) * CENTRAL_FLOOR_SUNS },
    ]
    for (const row of rows) {
      expect(centralHoleSuns(row.game)).toBeCloseTo(row.suns, 3)
    }
  })

  test('big counts in words', () => {
    const rows: [number, string][] = [
      [999_999, '999,999'],
      [1e6, '1 MILLION'],
      [4e6, '4 MILLION'],
      [26_666_667, '27 MILLION'],
      [1e9, '1 BILLION'],
      [7.24e9, '7.2 BILLION'],
      [999.6e6, '1 BILLION'],
      [4.2e11, '420 BILLION'],
      [1.2e12, '1.2 TRILLION'],
    ]
    for (const [suns, words] of rows) {
      expect(sunsWords(suns)).toBe(words)
    }
  })
})

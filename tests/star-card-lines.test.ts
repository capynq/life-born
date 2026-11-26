import { describe, expect, test } from 'bun:test'
import { Flag, Kind } from '../src/sim/bodies'
import { cardLines, pairStageText, tagLivingStar, type CardNaming } from '../src/ui/describe'
import { starClassOf } from '../src/ui/starClass'
import { GAME_MASS_PER_SUN, YEARS_PER_GAME_SECOND, starLifetimeYears } from '../src/systems/star'
import { formatYears } from '../src/ui/timeScale'
import type { PairDisplay } from '../src/systems/pairDisplay'

const NAMING: CardNaming = { name: 'Vela', tag: 'LB-1', generated: 'Vela', editable: true }
const sun = (n: number): number => n * GAME_MASS_PER_SUN

function pairOf(stage: PairDisplay['stage']): PairDisplay {
  return { regime: 'wide', stage, mA: sun(1), mB: sun(0.5), sep: 1, lum: 1, lightMass: sun(1), a0: 1, e: 0, omega: 0, m0: 0 }
}

describe('star classes', () => {
  test('mass bands follow the close-up colour ramp', () => {
    expect(starClassOf(sun(0.2))).toBe('RED DWARF')
    expect(starClassOf(sun(0.6))).toBe('ORANGE DWARF')
    expect(starClassOf(sun(1))).toBe('SUN-LIKE STAR')
    expect(starClassOf(sun(1.8))).toBe('WHITE STAR')
    expect(starClassOf(sun(2.5))).toBe('BLUE-WHITE STAR')
    expect(starClassOf(sun(3))).toBe('BLUE GIANT')
    expect(starClassOf(sun(20))).toBe('BLUE GIANT')
  })

  test('a named star card says its class, a giant stays a red giant', () => {
    expect(cardLines(Kind.Star, sun(0.2), 0, 0, 0, NAMING).kind).toBe('RED DWARF')
    expect(cardLines(Kind.Star, sun(1), Flag.Giant, 0, 0, NAMING).kind).toBe('RED GIANT')
  })
})

describe('remnant ages', () => {
  test('a white dwarf shows its age since birth and the time it has been a dwarf', () => {
    const remnantGameS = 170e6 / YEARS_PER_GAME_SECOND
    const lines = cardLines(Kind.WhiteDwarf, sun(0.6), 0, remnantGameS, 0, NAMING, { progenitor: sun(2.6) })
    expect(lines.age).toBe(`AGE ${formatYears(170e6 + starLifetimeYears(sun(2.6)))}`)
    expect(lines.stage).toBe('STAGE WHITE DWARF FOR 170 MILLION YEARS')
    expect(lines.mass).toBe('MASS 1.4 SUN · 5.7 SUN WHEN A STAR')
  })

  test('a remnant of unknown progenitor keeps its own age and no stage', () => {
    const lines = cardLines(Kind.WhiteDwarf, sun(0.6), 0, 5, 0, NAMING)
    expect(lines.age.startsWith('AGE ')).toBe(true)
    expect(lines.stage).toBeUndefined()
  })
})

describe('pair stage lines', () => {
  test('a white dwarf beside a star names both', () => {
    expect(pairStageText(pairOf('wdStar'), false)).toBe('STAGE A WHITE DWARF, B MAIN SEQUENCE')
    expect(pairStageText(pairOf('accreting'), true)).toBe('STAGE A WHITE DWARF, B RED GIANT')
  })

  test('a common envelope says the pair is spiralling in', () => {
    expect(pairStageText(pairOf('commonEnvelope'), true)).toBe('STAGE COMMON ENVELOPE · SPIRALLING IN')
  })

  test('a pair of two living stars keeps the single-star stage', () => {
    expect(pairStageText(pairOf('pair'), false)).toBeUndefined()
  })
})

describe('the rows of a pair whose A has died (LB-78)', () => {
  function row(stage: PairDisplay['stage']): { life?: string; spin?: string } {
    const lines = { life: 'ABOUT 80 BILLION YEARS LEFT', spin: 'TURNS EVERY 24 DAYS' }
    tagLivingStar(lines, pairOf(stage))
    return lines
  }

  test('a white dwarf and a star, and a star feeding a white dwarf, name B on the time left and the turning', () => {
    for (const stage of ['wdStar', 'accreting'] as const) {
      expect(row(stage)).toEqual({ life: 'ABOUT 80 BILLION YEARS LEFT · STAR B', spin: 'TURNS EVERY 24 DAYS · STAR B' })
    }
  })

  test('two living stars, a common envelope and a row that is not there stay as they were', () => {
    expect(row('pair')).toEqual({ life: 'ABOUT 80 BILLION YEARS LEFT', spin: 'TURNS EVERY 24 DAYS' })
    expect(row('commonEnvelope')).toEqual({ life: 'ABOUT 80 BILLION YEARS LEFT', spin: 'TURNS EVERY 24 DAYS' })
    const none = {}
    tagLivingStar(none, pairOf('wdStar'))
    expect(none).toEqual({})
  })
})

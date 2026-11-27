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
    expect(starClassOf(sun(0.2))).toBe('Red dwarf')
    expect(starClassOf(sun(0.6))).toBe('Orange dwarf')
    expect(starClassOf(sun(1))).toBe('Sun-like star')
    expect(starClassOf(sun(1.8))).toBe('White star')
    expect(starClassOf(sun(2.5))).toBe('Blue-white star')
    expect(starClassOf(sun(3))).toBe('Blue giant')
    expect(starClassOf(sun(20))).toBe('Blue giant')
  })

  test('a named star card says its class, a giant stays a red giant', () => {
    expect(cardLines(Kind.Star, sun(0.2), 0, 0, 0, NAMING).kind).toBe('Red dwarf')
    expect(cardLines(Kind.Star, sun(1), Flag.Giant, 0, 0, NAMING).kind).toBe('Red giant')
  })
})

describe('remnant ages', () => {
  test('a white dwarf shows its age since birth and the time it has been a dwarf', () => {
    const remnantGameS = 170e6 / YEARS_PER_GAME_SECOND
    const lines = cardLines(Kind.WhiteDwarf, sun(0.6), 0, remnantGameS, 0, NAMING, { progenitor: sun(2.6) })
    expect(lines.age).toBe(`Age ${formatYears(170e6 + starLifetimeYears(sun(2.6)))}`)
    expect(lines.stage).toBe('Stage white dwarf for 170 million years')
    expect(lines.mass).toBe('Mass 1.4 Sun · 5.7 Sun when a star')
  })

  test('a remnant of unknown progenitor keeps its own age and no stage', () => {
    const lines = cardLines(Kind.WhiteDwarf, sun(0.6), 0, 5, 0, NAMING)
    expect(lines.age.startsWith('Age ')).toBe(true)
    expect(lines.stage).toBeUndefined()
  })
})

describe('pair stage lines', () => {
  test('a white dwarf beside a star names both', () => {
    expect(pairStageText(pairOf('wdStar'), false)).toBe('Stage A white dwarf, B main sequence')
    expect(pairStageText(pairOf('accreting'), true)).toBe('Stage A white dwarf, B red giant')
  })

  test('a common envelope says the pair is spiralling in', () => {
    expect(pairStageText(pairOf('commonEnvelope'), true)).toBe('Stage common envelope · spiralling in')
  })

  test('a pair of two living stars keeps the single-star stage', () => {
    expect(pairStageText(pairOf('pair'), false)).toBeUndefined()
  })
})

describe('the rows of a pair whose a has died (LB-78)', () => {
  function row(stage: PairDisplay['stage']): { life?: string; spin?: string } {
    const lines = { life: 'About 80 billion years left', spin: 'Turns every 24 days' }
    tagLivingStar(lines, pairOf(stage))
    return lines
  }

  test('a white dwarf and a star, and a star feeding a white dwarf, name B on the time left and the turning', () => {
    for (const stage of ['wdStar', 'accreting'] as const) {
      expect(row(stage)).toEqual({ life: 'About 80 billion years left · star B', spin: 'Turns every 24 days · star B' })
    }
  })

  test('two living stars, a common envelope and a row that is not there stay as they were', () => {
    expect(row('pair')).toEqual({ life: 'About 80 billion years left', spin: 'Turns every 24 days' })
    expect(row('commonEnvelope')).toEqual({ life: 'About 80 billion years left', spin: 'Turns every 24 days' })
    const none = {}
    tagLivingStar(none, pairOf('wdStar'))
    expect(none).toEqual({})
  })
})

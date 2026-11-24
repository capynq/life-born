import { describe, expect, test } from 'bun:test'
import { LiveMeasure, emptyLive } from '../src/galaxies/measure'
import { Kind } from '../src/sim/bodies'
import { pairDisplayOf } from '../src/systems/pairDisplay'
import { cardLines, galaxyCardLines, pairCardLine, pairMassText } from '../src/ui/describe'
import { hoverTextOf } from '../src/ui/tooltip'
import { starClassOf } from '../src/ui/starClass'
import { STELLAR } from '../src/config'
import { allocateFrame } from '../src/worker/frameData'

const PAIR_BOTH_STARS = 1
const PAIR_WD_STAR = 3

function pair(stage: number, mA: number, mB: number) {
  const shown = pairDisplayOf(1, 9, stage, mA, mB, 1)
  if (shown === null) {
    throw new Error('no pair')
  }
  return shown
}

describe('a pair reads each component on its own map, and the total is their sum', () => {
  test('two stars: the BINARY line, the MASS row and the hover agree', () => {
    const shown = pair(PAIR_BOTH_STARS, 35, 12)
    expect(pairCardLine(shown).startsWith('BINARY · A 8.0 SUN + B 1.0 SUN')).toBe(true)
    expect(pairMassText(shown)).toBe('9.0 SUN · A + B')
    expect(cardLines(Kind.Star, 47, 0, 0, 0, undefined, { pair: shown }).mass).toBe('MASS 9.0 SUN · A + B')
    expect(hoverTextOf(Kind.Star, 47, 0, 0, shown)).toBe('STAR · 9.0 SUN · A + B')
  })

  test('a white dwarf and a star: A reads by the dwarf map', () => {
    const shown = pair(PAIR_WD_STAR, 4.2, 12)
    expect(pairCardLine(shown).startsWith('BINARY · A 1.4 SUN + B 1.0 SUN')).toBe(true)
    expect(pairMassText(shown)).toBe('2.4 SUN · A + B')
  })
})

describe('a galaxy sums its bodies on the one scale', () => {
  test('a star, a white dwarf, a neutron star and a hole add up their own readings', () => {
    const frame = allocateFrame(8)
    const bodies: [number, number][] = [
      [Kind.Star, 12],
      [Kind.WhiteDwarf, 4.2],
      [Kind.NeutronStar, 4.2],
      [Kind.BlackHole, 7],
    ]
    bodies.forEach(([kind, mass], i) => {
      frame.id[i] = i + 1
      frame.kind[i] = kind
      frame.mass[i] = mass
    })
    frame.count = bodies.length
    const live = new LiveMeasure(1).measure(frame as never, new Set([1, 2, 3, 4]), emptyLive())
    expect(live?.labelSuns).toBeCloseTo(1 + 1.4 + 1.4 + 5, 5)
    expect(live?.stellarMass).toBeCloseTo(12 + 4.2 + 4.2 + 7, 5)
  })

  test('the card phrase rounds the sum', () => {
    const live = { stars: 3, whiteDwarfs: 0, neutronStars: 0, blackHoles: 0, labelSuns: 1234.4, planets: 0, habitable: 0, age: 0 }
    expect(galaxyCardLines({ name: 'Vorlor', tag: 'LBG-1' }, 'STANDARD DISC', live).mass).toBe('STELLAR MASS ABOUT 1,234 SUNS')
  })
})

describe('the star class', () => {
  test('a hot star at the supernova threshold, which reads 8 suns, is a blue giant; just under it is not', () => {
    expect(starClassOf(STELLAR.wdMax)).toBe('BLUE GIANT')
    expect(starClassOf(STELLAR.wdMax - 0.5)).toBe('BLUE-WHITE STAR')
  })
})

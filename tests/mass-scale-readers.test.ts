import { describe, expect, test } from 'bun:test'
import { HOLE_STATE } from '../src/features/smbh'
import { LiveMeasure, emptyLive } from '../src/galaxies/measure'
import { Kind } from '../src/sim/bodies'
import { pairDisplayOf } from '../src/systems/pairDisplay'
import { cardLines, galaxyCardLines, pairCardLine, pairMassText } from '../src/ui/describe'
import { hoverTextOf } from '../src/ui/tooltip'
import { starClassOf } from '../src/ui/starClass'
import { STELLAR } from '../src/config'
import { centralHoleSuns, holeSuns } from '../src/ui/massScale'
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
  test('two stars: the binary line, the mass row and the hover agree', () => {
    const shown = pair(PAIR_BOTH_STARS, 35, 12)
    expect(pairCardLine(shown).startsWith('Binary · A 8.0 Sun + B 1.0 Sun')).toBe(true)
    expect(pairMassText(shown)).toBe('9.0 Sun · A + B')
    expect(cardLines(Kind.Star, 47, 0, 0, 0, undefined, { pair: shown }).mass).toBe('Mass 9.0 Sun · A + B')
    expect(hoverTextOf(Kind.Star, 47, 0, 0, shown)).toBe('Star · 9.0 Sun · A + B')
  })

  test('a white dwarf and a star: A reads by the dwarf map', () => {
    const shown = pair(PAIR_WD_STAR, 4.2, 12)
    expect(pairCardLine(shown).startsWith('Binary · A 1.4 Sun + B 1.0 Sun')).toBe(true)
    expect(pairMassText(shown)).toBe('2.4 Sun · A + B')
  })
})

describe('a galaxy reads at galaxy scale: each light counts for 100 million stars', () => {
  function measured(holeState: number) {
    const frame = allocateFrame(8)
    const bodies: [number, number][] = [
      [Kind.Star, 12],
      [Kind.WhiteDwarf, 4.2],
      [Kind.NeutronStar, 4.2],
      [Kind.BlackHole, 1000],
    ]
    bodies.forEach(([kind, mass], i) => {
      frame.id[i] = i + 1
      frame.kind[i] = kind
      frame.mass[i] = mass
    })
    frame.holeState[3] = holeState
    frame.count = bodies.length
    return new LiveMeasure(1).measure(frame as never, new Set([1, 2, 3, 4]), emptyLive())
  }

  test('a stellar hole counts as a light, a central hole at its own scale', () => {
    expect(measured(0)?.galaxySuns).toBeCloseTo(1e8 * (1 + 1.4 + 1.4 + holeSuns(1000)), -2)
    expect(measured(HOLE_STATE.belowTarget)?.galaxySuns).toBeCloseTo(1e8 * (1 + 1.4 + 1.4) + centralHoleSuns(1000), -2)
    expect(measured(0)?.stellarMass).toBeCloseTo(12 + 4.2 + 4.2 + 1000, 5)
  })

  test('the card phrase is in words', () => {
    const live = (galaxySuns: number) => ({ stars: 3, whiteDwarfs: 0, neutronStars: 0, blackHoles: 0, galaxySuns, planets: 0, habitable: 0, age: 0 })
    const rows: [number, string][] = [
      [7e9, 'Stellar mass about 7 billion Suns'],
      [7.24e9, 'Stellar mass about 7.2 billion Suns'],
      [1e8, 'Stellar mass about 100 million Suns'],
      [4.2e11, 'Stellar mass about 420 billion Suns'],
      [999.6e9, 'Stellar mass about 1 trillion Suns'],
      [2.5e12, 'Stellar mass about 2.5 trillion Suns'],
      [5e5, 'Stellar mass about 500,000 Suns'],
    ]
    for (const [suns, text] of rows) {
      expect(galaxyCardLines({ name: 'Vorlor', tag: 'LBG-1' }, 'Standard disc', live(suns)).mass).toBe(text)
    }
  })

  test('the hole line pulls like a share of its stars, from the sim ratio, and keeps the feeding-limit note', () => {
    const live = { stars: 3, whiteDwarfs: 0, neutronStars: 0, blackHoles: 1, galaxySuns: 1e9, planets: 0, habitable: 0, age: 0 }
    expect(galaxyCardLines({ name: 'Vorlor', tag: 'LBG-1' }, 'Standard disc', live, undefined, { mass: 150, stellarMass: 1500, full: true }).hole).toBe('Black hole pulls like 10% of its stars · at its feeding limit')
  })
})

describe('a central hole reads in millions of suns at every reader', () => {
  test('the card and the hover take the central flag', () => {
    expect(cardLines(Kind.BlackHole, 150, 0, 0, 0, undefined, { central: true }).mass).toBe('Mass 4 million Sun')
    expect(cardLines(Kind.BlackHole, 1000, 0, 0, 0, undefined, { central: true }).mass).toBe('Mass 27 million Sun')
    expect(cardLines(Kind.BlackHole, 150).mass).toBe('Mass 52 Sun')
    expect(hoverTextOf(Kind.BlackHole, 150, 0, 0, null, true)).toBe('Black hole · 4 million Sun')
    expect(hoverTextOf(Kind.BlackHole, 150)).toBe('Black hole · 52 Sun')
  })
})

describe('the star class', () => {
  test('a hot star at the supernova threshold, which reads 8 suns, is a blue giant; just under it is not', () => {
    expect(starClassOf(STELLAR.wdMax)).toBe('Blue giant')
    expect(starClassOf(STELLAR.wdMax - 0.5)).toBe('Blue-white star')
  })
})

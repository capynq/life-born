import { describe, expect, test } from 'bun:test'
import { Flag, Kind, radiusFor } from '../src/sim/bodies'
import { selfKindOf } from '../src/render/selfKind'
import { Z0, bodyRadiusPx, closeMaxZoom } from '../src/render/closeup'
import { holeAxis } from '../src/systems/holeAxis'
import { jetAxis } from '../src/features/blackHoleJets/jet'
import { feedingText, neutronSpinText, periodText, selfCardLine } from '../src/ui/selfCardLines'
import { displayPeriodS, spotCoverOf, starSurfaceLook } from '../src/render/closeStarLook'
import { beamStrength } from '../src/render/remnantFacts'
import { selfTarget } from '../src/render/closeSelfSize'
import { holeShadowPx } from '../src/render/holeSize'

describe('which bodies have a close-up of their own', () => {
  test('stars, remnants, holes and rogue planets, not system planets', () => {
    expect(selfKindOf(Kind.Star, 0)).toBe('star')
    expect(selfKindOf(Kind.Star, Flag.Giant)).toBe('star')
    expect(selfKindOf(Kind.WhiteDwarf, 0)).toBe('whiteDwarf')
    expect(selfKindOf(Kind.NeutronStar, 0)).toBe('neutron')
    expect(selfKindOf(Kind.BlackHole, 0)).toBe('hole')
    expect(selfKindOf(Kind.Planet, Flag.Rogue)).toBe('rogue')
    expect(selfKindOf(Kind.Planet, 0)).toBeNull()
    expect(selfKindOf(Kind.Dust, 0)).toBeNull()
  })
})

describe('no ladder: a body grows by size alone', () => {
  test('a star, giant, white dwarf and hole keep their map size up to Z0 and grow past the old 5 px cap', () => {
    for (const focus of [
      { kind: 'star' as const, giant: false, protostar: false, disc: null, mass: 12 },
      { kind: 'star' as const, giant: true, protostar: false, disc: null, mass: 20 },
      { kind: 'whiteDwarf' as const, giant: false, protostar: false, disc: null, mass: 3 },
      { kind: 'hole' as const, giant: false, protostar: false, disc: null, mass: 21 },
      { kind: 'hole' as const, giant: false, protostar: false, disc: null, mass: 600 },
    ]) {
      const target = selfTarget(focus)
      expect(bodyRadiusPx(target.basePx, Z0)).toBe(target.basePx)
      expect(bodyRadiusPx(target.basePx, closeMaxZoom(target, 427, 240))).toBeGreaterThan(5)
    }
  })
})

describe('hole axis', () => {
  test('the page copy equals the sim jetAxis', () => {
    for (const [seed, id, t] of [[1, 5, 0], [7, 9171, 123.4], [42, 100000, 9999], [3, 0, 1e6]]) {
      expect(holeAxis(seed, id, t)).toBe(jetAxis(seed, id, t))
    }
  })
})

describe('card lines', () => {
  test('periods read in plain words', () => {
    expect(periodText(25 * 86400)).toBe('25 days')
    expect(periodText(3 * 86400 * 365.25)).toBe('3.0 years'.replace('.0', ''))
    expect(periodText(5 * 3600)).toBe('5.0 hours'.replace('.0', ''))
    expect(periodText(0)).toBe('not turning')
  })

  test('a neutron star reads its spin and whether it beams', () => {
    expect(neutronSpinText(1 / 30)).toBe('30 times a second')
    expect(neutronSpinText(8)).toBe('once every 8 seconds')
    expect(selfCardLine(Kind.NeutronStar, { omega: 1, periodS: 1 / 30, pulsar: true }, 0, false)).toBe('Spin 30 times a second · beaming')
    expect(selfCardLine(Kind.NeutronStar, { omega: 1, periodS: 8, pulsar: false }, 0, false)).toBe('Spin once every 8 seconds · no longer beaming')
  })

  test('a hole reads its feeding as a share of its limit', () => {
    expect(feedingText(0, false)).toBe('quiet')
    expect(feedingText(-0.03, false)).toBe('3% of its limit')
    expect(feedingText(0.5, true)).toBe('50% of its limit · jets')
    expect(feedingText(0.001, false)).toBe('a trickle')
    expect(feedingText(1, false)).toBe('at its limit')
    expect(selfCardLine(Kind.BlackHole, { omega: 0, periodS: 0, pulsar: false }, 0.03, false)).toBe('Feeding 3% of its limit')
    expect(selfCardLine(Kind.BlackHole, { omega: 0, periodS: 0, pulsar: false }, 0, false)).toBe('Quiet · not feeding')
    expect(selfCardLine(Kind.Planet, { omega: 0, periodS: 1, pulsar: false }, 0, false)).toBeUndefined()
  })
})

describe('star look', () => {
  test('a day on screen is two seconds and never faster than two seconds a turn', () => {
    expect(displayPeriodS(86400)).toBe(2)
    expect(displayPeriodS(86400 * 25)).toBe(50)
    expect(displayPeriodS(100)).toBe(2)
  })

  test('spots grow with spin and vanish above the convection limit', () => {
    expect(spotCoverOf(5772, 25)).toBeCloseTo(0.003, 5)
    expect(spotCoverOf(5772, 25)).toBeLessThan(spotCoverOf(5772, 1))
    expect(spotCoverOf(3500, 1)).toBeLessThanOrEqual(0.2)
    expect(spotCoverOf(7000, 1)).toBe(0)
  })

  test('a giant has a cool, smooth look with large cells and no spots', () => {
    const omega = (2 * Math.PI) / (25 * 86400)
    const giant = starSurfaceLook({ id: 1, mass: 12, giant: true, omega })
    const dwarf = starSurfaceLook({ id: 1, mass: 12, giant: false, omega })
    expect(giant.tempK).toBeLessThan(dwarf.tempK)
    expect(giant.cellFrac).toBeGreaterThan(dwarf.cellFrac)
    expect(giant.spotCover).toBe(0)
  })
})

describe('sizes and beams', () => {
  test('a hole starts at its map size by its mass and ends at the shadow its close-up was tuned at', () => {
    const stellar = selfTarget({ kind: 'hole', giant: false, protostar: false, disc: null, mass: 21 })
    const central = selfTarget({ kind: 'hole', giant: false, protostar: false, disc: null, mass: 600 })
    expect(stellar.fixedPx).toBe(24)
    expect(central.fixedPx).toBe(24)
    expect(stellar.basePx).toBeCloseTo(holeShadowPx(radiusFor(Kind.BlackHole, 21), Z0), 9)
    expect(central.basePx).toBeGreaterThan(stellar.basePx)
    expect(closeMaxZoom(stellar, 427, 240)).toBeGreaterThan(closeMaxZoom(central, 427, 240))
  })

  test('a beam thins toward the death line', () => {
    expect(beamStrength(1.4, 0.1)).toBeGreaterThan(beamStrength(1.4, 5))
  })
})

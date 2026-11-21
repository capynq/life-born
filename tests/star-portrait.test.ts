import { describe, expect, test } from 'bun:test'
import { Flag, Kind } from '../src/sim/bodies'
import { GAME_MASS_PER_SUN } from '../src/systems/star'
import { STAR_PORTRAIT_ART, blackbody, renderStar, starLook } from '../src/ui/starPortrait'

function drawn(kind: number, flags: number, mass: number): { px: Uint8ClampedArray; count: number } {
  const px = new Uint8ClampedArray(STAR_PORTRAIT_ART * STAR_PORTRAIT_ART * 4)
  renderStar(starLook(kind, flags, mass), px)
  let count = 0
  for (let i = 3; i < px.length; i += 4) {
    if (px[i] > 200) {
      count++
    }
  }
  return { px, count }
}

describe('star portraits', () => {
  test('kinds map to their looks', () => {
    expect(starLook(Kind.WhiteDwarf, 0, 1).kind).toBe('white')
    expect(starLook(Kind.NeutronStar, 0, 1).kind).toBe('neutron')
    expect(starLook(Kind.BlackHole, 0, 1).kind).toBe('black')
    expect(starLook(Kind.Star, Flag.Giant, 1).kind).toBe('giant')
    expect(starLook(Kind.Star, 0, 1).kind).toBe('star')
  })

  test('giants are bigger and redder than main-sequence stars', () => {
    const sun = starLook(Kind.Star, 0, GAME_MASS_PER_SUN)
    const giant = starLook(Kind.Star, Flag.Giant, GAME_MASS_PER_SUN)
    expect(giant.radius).toBeGreaterThan(sun.radius)
    const [sr, , sb] = blackbody(sun.tempK)
    const [gr, , gb] = blackbody(giant.tempK)
    expect(gr - gb).toBeGreaterThan(sr - sb)
  })

  test('a white dwarf is a small disc, a giant fills more of the frame', () => {
    expect(drawn(Kind.WhiteDwarf, 0, 1).count).toBeLessThan(drawn(Kind.Star, 0, GAME_MASS_PER_SUN).count)
    expect(drawn(Kind.Star, Flag.Giant, GAME_MASS_PER_SUN).count).toBeGreaterThan(drawn(Kind.Star, 0, GAME_MASS_PER_SUN).count)
  })

  test('a black hole has a dark centre and a bright ring', () => {
    const { px } = drawn(Kind.BlackHole, 0, 1)
    const centre = (24 * STAR_PORTRAIT_ART + 24) * 4
    expect(px[centre + 3]).toBe(255)
    expect(px[centre]).toBeLessThan(20)
    const ring = (24 * STAR_PORTRAIT_ART + 24 + 7) * 4
    expect(px[ring + 3]).toBeGreaterThan(0)
  })

  test('a neutron star is a point with faint beams', () => {
    const { px, count } = drawn(Kind.NeutronStar, 0, 1)
    expect(count).toBeLessThan(20)
    const faint = px.filter((v, i) => i % 4 === 3 && v > 0 && v <= 200).length
    expect(faint).toBeGreaterThan(0)
  })
})

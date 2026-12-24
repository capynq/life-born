import { describe, expect, test } from 'bun:test'
import { drawBrownDwarf } from '../src/render/brownDwarf'
import { starSurfaceLook } from '../src/render/closeStarLook'
import { Framebuffer } from '../src/render/framebuffer'
import { BROWN_HALO, BROWN_PX } from '../src/render/star.constants'
import { onScreen, starSizeAt, starSizePx } from '../src/render/starSize'
import { drawStar } from '../src/render/stars'
import { Flag, Kind } from '../src/sim/bodies'
import { isBrownDwarf } from '../src/systems/rareStars'
import { GAME_MASS_PER_SUN } from '../src/systems/star'
import { kindName } from '../src/ui/describeKind'
import { binaryKind, cardLines } from '../src/ui/describeStar'
import { starPath } from '../src/ui/lifePath'
import { starClassOf } from '../src/ui/starClass'
import { hoverTextOf } from '../src/ui/tooltip'

const BROWN = 0.06 * GAME_MASS_PER_SUN
const RED = 0.08 * GAME_MASS_PER_SUN

const shown = (draw: (fb: Framebuffer) => void): { ink: number; light: number; pixels: Uint8Array } => {
  const fb = new Framebuffer(64, 64)
  const empty = fb.pixels.slice()
  draw(fb)
  return { ink: fb.pixels.reduce((n, p, i) => n + (p === empty[i] ? 0 : 1), 0), light: fb.emissive.reduce((n, v) => n + v, 0), pixels: fb.pixels.slice() }
}

describe('a brown dwarf is called what it is', () => {
  test('from the hydrogen limit alone', () => {
    expect(isBrownDwarf(BROWN)).toBe(true)
    expect(isBrownDwarf(RED)).toBe(false)
    expect(isBrownDwarf(0)).toBe(false)
    expect(starClassOf(BROWN)).toBe('Brown dwarf')
    expect(starClassOf(RED)).toBe('Red dwarf')
  })

  test('by the pointer, in the saved list and on the card', () => {
    expect(kindName(Kind.Star, 0, BROWN)).toBe('Brown dwarf')
    expect(hoverTextOf(Kind.Star, BROWN)).toContain('Brown dwarf')
    const lines = cardLines(Kind.Star, BROWN, 0, 900, 0.01)
    expect(lines.title).toBe('Brown dwarf')
    expect(cardLines(Kind.Star, BROWN, 0, 900, 0.01, { name: 'Bo', designation: 'LB-1' } as never).kind).toBe('Brown dwarf')
    expect(Object.values(lines).join(' ')).toContain('Too light to burn')
    expect(Object.values(lines).join(' ')).not.toContain('main sequence')
  })

  test('as the lesser of a pair', () => {
    const pair = { mA: 12, mB: BROWN } as Parameters<typeof binaryKind>[0]
    expect(binaryKind(pair)).toBe('Binary · star and brown dwarf')
    expect(binaryKind({ ...pair, mB: RED })).toBe('Binary · two stars')
  })

  test('and has no death ahead of it', () => {
    const path = starPath({ kind: Kind.Star, flags: 0, mass: BROWN, heart: false })
    expect(path.map((s) => s.state)).toEqual(['on', 'now'])
    expect(starPath({ kind: Kind.Star, flags: Flag.Giant, mass: 12, heart: false })).toHaveLength(4)
  })
})

describe('a brown dwarf has one size and one look', () => {
  test('smaller than any star, and never less while zooming in', () => {
    expect(starSizePx(BROWN)).toBe(BROWN_PX)
    expect(starSizePx(BROWN)).toBeLessThanOrEqual(starSizePx(RED))
    let was = 0
    for (let zoom = 0.2; zoom <= 400; zoom *= 1.02) {
      const now = onScreen(starSizeAt(BROWN, zoom), false)
      expect(now).toBeGreaterThanOrEqual(was)
      was = now
    }
  })

  test('its own surface, without spots', () => {
    expect(starSurfaceLook({ id: 7, mass: BROWN, giant: false, omega: 1, age: 900 })).toMatchObject({ kind: 'brown', spots: 0 })
    expect(starSurfaceLook({ id: 7, mass: RED, giant: false, omega: 1, age: 900 }).kind).not.toBe('brown')
  })

  test('dimmer than a red dwarf of its size, and the same at every moment', () => {
    const brown = shown((fb) => drawBrownDwarf(fb, 32, 32, 6, 7, 1, 1))
    const red = shown((fb) => drawStar(fb, 32, 32, 6, RED, 3, 7))
    expect(brown.ink).toBeGreaterThan(60)
    expect(brown.light).toBeLessThan(red.light)
    expect(shown((fb) => drawBrownDwarf(fb, 32, 32, 6, 7, 1, 1)).pixels).toEqual(brown.pixels)
    expect(shown((fb) => drawBrownDwarf(fb, 32, 32, 6, 8, 1, 1)).pixels).not.toEqual(brown.pixels)
    expect(BROWN_HALO.strength).toBeGreaterThan(0)
  })

  test('drawn as itself wherever a star is drawn', () => {
    const direct = shown((fb) => drawBrownDwarf(fb, 32, 32, 6, 7, 1, 1))
    expect(shown((fb) => drawStar(fb, 32, 32, 6, BROWN, 3, 7)).pixels).toEqual(direct.pixels)
  })
})

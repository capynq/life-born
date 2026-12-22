import { describe, expect, test } from 'bun:test'
import { Framebuffer } from '../src/render/framebuffer'
import { C, PALETTE_RGB } from '../src/render/palette'
import { drawSystem, planetRadiusPx } from '../src/render/planets'
import { bakeBelt, drawBelt } from '../src/render/systemBelts'
import { drawOrbit } from '../src/render/systemOrbits'
import { GROUND_INKS, ORBIT_INK, TRAIL_HOT_INK, TRAIL_INK } from '../src/render/systemSpace.constants'
import { generateSystem } from '../src/systems'
import type { BeltSpec } from '../src/systems/types'

const ROCKY: BeltSpec = { kind: 'asteroid', x0: 3, x1: 4.5, count: 60 }
const ICY: BeltSpec = { kind: 'kuiper', x0: 30, x1: 45, count: 60 }
const N = 400

function blank(): Framebuffer {
  const fb = new Framebuffer(N, N)
  fb.clear(C.void)
  return fb
}

describe('belts', () => {
  test('the same seed gives the same rocks, another seed other ones', () => {
    expect(bakeBelt(5, ROCKY)).toEqual(bakeBelt(5, { ...ROCKY }))
    expect(bakeBelt(6, ROCKY).bearing).not.toEqual(bakeBelt(5, ROCKY).bearing)
    const a = blank()
    const b = blank()
    drawBelt(a, 200, 200, 300, 5, ROCKY, 7, 1)
    drawBelt(b, 200, 200, 300, 5, { ...ROCKY }, 7, 1)
    expect(a.pixels).toEqual(b.pixels)
  })

  test('rocks stay inside their belt, a rocky belt warm and an icy one blue', () => {
    for (const belt of [ROCKY, ICY]) {
      const rocks = bakeBelt(9, belt)
      expect(rocks.r.length).toBeGreaterThan(belt.count * 5)
      const fb = blank()
      drawBelt(fb, 200, 200, 100, 9, belt, 0, 1)
      const inks = new Set(fb.pixels)
      expect(inks.has(C.darkRock)).toBe(belt.kind === 'asteroid')
      expect(inks.has(C.steel)).toBe(belt.kind === 'kuiper')
    }
  })
})

describe('orbits', () => {
  const planet = generateSystem(21).planets[4]

  test('an orbit is dim ground: it leaves every world, star and rock pixel alone', () => {
    const fb = blank()
    fb.pixels.fill(C.ochre, 0, (N * N) / 2)
    drawOrbit(fb, 200, 200, 120, planet, planetRadiusPx(planet.radiusEarth), 0, 1)
    expect(fb.pixels.subarray(0, (N * N) / 2).every((p) => p === C.ochre)).toBe(true)
    expect([...new Set(fb.pixels.subarray((N * N) / 2))].every((p) => GROUND_INKS.includes(p) || p === C.steel)).toBe(true)
  })

  test('an orbit is a dim, dotted line: far darker than any world, and brighter only right behind its planet', () => {
    const light = (ink: number): number => Math.max(...PALETTE_RGB.slice(ink * 3, ink * 3 + 3))
    expect(light(ORBIT_INK)).toBeLessThan(light(C.white) * 0.45)
    expect(light(ORBIT_INK)).toBeLessThan(light(TRAIL_HOT_INK))
    const planet = generateSystem(21).planets[2]
    const fb = blank()
    drawOrbit(fb, N / 2, N / 2, 60, planet, 3, 0, 1)
    const inks = Array.from(fb.pixels).filter((ink) => ink !== C.void)
    const quiet = inks.filter((ink) => ink === ORBIT_INK).length
    expect(quiet).toBeGreaterThan(20)
    expect(inks.filter((ink) => ink === TRAIL_HOT_INK).length).toBeLessThan(inks.length * 0.2)
    expect(inks.every((ink) => ink === ORBIT_INK || ink === TRAIL_INK || ink === TRAIL_HOT_INK)).toBe(true)
  })

  test('away from the trail the dots stand still while the planet moves', () => {
    const at = (t: number): Framebuffer => {
      const fb = blank()
      drawOrbit(fb, 200, 200, 120, planet, planetRadiusPx(planet.radiusEarth), t, 1)
      return fb
    }
    const a = at(0)
    const b = at(planet.period / 400)
    let moved = 0
    let drawn = 0
    for (let k = 0; k < a.pixels.length; k++) {
      moved += a.pixels[k] === b.pixels[k] ? 0 : 1
      drawn += a.pixels[k] === C.void ? 0 : 1
    }
    expect(drawn).toBeGreaterThan(150)
    expect(moved / drawn).toBeLessThan(0.12)
  })
})

describe('a whole system with no surfaces at hand', () => {
  test('draws the same picture twice, names every planet and gives every one a disc', () => {
    const spec = generateSystem(21)
    const shot = (): { fb: Framebuffer; names: number; discs: number } => {
      const fb = blank()
      const tags = { names: [], discs: [] }
      drawSystem(fb, 200, 200, 90, spec, 12, 3, tags)
      return { fb, names: tags.names.length, discs: tags.discs.length }
    }
    const a = shot()
    expect(a.fb.pixels).toEqual(shot().fb.pixels)
    expect([a.names, a.discs]).toEqual([spec.planets.length, spec.planets.length])
  })
})

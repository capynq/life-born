import { describe, expect, test } from 'bun:test'
import { drawGlobe } from '../src/render/globe'
import { Framebuffer } from '../src/render/framebuffer'
import { CloseGlobe } from '../src/render/closeGlobe'
import { MorphBook } from '../src/render/morphBook'
import { MorphSurface, worldLookOf } from '../src/render/morphSlot'
import { PortraitSurface } from '../src/render/surfaceSlot'
import { generateSurface, planetSeed, representativeTempK, samplePlanet } from '../src/surface'
import { MORPH_STEPS } from '../src/surface/morph'
import { mixAt } from '../src/surface/morphMix'
import { planMorph, type MorphSide } from '../src/surface/morphPlan'
import { TERRAIN } from '../src/surface/terrain'
import { BIOME, BIOME_SHADE_BASE } from '../src/surface/biomes'
import type { PlanetClass, PlanetSpec } from '../src/systems/types'

const STAR = 101
const INDEX = 1
const BASE = samplePlanet('temperate', 0)
const LOOK = { metals: 1, age: 1000, tone: 0.55, lum: 1 }

function side(planet: PlanetSpec, cls: PlanetClass, tempK: number): MorphSide {
  const slot = new PortraitSurface()
  const surface = slot.select(planet, cls, STAR, INDEX, tempK, 0.25, undefined, LOOK)
  return { surface, climate: slot.climateMap as NonNullable<typeof slot.climateMap> }
}

function pixels(s: MorphSide): Uint8Array {
  const fb = new Framebuffer(64, 64)
  drawGlobe(fb, fb.emissive, 32, 32, 28, s.surface, { rotation: 0.4, lightDir: { x: -1, y: -0.2 }, clouds: true, gameTime: 3, dayLength: 100, season: 0.25 }, s.climate)
  return Uint8Array.from(fb.pixels)
}

const T = representativeTempK('temperate')
const PAIRS: [string, MorphSide, MorphSide][] = [
  ['temperate to desert', side(BASE, 'temperate', T), side({ ...BASE, wet: false }, 'desert', T)],
  ['temperate to greenhouse', side(BASE, 'temperate', T), side(BASE, 'greenhouse', T)],
  ['temperate to barren', side(BASE, 'temperate', T), side({ ...BASE, bare: true }, 'barren', T)],
  ['desert to lava', side({ ...BASE, wet: false }, 'desert', 600), side({ ...BASE, wet: false }, 'lava', 1100)],
  ['frozen to icy ocean', side(BASE, 'frozen', 190), side(BASE, 'icy-ocean', 190)],
]

describe('a world changing in place', () => {
  test('temperate and desert worlds of one seed share the height field cell for cell', () => {
    const seed = planetSeed(STAR, INDEX)
    const wet = generateSurface(BASE, 'temperate', seed)
    const dry = generateSurface({ ...BASE, wet: false }, 'desert', seed)
    expect(Buffer.compare(Buffer.from(wet.height.buffer), Buffer.from(dry.height.buffer))).toBe(0)
  })

  for (const [name, a, b] of PAIRS) {
    test(`${name}: step 0 paints the old world and the last step the new one, pixel for pixel`, () => {
      const plan = planMorph(a, b)
      expect(plan.changed).toBeGreaterThan(0)
      expect(Buffer.compare(Buffer.from(pixels(mixAt(plan, a, b, 0))), Buffer.from(pixels(a)))).toBe(0)
      expect(Buffer.compare(Buffer.from(pixels(mixAt(plan, a, b, MORPH_STEPS))), Buffer.from(pixels(b)))).toBe(0)
    })

    test(`${name}: each step turns about a sixteenth of the changed cells`, () => {
      const plan = planMorph(a, b)
      let before = 0
      for (let step = 1; step <= MORPH_STEPS; step++) {
        let turned = 0
        for (let cell = 0; cell < plan.order.length; cell++) {
          turned += plan.order[cell] >= 0 && plan.order[cell] < step / MORPH_STEPS ? 1 : 0
        }
        expect(turned - before).toBeLessThanOrEqual(Math.ceil(plan.changed / MORPH_STEPS) + 8)
        before = turned
      }
      expect(before).toBe(plan.changed)
    })
  }

  test('drying seas recede from the shallows: every dried cell is shallower than every wet one', () => {
    const [, a, b] = PAIRS[0]
    const plan = planMorph(a, b)
    const mid = mixAt(plan, a, b, MORPH_STEPS / 2)
    let driedDeepest = -Infinity
    let wetShallowest = Infinity
    const water = new Set<number>([TERRAIN.deepWater, TERRAIN.shallowWater, BIOME_SHADE_BASE + BIOME.ocean, BIOME_SHADE_BASE + BIOME.lake])
    for (let cell = 0; cell < plan.order.length; cell++) {
      if (!water.has(a.climate.shade[cell]) || water.has(b.climate.shade[cell])) {
        continue
      }
      const depth = a.surface.seaLevel - a.surface.height[cell]
      if (mid.climate.shade[cell] === plan.codesB[cell]) {
        driedDeepest = Math.max(driedDeepest, depth)
      } else {
        wetShallowest = Math.min(wetShallowest, depth)
      }
    }
    expect(driedDeepest).toBeLessThanOrEqual(wetShallowest + 1e-3)
  })
})

describe('MorphSurface', () => {
  test('without a clock it is the plain slot, object for object', () => {
    const plain = new PortraitSurface()
    const morph = new MorphSurface(new MorphBook())
    for (const [planet, cls] of [[BASE, 'temperate'], [{ ...BASE, wet: false }, 'desert']] as const) {
      const a = plain.select(planet, cls, STAR, INDEX, T, 0.25, undefined, LOOK)
      const b = morph.select(planet, cls, STAR, INDEX, T, 0.25, undefined, LOOK)
      expect(b).toBe(a)
      expect(morph.climateMap).toBe(plain.climateMap)
      expect(morph.morph).toBeNull()
    }
  })

  test('a change that paints nothing ends at once: a barren world has no green for its life to lose', () => {
    const book = new MorphBook()
    const morph = new MorphSurface(book)
    const barren = samplePlanet('barren', 0)
    const t = representativeTempK('barren')
    const rocky = { ...LOOK, life: 6 }
    for (let f = 0; f < 90; f++) {
      const now = (f * 1000) / 60
      book.tick(now, false)
      morph.select(barren, 'barren', STAR, INDEX, t, 0.25, undefined, f < 75 ? rocky : { ...LOOK, life: 0 })
    }
    expect(morph.morph).toBeNull()
    expect(book.peek(`g:${planetSeed(STAR, INDEX)}`)?.to.life).toBe(0)
  })

  test('with a clock it changes in place, keeps the globe map baked and ends on the plain slot', () => {
    const book = new MorphBook()
    const morph = new MorphSurface(book)
    const plain = new PortraitSurface()
    const globe = new CloseGlobe()
    const fb = new Framebuffer(160, 160)
    const dry = { ...BASE, wet: false }
    const widths: number[] = []
    const steps = new Set<number>()
    for (let f = 0; f < 60 * 9; f++) {
      const now = (f * 1000) / 60
      book.tick(now, false)
      const changed = now >= 1500
      morph.select(changed ? dry : BASE, changed ? 'desert' : 'temperate', STAR, INDEX, T, 0.25, undefined, LOOK)
      globe.draw(fb, 80, 80, 60, morph, { x: -1, y: -0.2 }, now / 1000)
      if (changed) {
        widths.push((globe as unknown as { detail: { best: { width: number } } }).detail.best.width)
        steps.add(morph.morph?.step ?? -1)
      }
      if (f === 60 * 5) {
        expect(morph.morph).not.toBeNull()
        expect(morph.shownClass).toBe('desert')
        expect(morph.current).not.toBe(plain.select(dry, 'desert', STAR, INDEX, T, 0.25, undefined, LOOK))
      }
    }
    expect(Math.min(...widths)).toBe(512)
    expect(steps.size).toBeGreaterThan(MORPH_STEPS - 2)
    expect(morph.morph).toBeNull()
    expect(morph.current).toBe(plain.select(dry, 'desert', STAR, INDEX, T, 0.25, undefined, LOOK))
    expect(morph.climateMap).toBe(plain.climateMap)
  })
})

describe('the life key', () => {
  test('a world with ground keys its life rung; a giant has no ground for life to paint, so its rung starts no change', () => {
    expect(worldLookOf(BASE, 'temperate', { ...LOOK, life: 3 }).life).toBe(3)
    for (const cls of ['gas-giant', 'ice-giant', 'sub-neptune', 'hot-jupiter'] as const) {
      expect(worldLookOf(BASE, cls, { ...LOOK, life: 3 }).life).toBeUndefined()
    }
  })
})

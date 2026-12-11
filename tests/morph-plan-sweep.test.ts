import { describe, expect, test } from 'bun:test'
import { drawGlobe } from '../src/render/globe'
import { Framebuffer } from '../src/render/framebuffer'
import { MorphBook } from '../src/render/morphBook'
import { MorphSurface } from '../src/render/morphSlot'
import { PortraitSurface } from '../src/render/surfaceSlot'
import { samplePlanet } from '../src/surface'
import { MORPH_STEPS } from '../src/surface/morph'
import { mixAt } from '../src/surface/morphMix'
import { planMorph, type MorphSide } from '../src/surface/morphPlan'
import type { PlanetClass, PlanetSpec } from '../src/systems/types'

const STAR = 101
const INDEX = 1
const BASE = samplePlanet('temperate', 0)
const LOOK = { metals: 1, age: 1000, tone: 0.55, lum: 1 }

const CLASSES: PlanetClass[] = ['lava', 'desert', 'ocean', 'temperate', 'frozen', 'super-earth', 'gas-giant', 'ice-giant', 'barren', 'greenhouse', 'sub-neptune', 'hot-jupiter', 'icy-ocean']
const TEMP_PAIRS: [number, number][] = [[285, 895], [895, 285], [150, 1500], [600, 600]]
const RETARGET_TO: PlanetClass[] = ['temperate', 'desert', 'lava', 'gas-giant']

const cache = new Map<string, MorphSide>()

function planetOf(cls: PlanetClass): PlanetSpec {
  return cls === 'desert' || cls === 'lava' ? { ...BASE, wet: false } : cls === 'barren' ? { ...BASE, bare: true } : BASE
}

function side(cls: PlanetClass, tempK: number): MorphSide {
  const key = `${cls}:${tempK}`
  let hit = cache.get(key)
  if (hit === undefined) {
    const slot = new PortraitSurface()
    const surface = slot.select(planetOf(cls), cls, STAR, INDEX, tempK, 0.25, undefined, LOOK)
    hit = { surface, climate: slot.climateMap as NonNullable<typeof slot.climateMap> }
    cache.set(key, hit)
  }
  return hit
}

function pixels(s: MorphSide): Uint8Array {
  const fb = new Framebuffer(64, 64)
  drawGlobe(fb, fb.emissive, 32, 32, 28, s.surface, { rotation: 0.4, lightDir: { x: -1, y: -0.2 }, clouds: true, gameTime: 3, dayLength: 100, season: 0.25 }, s.climate)
  return Uint8Array.from(fb.pixels)
}

function same(x: Uint8Array, y: Uint8Array): boolean {
  return Buffer.compare(Buffer.from(x), Buffer.from(y)) === 0
}

describe('planMorph over every class pair and temperature', () => {
  test('plans every pair of classes at the sampled temperatures', () => {
    const failures: string[] = []
    for (const a of CLASSES) {
      for (const b of CLASSES) {
        for (const [ta, tb] of TEMP_PAIRS) {
          try {
            planMorph(side(a, ta), side(b, tb))
          } catch (e) {
            failures.push(`${a}@${ta} -> ${b}@${tb}: ${(e as Error).message}`)
          }
        }
      }
    }
    expect(failures).toEqual([])
  })

  test('temperate 285 K to desert 895 K paints both ends exactly', () => {
    const a = side('temperate', 285)
    const b = side('desert', 895)
    const plan = planMorph(a, b)
    expect(plan.changed).toBeGreaterThan(0)
    expect(same(pixels(mixAt(plan, a, b, 0)), pixels(a))).toBe(true)
    expect(same(pixels(mixAt(plan, a, b, MORPH_STEPS)), pixels(b))).toBe(true)
  })

  test('a change retargeted part way plans against the picture on screen, for every class pair', () => {
    const failures: string[] = []
    for (const a of CLASSES) {
      for (const b of CLASSES) {
        if (a === b) {
          continue
        }
        const sa = side(a, 285)
        const sb = side(b, 895)
        const first = planMorph(sa, sb)
        const mid = mixAt(first, sa, sb, MORPH_STEPS / 2)
        for (const c of RETARGET_TO) {
          try {
            const next = planMorph(mid, side(c, 600))
            mixAt(next, mid, side(c, 600), MORPH_STEPS / 2)
            if (next.ramp.length / 4 >= 256) {
              failures.push(`${a} -> ${b} -> ${c}: the joined ramp fills every code`)
            }
          } catch (e) {
            failures.push(`${a} -> ${b} -> ${c}: ${(e as Error).message}`)
          }
        }
      }
    }
    expect(failures).toEqual([])
  })

  test('a retargeted change starts on the picture on screen and ends on the new world, pixel for pixel', () => {
    const triples: [PlanetClass, PlanetClass, PlanetClass][] = [
      ['temperate', 'desert', 'lava'],
      ['desert', 'lava', 'temperate'],
      ['temperate', 'greenhouse', 'desert'],
      ['frozen', 'icy-ocean', 'temperate'],
      ['temperate', 'gas-giant', 'desert'],
    ]
    for (const [a, b, c] of triples) {
      const sa = side(a, 285)
      const sb = side(b, 895)
      const sc = side(c, 600)
      const mid = mixAt(planMorph(sa, sb), sa, sb, MORPH_STEPS / 2)
      const plan = planMorph(mid, sc)
      expect(same(pixels(mixAt(plan, mid, sc, 0)), pixels(mid))).toBe(true)
      expect(same(pixels(mixAt(plan, mid, sc, MORPH_STEPS)), pixels(sc))).toBe(true)
    }
  })

  test('a world whose class changes again mid-change (temperate, desert at 895 K, then lava) keeps painting, as the planet strip drives it', () => {
    const book = new MorphBook()
    const morph = new MorphSurface(book)
    const plain = new PortraitSurface()
    const dry = { ...BASE, wet: false }
    let retargeted = false
    for (let f = 0; f < 60 * 30; f++) {
      const now = (f * 1000) / 60
      book.tick(now, false)
      const planet = now >= 1500 ? dry : BASE
      const cls = now >= 5000 ? 'lava' : now >= 1500 ? 'desert' : 'temperate'
      const tempK = now >= 5000 ? 1100 : now >= 1500 ? 895 : 285
      morph.select(planet, cls, STAR, INDEX, tempK, 0.25, undefined, LOOK)
      retargeted = retargeted || (now >= 5000 && morph.morph !== null && morph.morph.latch.base !== null)
      const fb = new Framebuffer(32, 32)
      drawGlobe(fb, fb.emissive, 16, 16, 14, morph.current as NonNullable<typeof morph.current>, { rotation: 0.4, lightDir: { x: -1, y: -0.2 }, clouds: true, gameTime: 3, dayLength: 100, season: 0.25 }, morph.climateMap ?? undefined)
    }
    expect(retargeted).toBe(true)
    expect(morph.morph).toBeNull()
    expect(morph.current).toBe(plain.select(dry, 'lava', STAR, INDEX, 1100, 0.25, undefined, LOOK))
    expect(morph.climateMap).toBe(plain.climateMap)
  })
})

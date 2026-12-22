import { describe, expect, test } from 'bun:test'
import { CloseGlobe } from '../src/render/closeGlobe'
import { blankShading } from '../src/render/closeGlobeShade'
import { ringInto, ringPass } from '../src/render/closeGlobeRing'
import { ensureSprite, newSpriteBuffers } from '../src/render/closeGlobeSprite'
import { buildTable } from '../src/render/closeGlobeTable'
import { Framebuffer } from '../src/render/framebuffer'
import { DECK_TONES, DRIFT_REACH, DRIFT_ROWS, DRIFT_RUN_S } from '../src/render/relief/deck.constants'
import { driftAt, DriftClock, driftOf } from '../src/render/relief/deckDrift'
import { deckPlanOf } from '../src/render/relief/deckPlan'
import { plainDeck, shadeDeck } from '../src/render/relief/deckShade'
import { bakeSlice, clearGrounds, wholeGround } from '../src/render/relief/groundBake'
import { GroundView } from '../src/render/relief/groundView'
import { reliefLookOf } from '../src/render/relief/reliefLook'
import { shadeAny } from '../src/render/relief/reliefShade'
import { PALETTE_RGB } from '../src/render/palette'
import { DECK_ROW, FAINT_AT, NIGHT_AT, RAMP_ROW, RAMP_STEPS } from '../src/render/relief/materials.constants'
import { MORPH_STEPS } from '../src/surface/morph'
import { mixAt } from '../src/surface/morphMix'
import { planMorph, type MorphSide } from '../src/surface/morphPlan'
import { ringLookOf } from '../src/render/ringLook'
import { RING_STEPS } from '../src/render/ring.constants'
import { PortraitSurface } from '../src/render/surfaceSlot'
import { generateSurface, planetSeed, representativeTempK, samplePlanet, type Climate, type Surface } from '../src/surface'
import { ringOpacity, ringSpecFor, type RingSpec } from '../src/surface/rings'
import { TERRAIN } from '../src/surface/terrain'
import type { PlanetClass } from '../src/systems/types'

const DECKS: readonly PlanetClass[] = ['gas-giant', 'ice-giant', 'hot-jupiter', 'sub-neptune', 'greenhouse']

function deckOf(cls: PlanetClass, index: number): Surface {
  const seed = planetSeed(101, index)
  return generateSurface(samplePlanet(cls, seed), cls, seed)
}

function stormyOf(cls: 'gas-giant' | 'ice-giant'): Surface {
  const code = cls === 'gas-giant' ? TERRAIN.gasStorm : TERRAIN.iceStorm
  for (let index = 0; index < 40; index++) {
    const surface = deckOf(cls, index)
    if (surface.terrain.includes(code)) {
      return surface
    }
  }
  throw new Error('no storm')
}

function ringOf(cls: PlanetClass): RingSpec {
  for (let index = 0; index < 400; index++) {
    const ring = ringSpecFor(samplePlanet(cls, planetSeed(101, index)), cls)
    if (ring !== null) {
      return ring
    }
  }
  throw new Error('no ring')
}

describe('a deck of cloud', () => {
  test('is the same deck for a seed, however many slices it is made in, and another for another seed', () => {
    for (const cls of DECKS) {
      clearGrounds()
      const whole = wholeGround(deckOf(cls, 3), 128).texels
      clearGrounds()
      const surface = deckOf(cls, 3)
      let slices = 0
      while (bakeSlice(surface, 128)) {
        slices++
      }
      expect(slices).toBeGreaterThan(50)
      expect(wholeGround(surface, 128).texels).toEqual(whole)
      expect(wholeGround(deckOf(cls, 4), 128).texels).not.toEqual(whole)
      expect(whole.every((g) => (g & 255) < DECK_TONES)).toBe(true)
    }
  })

  test('has its great storm where the map of the surface has it', () => {
    for (const cls of ['gas-giant', 'ice-giant'] as const) {
      const surface = stormyOf(cls)
      const [storm] = deckPlanOf(surface).ovals
      const col = Math.floor(((storm.lon + Math.PI) / (2 * Math.PI)) * surface.cols)
      const row = Math.floor(((Math.PI / 2 - storm.lat) / Math.PI) * surface.rows)
      expect(surface.terrain[row * surface.cols + col]).toBe(cls === 'gas-giant' ? TERRAIN.gasStorm : TERRAIN.iceStorm)
    }
  })

  test('the lean shader draws what the full one draws', () => {
    for (const cls of DECKS) {
      for (const [R, fading] of [[12, false], [40, false], [40, true]] as const) {
        const surface = deckOf(cls, 3)
        const look = reliefLookOf(surface, undefined)
        const ground = new GroundView()
        ground.settle(look, R)
        if (fading) {
          ground.before = [wholeGround(surface, 64)]
          ground.share = 0.4
        }
        const half = R + 4
        const table = buildTable(R, half)
        const ring = cls === 'gas-giant' ? ringOf(cls) : null
        const s = { ...blankShading(), R, W: 128, H: 64, cols: 128, rows: 64, code: surface.terrain, lx: -0.6, ly: 0.5, lz: 0.62, drift: driftAt({ step: 0, a: 0, b: 0, shareA: 1 }, 0.27, R) }
        ringInto(s, ring)
        const a = newSpriteBuffers()
        const b = newSpriteBuffers()
        ensureSprite(a, 2 * half)
        ensureSprite(b, 2 * half)
        const plain = { ...s, code: new Uint8Array(128 * 64) }
        expect(plainDeck(plain, look)).toBe(true)
        shadeAny(table, plain, look, ground, a)
        shadeDeck(table, plain, look, ground, b)
        expect(b.index).toEqual(a.index)
        if (R === 40 && !fading) {
          const [{ width, texels }] = ground.shown
          ground.shown = [{ width, texels: texels.map((g) => g & ~0xffff00) }]
          const flat = newSpriteBuffers()
          ensureSprite(flat, 2 * half)
          shadeDeck(table, plain, look, ground, flat)
          const leaned = b.index.reduce((sum, ink, k) => sum + (ink === flat.index[k] ? 0 : 1), 0)
          expect(leaned / table.count).toBeGreaterThan(0.005)
        }
        expect(b.cover).toEqual(a.cover)
        expect(b.live).toBe(a.live)
        expect(Math.max(...a.emissive.map((v, k) => Math.abs(v - b.emissive[k])))).toBeLessThan(1e-6)
      }
    }
  })
})

const luma = (ink: number): number => 0.2126 * PALETTE_RGB[ink * 3] + 0.7152 * PALETTE_RGB[ink * 3 + 1] + 0.0722 * PALETTE_RGB[ink * 3 + 2]

describe('a deck between day and night', () => {
  test('no last light of any tone is darker than its night, and a second star only ever brightens it', () => {
    for (const cls of DECKS) {
      for (let index = 0; index < 12; index++) {
        const slot = new PortraitSurface()
        slot.select(samplePlanet(cls, planetSeed(101, index)), cls, 101, index, representativeTempK(cls), 0.25)
        const { ramps } = reliefLookOf(slot.current as Surface, slot.climateMap ?? undefined).sides[0]
        for (let tone = 0; tone < DECK_TONES; tone++) {
          const row = (DECK_ROW + tone) * RAMP_ROW
          const night = luma(ramps[row + NIGHT_AT])
          for (let k = 0; k < RAMP_STEPS; k++) {
            expect(luma(ramps[row + k])).toBeGreaterThan(night - 1)
          }
          expect(luma(ramps[row + FAINT_AT])).toBeGreaterThan(night)
        }
      }
    }
  })

  test('its light falls evenly into the night with no dark ring, its glow counted, and a companion darkens no pixel', () => {
    const R = 80
    for (const cls of ['hot-jupiter', 'greenhouse', 'gas-giant'] as const) {
      const slot = new PortraitSurface()
      slot.select(samplePlanet(cls, planetSeed(101, 3)), cls, 101, 3, representativeTempK(cls), 0.25)
      const shot = (companion: { x: number; y: number; strength: number } | null): Framebuffer => {
        const globe = new CloseGlobe()
        globe.settle(slot, R)
        const fb = new Framebuffer(200, 200)
        fb.emissive.fill(0)
        globe.draw(fb, 100, 100, R, slot, { x: -1, y: 0 }, 0, { drift: 0.2, companion })
        return fb
      }
      const alone = shot(null)
      const bands = Array.from({ length: 18 }, (_, b) => {
        let sum = 0
        let n = 0
        for (let y = 60; y < 140; y++) {
          for (let x = 28 + b * 8; x < 36 + b * 8; x++) {
            const k = y * 200 + x
            if ((x - 100) ** 2 + (y - 100) ** 2 < (R - 4) ** 2) {
              sum += luma(alone.pixels[k]) + 90 * (0.2126 * alone.emissive[k * 3] + 0.7152 * alone.emissive[k * 3 + 1])
              n++
            }
          }
        }
        return sum / n
      })
      for (let b = 8; b < bands.length; b++) {
        expect(Math.max(...bands.slice(b)) - bands[b]).toBeLessThan(cls === 'hot-jupiter' ? 5 : 3)
      }
      const lit = shot({ x: 1, y: 0, strength: 1 })
      let brighter = 0
      lit.pixels.forEach((ink, k) => {
        expect(luma(ink)).toBeGreaterThanOrEqual(luma(alone.pixels[k]))
        brighter += luma(ink) > luma(alone.pixels[k]) ? 1 : 0
      })
      expect(brighter).toBeGreaterThan(100)
    }
  })
})

describe('the winds of a deck', () => {
  test('blow on through a change to or from solid ground, at its first step and its last', () => {
    const side = (cls: PlanetClass): MorphSide => {
      const slot = new PortraitSurface()
      slot.select(samplePlanet(cls, planetSeed(101, 3)), cls, 101, 3, representativeTempK(cls), 0.25)
      return { surface: slot.current as Surface, climate: slot.climateMap as Climate }
    }
    const a = side('greenhouse')
    const b = side('desert')
    for (const [from, to] of [[a, b], [b, a]] as const) {
      const plan = planMorph(from, to)
      for (const step of [1, MORPH_STEPS / 2, MORPH_STEPS - 1]) {
        const mid = mixAt(plan, from, to, step)
        expect(reliefLookOf(mid.surface, mid.climate).windy).toBe(true)
        const slot = { current: mid.surface, climateMap: mid.climate, day: 60, tilt: 0, locked: false, orbitSeasonAt: () => 0.25 } as unknown as PortraitSurface
        const globe = new CloseGlobe()
        globe.settle(slot, 60)
        const at = (drift: number): Uint8Array => {
          const fb = new Framebuffer(180, 180)
          globe.draw(fb, 90, 90, 60, slot, { x: -1, y: 0 }, 0, { drift, clouds: false })
          return Uint8Array.from(fb.pixels)
        }
        expect(at(0.3)).not.toEqual(at(0))
      }
    }
    expect(reliefLookOf(b.surface, b.climate).windy).toBe(false)
  })

  test('stand still at the latitudes of its storms, and nowhere outrun the fastest lane', () => {
    for (const cls of ['gas-giant', 'ice-giant'] as const) {
      const surface = stormyOf(cls)
      const winds = driftOf(surface)
      expect(winds.length).toBe(DRIFT_ROWS)
      expect(winds.some((v) => Math.abs(v) > 0.1)).toBe(true)
      expect(winds.every((v) => Math.abs(v) <= 1)).toBe(true)
      for (const oval of deckPlanOf(surface).ovals) {
        expect(Math.abs(winds[Math.floor((0.5 - oval.lat / Math.PI) * DRIFT_ROWS)])).toBe(0)
      }
    }
  })

  test('carry a picture only so far, and hand over while the one that starts again is unseen', () => {
    const now = { step: 0, a: 0, b: 0, shareA: 1 }
    let last = { ...driftAt(now, 0, 100) }
    for (let k = 1; k <= 4000; k++) {
      const at = { ...driftAt(now, k / 4000, 100) }
      expect(Math.abs(at.a)).toBeLessThanOrEqual(DRIFT_REACH / 2)
      expect(Math.abs(at.b)).toBeLessThanOrEqual(DRIFT_REACH / 2)
      if (Math.abs(at.a - last.a) > DRIFT_REACH / 4) {
        expect(at.shareA).toBe(0)
      }
      if (Math.abs(at.b - last.b) > DRIFT_REACH / 4) {
        expect(at.shareA).toBe(1)
      }
      last = at
    }
  })

  test('blow by the wall, hold on a pause and under reduced motion, and never jump', () => {
    const clock = new DriftClock()
    clock.step(0, 0, false)
    clock.step(1, 0.05, false)
    const slow = clock.phase
    expect(slow).toBeCloseTo(0.05 / DRIFT_RUN_S, 9)
    clock.step(1e9, 0.1, false)
    expect(clock.phase - slow).toBeCloseTo(slow, 9)
    const held = clock.phase
    clock.step(1e9, 0.15, false)
    clock.step(2e9, 0.2, true)
    expect(clock.phase).toBe(held)
    clock.step(3e9, 500, false)
    expect(clock.phase - held).toBeLessThan(0.11 / DRIFT_RUN_S)
  })

  test('a globe is drawn again when they have moved it, and not between', () => {
    const slot = new PortraitSurface()
    slot.select(samplePlanet('gas-giant', planetSeed(101, 3)), 'gas-giant', 101, 3, representativeTempK('gas-giant'), 0.25)
    const globe = new CloseGlobe()
    globe.settle(slot, 40)
    const fb = new Framebuffer(120, 120)
    const at = (drift: number): boolean => globe.draw(fb, 60, 60, 40, slot, { x: -1, y: 0 }, 0, { drift })
    at(0.2)
    expect(at(0.2)).toBe(false)
    expect(at(0.2001)).toBe(false)
    expect(at(0.23)).toBe(true)
  })
})

describe('the look of a ring', () => {
  test('is made once, however often the facts of the ring are', () => {
    const ring = ringOf('gas-giant')
    expect(ringLookOf({ ...ring })).toBe(ringLookOf(ring))
    expect(ringLookOf({ ...ring, stuff: 'ice' })).not.toBe(ringLookOf(ring))
    expect(ringLookOf({ ...ring, seed: ring.seed + 1 })).not.toBe(ringLookOf(ring))
  })

  test('is empty where the ring is and dense enough to see elsewhere', () => {
    for (const cls of ['gas-giant', 'ice-giant'] as const) {
      const ring = ringOf(cls)
      const { density } = ringLookOf(ring)
      let filled = 0
      density.forEach((d, q) => {
        const rho = ring.inner + ((ring.outer - ring.inner) * q) / (RING_STEPS - 1)
        expect(d).toBeLessThanOrEqual(1)
        if (ringOpacity(ring, rho) === 0) {
          expect(d).toBe(0)
        }
        filled += d > 0.2 ? 1 : 0
      })
      expect(filled / RING_STEPS).toBeGreaterThan(0.6)
    }
  })

  test('does not depend on the frame it is drawn in', () => {
    const ring = ringOf('gas-giant')
    const R = 21
    const s = { ...blankShading(), R, lx: -0.8, ly: 0.3, lz: 0.52 }
    const draw = (half: number, halfY: number): string[] => {
      const buf = newSpriteBuffers()
      ensureSprite(buf, 2 * half)
      ringPass(ring, R, half, s, buf, halfY)
      const out: string[] = []
      for (let y = -20; y < 20; y++) {
        for (let x = -30; x < 30; x++) {
          const k = (y + halfY) * buf.stride + x + half
          out.push(buf.cover[k] === 1 ? String(buf.index[k]) : '.')
        }
      }
      return out
    }
    expect(draw(48, 40)).toEqual(draw(64, 60))
  })
})

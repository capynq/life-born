import { describe, expect, test } from 'bun:test'
import { ART_SCALE } from '../src/config'
import { Flag, Kind, radiusFor } from '../src/sim/bodies'
import { Camera, systemViewAlpha } from '../src/render/camera'
import { selfTarget } from '../src/render/closeSelfSize'
import { Z0 } from '../src/render/closeup'
import { Framebuffer } from '../src/render/framebuffer'
import { drawMapStar, type MapStar } from '../src/render/mapStar'
import { C } from '../src/render/palette'
import { PLANET_MIN_PX } from '../src/render/planetGeometry'
import { SceneRenderer } from '../src/render/scene'
import { starReachPx } from '../src/render/starDisc'
import { rogueBasePx, rogueKindOf } from '../src/render/smallBodies'
import { isBlue } from '../src/render/starBall'
import { gatheredOf, drawnGiantRadius, drawnRadius, giantSizeAt, starBasePx, starSizeAt, starSizePx } from '../src/render/starSize'
import { drawWhiteDwarf } from '../src/render/stars'
import { starClassOf } from '../src/ui/starClass'
import type { PairDisplay } from '../src/systems/pairDisplay'

const W = 240
const H = 160
const MASSES = [1, 2.5, 6, 10.5, 16.5, 25, 60]

const pair = (regime: PairDisplay['regime'], a0: number): PairDisplay => ({ regime, stage: 'pair', mA: 14, mB: 7, sep: 0.05, lum: 1, lightMass: 14, a0, e: 0, omega: 0, m0: 1 })

function one(mass: number, zoom: number, over: Partial<MapStar> = {}, columns: object = {}): Framebuffer {
  const fb = new Framebuffer(W, H)
  const view = { count: 1, kind: [Kind.Star], x: [0], y: [0], radius: [radiusFor(Kind.Star, mass)], mass: [mass], flags: [0], life: [0.5], age: [500], ...columns }
  drawMapStar(fb, view, 0, { seed: 1, id: 7, sx: W / 2, sy: H / 2, zoom, pair: null, dim: 1, haloDim: 1, lift: 0, realTime: 0, systemTime: 0, systemAlpha: systemViewAlpha(zoom * ART_SCALE), ...over })
  return fb
}

const inks = (fb: Framebuffer): Set<number> => new Set(fb.pixels)
const lit = (fb: Framebuffer): number => fb.pixels.reduce((n, p) => n + (p === 0 ? 0 : 1), 0)

describe('a star\'s size', () => {
  test('follows its mass, on the map and among its worlds', () => {
    for (const size of [starSizePx, (m: number) => starBasePx(m)]) {
      const sizes = MASSES.map((m) => size(m))
      expect(sizes).toEqual([...sizes].sort((a, b) => a - b))
    }
    expect(MASSES.map((m) => starSizePx(m))).toEqual(MASSES.map((m) => Math.min(5.5, Math.max(2.5, starSizePx(m)))))
    expect([1, 12, 60].map((m) => drawnRadius(starSizePx(m)))).toEqual([2.5, 4.5, 5.5])
    expect(starBasePx(1)).toBeGreaterThan(4 * PLANET_MIN_PX)
  })

  test('grows into the system view without a step past a pixel, and never shrinks on the way in', () => {
    for (const mass of MASSES) {
      let before = starSizeAt(mass, 1)
      for (let zoom = 1; zoom < Z0; zoom *= 1.02) {
        const now = starSizeAt(mass, zoom)
        expect(now - before).toBeGreaterThanOrEqual(0)
        expect(now - before).toBeLessThanOrEqual(1)
        before = now
      }
    }
  })

  test('is one size at Z0 for the map, the pointer and the close-up', () => {
    const focus = { kind: 'star' as const, protostar: false, disc: null, age: 500 }
    for (const mass of MASSES) {
      const view = (flags: number) => ({ radius: [radiusFor(Kind.Star, mass)], mass: [mass], flags: [flags], life: [0.95], age: [500], id: [7], sysId: [7] })
      expect(starReachPx(view(0), 0, Z0, 1)).toBe(drawnRadius(starSizeAt(mass, Z0)))
      expect(selfTarget({ ...focus, giant: false, mass }).basePx).toBe(starSizeAt(mass, Z0))
      expect(starReachPx(view(Flag.Giant), 0, Z0, 1)).toBe(drawnGiantRadius(giantSizeAt(0.95, mass, Z0)))
      expect(selfTarget({ ...focus, giant: true, mass, life: 0.95 }).basePx).toBe(giantSizeAt(0.95, mass, Z0))
    }
  })
})

describe('a star\'s look', () => {
  test('blue spikes and the blue class of the card are one line', () => {
    for (let mass = 1; mass < 150; mass += 0.5) {
      expect(isBlue(mass)).toBe(/^Blue/.test(starClassOf(mass)))
    }
  })

  test('a young star is a small red ball in a dust ring, and grows into itself', () => {
    const at = (age: number): Framebuffer => one(12, 20, {}, { age: [age] })
    expect(inks(at(2)).has(C.rust)).toBe(true)
    expect(inks(at(2)).has(C.cyan)).toBe(true)
    expect(inks(at(12)).has(C.cyan)).toBe(false)
    expect(lit(at(12))).toBe(lit(at(500)))
    let before = starSizePx(12, 0)
    for (let age = 0; age < 12; age += 0.1) {
      expect(starSizePx(12, age) - before).toBeLessThanOrEqual(1)
      expect(starSizePx(12, age)).toBeGreaterThanOrEqual(before)
      before = starSizePx(12, age)
    }
    expect([gatheredOf(5), gatheredOf(10)]).toEqual([0, 1])
  })

  test('a dead star cools from white to orange', () => {
    const at = (age: number): Set<number> => {
      const fb = new Framebuffer(W, H)
      drawWhiteDwarf(fb, W / 2, H / 2, age)
      return inks(fb)
    }
    expect(at(1).has(C.starBlue)).toBe(true)
    expect(at(300).has(C.starWhiteBlue)).toBe(true)
    expect(at(5000).has(C.starOrange)).toBe(true)
    expect(at(5000).has(C.white)).toBe(false)
  })

  test('a lost world is told apart by what it is made of, and has one size on the map and at the start of its close-up', () => {
    expect(rogueKindOf({ composition: 'iceGiant' })).toBe('gas')
    expect([rogueKindOf({ composition: 'icy' }), rogueKindOf({ composition: 'rocky' })]).toEqual(['ice', 'rock'])
    expect(selfTarget({ kind: 'rogue', giant: false, protostar: false, disc: null, mass: 0 }, rogueBasePx({ composition: 'iceGiant', radiusEarth: 4 })).basePx).toBe(3.5)
  })
})

describe('a pair', () => {
  test('is two suns that part from the map into the system view with no jump, on any clock', () => {
    const zoomOf = (alpha: number): number => {
      let zoom = 10
      while (systemViewAlpha(zoom * ART_SCALE) < alpha) {
        zoom *= 1.001
      }
      return zoom
    }
    for (const p of [pair('close', 0.05), pair('mid', 4)]) {
      const zoom = zoomOf(0.5)
      const at = (systemAlpha: number): Framebuffer => one(21, zoom, { pair: p, systemTime: 1234, systemAlpha })
      const [map, system] = [at(0.49999), at(0.5)]
      const moved = map.pixels.reduce((n, ink, i) => n + (ink === system.pixels[i] ? 0 : 1), 0)
      expect(moved / lit(system)).toBeLessThan(0.1)
    }
  })

  test('stands still on the map however fast the clock runs', () => {
    const at = (systemTime: number): Uint8Array => one(21, 4, { pair: pair('close', 0.05), systemTime }).pixels
    expect(at(9999)).toEqual(at(0))
  })
})

describe('a star past the edge', () => {
  test('is left out only once none of its light would fall on the screen', () => {
    const cases: [number, Partial<MapStar>, object][] = [
      [60, {}, {}],
      [60, {}, { flags: [Flag.Giant], life: [1] }],
      [21, { pair: pair('mid', 4) }, {}],
      [21, { pair: pair('close', 0.05) }, {}],
    ]
    for (const zoom of [3, 60, Z0, 2 * Z0]) {
      for (const [mass, over, columns] of cases) {
        const span = over.pair === undefined || over.pair === null ? 0 : 4 * zoom
        for (let past = 0; past < 48 * Math.max(1, zoom / Z0) + span + 8; past += 4) {
          const wide = new Framebuffer(W + 2 * 1200, H)
          const view = { count: 1, kind: [Kind.Star], x: [0], y: [0], radius: [radiusFor(Kind.Star, mass)], mass: [mass], flags: [0], life: [0.5], age: [500], ...columns }
          const star = { seed: 1, id: 7, sy: H / 2, zoom, pair: null, dim: 1, haloDim: 1, lift: 0, realTime: 0, systemTime: 0, systemAlpha: systemViewAlpha(zoom * ART_SCALE), ...over }
          drawMapStar(wide, view, 0, { ...star, sx: 1200 + W + past })
          const narrow = one(mass, zoom, { ...over, sx: W + past }, columns)
          for (let y = 0; y < H; y += 4) {
            const [a, b] = [y * narrow.width + W - 1, y * wide.width + 1200 + W - 1]
            expect(narrow.pixels[a]).toBe(wide.pixels[b])
            expect(narrow.emissive[a * 3]).toBeCloseTo(wide.emissive[b * 3], 6)
          }
        }
      }
    }
  })
})

describe('a pause', () => {
  const view = {
    count: 4,
    kind: new Uint8Array([Kind.Star, Kind.Star, Kind.Star, Kind.WhiteDwarf]),
    x: new Float64Array([0, 12, -12, 0]),
    y: new Float64Array([0, 3, -4, 9]),
    radius: new Float64Array([4, 6, 8, 0.8]),
    mass: new Float64Array([6, 14, 60, 3]),
    id: new Float64Array([101, 202, 303, 404]),
    flags: new Uint8Array([0, Flag.Giant, 0, 0]),
    life: new Float64Array([0.4, 0.95, 0.2, 0]),
    age: new Float64Array([900, 900, 20, 40]),
  }

  test('holds every star, and it goes on from there', () => {
    const scene = new SceneRenderer(W, H, 5)
    scene.cloudLevel = 'off'
    const camera = new Camera()
    camera.setView(W, H)
    camera.zoom = 6
    const at = (realTime: number, systemTime: number): number[] => {
      scene.draw(view, camera, { epoch: 'cosmos', time: 100, realTime, systemTime, showDarkMatter: false })
      return [...scene.fb.pixels, ...scene.fb.emissive]
    }
    at(1, 1)
    const held = at(2, 2)
    expect(at(4, 2)).toEqual(held)
    expect(at(40, 2)).toEqual(held)
    let changed = false
    for (let k = 1; k < 12; k++) {
      changed ||= at(40 + k, 2 + k).some((v, i) => v !== held[i])
    }
    expect(changed).toBe(true)
  })
})

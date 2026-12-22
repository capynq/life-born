import { describe, expect, test } from 'bun:test'
import { drawGlobe } from '../src/render/globe'
import { Framebuffer } from '../src/render/framebuffer'
import { buildSurface, clearSurfaceCache, generateSurface, planetSeed, samplePlanet, TERRAIN, ValueNoise3 } from '../src/surface'
import type { PlanetClass } from '../src/systems/types'
import { unitDirection } from '../src/surface/generate'
import { warmDraw } from './helpers/warmDraw'

const WATER_RANGE: Partial<Record<PlanetClass, [number, number]>> = {
  temperate: [0.55, 0.7],
  ocean: [0.88, 0.97],
  desert: [0, 0.08],
}
const SEEDS = [11, 2024, 77777, 4242, 9001]
const TOLERANCE = 0.05

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]
}

describe('surface noise', () => {
  test('noise is deterministic for a seed and differs across seeds', () => {
    const a = new ValueNoise3(31)
    const b = new ValueNoise3(31)
    const c = new ValueNoise3(32)
    expect(a.sample(0.37, 1.21, -2.5)).toBe(b.sample(0.37, 1.21, -2.5))
    expect(a.sample(0.37, 1.21, -2.5)).not.toBe(c.sample(0.37, 1.21, -2.5))
  })

  test('noise is continuous across the date line', () => {
    const n = new ValueNoise3(99)
    const eps = 1e-3
    for (const lat of [-1.2, -0.3, 0, 0.4, 1.1]) {
      const cl = Math.cos(lat)
      const sample = (lon: number): number =>
        n.fbm(cl * Math.cos(lon) * 1.6, Math.sin(lat) * 1.6, cl * Math.sin(lon) * 1.6, 5)
      expect(Math.abs(sample(-Math.PI + eps) - sample(Math.PI - eps))).toBeLessThan(0.01)
    }
  })

  test('planet seed is deterministic and index-sensitive', () => {
    expect(planetSeed(5, 2)).toBe(planetSeed(5, 2))
    expect(planetSeed(5, 2)).not.toBe(planetSeed(5, 3))
  })
})

describe('surface generation', () => {
  test('generateSurface is deterministic', () => {
    for (const cls of ['temperate', 'lava', 'gas-giant'] as const) {
      const planet = samplePlanet(cls, 17)
      clearSurfaceCache()
      const first = generateSurface(planet, cls, 17)
      clearSurfaceCache()
      const second = generateSurface(planet, cls, 17)
      expect(second).not.toBe(first)
      expect(Array.from(second.terrain)).toEqual(Array.from(first.terrain))
      expect(Array.from(second.height)).toEqual(Array.from(first.height))
      expect(second.seaLevel).toBe(first.seaLevel)
    }
  })

  test('generateSurface memoises by key', () => {
    const planet = samplePlanet('temperate', 3)
    expect(generateSurface(planet, 'temperate', 3)).toBe(generateSurface(planet, 'temperate', 3))
  })

  test('water fraction lands within tolerance of the class target', () => {
    for (const [cls, [lo, hi]] of Object.entries(WATER_RANGE) as [PlanetClass, [number, number]][]) {
      for (const seed of SEEDS) {
        const s = buildSurface(samplePlanet(cls, seed), cls, seed)
        expect(s.waterFraction).toBeGreaterThanOrEqual(lo - TOLERANCE)
        expect(s.waterFraction).toBeLessThanOrEqual(hi + TOLERANCE)
      }
    }
  })

  test('super-earth follows temperate when wet and desert when dry', () => {
    for (const seed of SEEDS) {
      const wet = { ...samplePlanet('super-earth', seed), wet: true }
      const dry = { ...samplePlanet('super-earth', seed), wet: false }
      const sw = buildSurface(wet, 'super-earth', seed)
      const sd = buildSurface(dry, 'super-earth', seed)
      expect(sw.waterFraction).toBeGreaterThanOrEqual(0.55 - TOLERANCE)
      expect(sw.waterFraction).toBeLessThanOrEqual(0.7 + TOLERANCE)
      expect(sd.waterFraction).toBeLessThanOrEqual(0.08 + TOLERANCE)
    }
  })

  test('frozen class is ice-covered', () => {
    for (const seed of SEEDS) {
      const s = buildSurface(samplePlanet('frozen', seed), 'frozen', seed)
      expect(s.iceFraction).toBeGreaterThan(0.6)
      expect(s.waterFraction).toBe(0)
    }
  })

  test('lava class has lava cells', () => {
    for (const seed of SEEDS) {
      expect(buildSurface(samplePlanet('lava', seed), 'lava', seed).lavaCells).toBeGreaterThan(0)
    }
  })

  test('giants have no water cells', () => {
    for (const cls of ['gas-giant', 'ice-giant'] as const) {
      for (const seed of SEEDS) {
        const s = buildSurface(samplePlanet(cls, seed), cls, seed)
        let water = 0
        for (const t of s.terrain) {
          if (t === TERRAIN.deepWater || t === TERRAIN.shallowWater) {
            water++
          }
        }
        expect(water).toBe(0)
      }
    }
  })

  test('equirectangular sampling has no pole pinching', () => {
    const dir = new Float64Array(3)
    unitDirection(0, 0, 128, 64, dir)
    const northCap = dir[1]
    unitDirection(127, 0, 128, 64, dir)
    expect(dir[1]).toBeCloseTo(northCap, 12)
    expect(Math.hypot(dir[0], dir[1], dir[2])).toBeCloseTo(1, 12)
  })

  test('generation time per surface is printed and stays under the target', () => {
    const times: number[] = []
    for (let i = 0; i < 9; i++) {
      const seed = 500000 + i * 7919
      const cls: PlanetClass = i % 2 === 0 ? 'temperate' : 'lava'
      clearSurfaceCache()
      const t0 = performance.now()
      generateSurface(samplePlanet(cls, seed), cls, seed)
      times.push(performance.now() - t0)
    }
    const med = median(times)
    console.log(`generateSurface median ${med.toFixed(2)} ms (target < 15 ms)`)
    expect(med).toBeLessThan(15)
  })
})

describe('globe renderer', () => {
  const SENTINEL = 200
  const SIZE = 256
  const CX = 128.5
  const CY = 127.25
  const R = 48

  test('drawGlobe writes only inside the disc plus a one pixel rim', () => {
    for (const cls of ['lava', 'temperate'] as const) {
      const seed = 31
      const surface = generateSurface(samplePlanet(cls, seed), cls, seed)
      const fb = new Framebuffer(SIZE, SIZE)
      fb.pixels.fill(SENTINEL)
      fb.emissive.fill(0)
      drawGlobe(fb, fb.emissive, CX, CY, R, surface, { rotation: 0.7, lightDir: { x: -1, y: 0 } })
      let inside = 0
      for (let y = 0; y < SIZE; y++) {
        for (let x = 0; x < SIZE; x++) {
          const dx = x + 0.5 - CX
          const dy = y + 0.5 - CY
          const d = Math.hypot(dx, dy)
          const o = y * SIZE + x
          if (d >= R + 1) {
            expect(fb.pixels[o]).toBe(SENTINEL)
            expect(fb.emissive[o * 3]).toBe(0)
          } else if (d < R) {
            inside++
            expect(fb.pixels[o]).toBeLessThan(49)
          }
        }
      }
      expect(inside).toBeGreaterThan(0)
    }
  })

  test('lava glows on the emissive layer', () => {
    const seed = 404
    const surface = generateSurface(samplePlanet('lava', seed), 'lava', seed)
    const fb = new Framebuffer(SIZE, SIZE)
    drawGlobe(fb, fb.emissive, CX, CY, R, surface, { rotation: 0.2, lightDir: { x: -1, y: 0 } })
    let glow = 0
    for (let i = 0; i < fb.emissive.length; i++) {
      glow += fb.emissive[i]
    }
    expect(glow).toBeGreaterThan(0)
  })

  test('96 px globe draws in under 2 ms median', () => {
    const seed = 808
    const surface = generateSurface(samplePlanet('temperate', seed), 'temperate', seed)
    const fb = new Framebuffer(SIZE, SIZE)
    const opts = { rotation: 0, lightDir: { x: -1, y: 0 } }
    warmDraw(() => drawGlobe(fb, fb.emissive, CX, CY, 48, surface, opts), 2)
    const times: number[] = []
    for (let i = 0; i < 50; i++) {
      opts.rotation = i * 0.11
      const t0 = performance.now()
      drawGlobe(fb, fb.emissive, CX, CY, 48, surface, opts)
      times.push(performance.now() - t0)
    }
    const med = median(times)
    console.log(`drawGlobe 96 px median ${med.toFixed(3)} ms`)
    expect(med).toBeLessThan(2)
  })
})

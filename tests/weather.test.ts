import { describe, expect, test } from 'bun:test'
import { drawGlobe } from '../src/render/globe'
import { Framebuffer } from '../src/render/framebuffer'
import {
  applyImpacts,
  axialTiltRad,
  BIOME,
  generateClimate,
  generateSurface,
  MAX_AXIAL_TILT,
  samplePlanet,
  subSolarLatitude,
  TERRAIN,
} from '../src/surface'
import type { Climate, Surface } from '../src/surface/types'
import type { PlanetClass, PlanetSpec } from '../src/systems/types'

const TEN_SEEDS = [11, 2024, 77777, 4242, 9001, 31337, 555, 8080, 123457, 999331]
const COLS = 128
const ROWS = 64
const N = COLS * ROWS
const DEG = Math.PI / 180
const DAY = 60

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]
}

function build(cls: PlanetClass, seed: number, tempK: number, season = 0, tilt?: number): {
  planet: PlanetSpec
  surface: Surface
  climate: Climate
} {
  const planet = samplePlanet(cls, seed)
  const surface = generateSurface(planet, cls, seed)
  const climate = generateClimate(surface, planet, tempK, season, tilt)
  return { planet, surface, climate }
}

function latOfRow(row: number): number {
  return Math.PI / 2 - ((row + 0.5) * Math.PI) / ROWS
}

function lonOfCol(col: number): number {
  return -Math.PI + ((col + 0.5) * 2 * Math.PI) / COLS
}

describe('seasons', () => {
  test('sub-solar latitude swings by plus and minus the axial tilt', () => {
    for (const seed of TEN_SEEDS.slice(0, 5)) {
      const tilt = axialTiltRad(seed)
      expect(tilt).toBeGreaterThanOrEqual(0)
      expect(tilt).toBeLessThanOrEqual(MAX_AXIAL_TILT)
      expect(subSolarLatitude(tilt, 0)).toBeCloseTo(0, 12)
      expect(subSolarLatitude(tilt, 0.25)).toBeCloseTo(tilt, 12)
      expect(subSolarLatitude(tilt, 0.75)).toBeCloseTo(-tilt, 12)
    }
  })

  test('winter hemisphere carries more sea and land ice than summer', () => {
    const tilt = 30 * DEG
    const winter: number[] = []
    const summer: number[] = []
    for (const seed of TEN_SEEDS) {
      const planet = samplePlanet('temperate', seed)
      const surface = generateSurface(planet, 'temperate', seed)
      const nh = (climate: Climate): number => {
        let ice = 0
        for (let i = 0; i < N / 2; i++) {
          if (climate.biome[i] === BIOME.iceSheet || climate.biome[i] === BIOME.seaIce) {
            ice++
          }
        }
        return ice / (N / 2)
      }
      winter.push(nh(generateClimate(surface, planet, 288, 0.75, tilt)))
      summer.push(nh(generateClimate(surface, planet, 288, 0.25, tilt)))
    }
    expect(median(winter)).toBeGreaterThan(median(summer))
  })
})

describe('impacts', () => {
  test('a crater has a bowl, a raised rim and fresh molten glow', () => {
    const seed = 808
    const planet = samplePlanet('frozen', seed)
    const base = generateSurface(planet, 'frozen', seed)
    const row = 32
    const col = 40
    const radiusCells = 6
    const impact = { lat: latOfRow(row), lon: lonOfCol(col), radiusCells, time: 0 }
    const derived = applyImpacts(base, [impact], DAY * 0.5, DAY)
    const center = row * COLS + col
    const rim = row * COLS + col + radiusCells
    const mid = row * COLS + col + Math.floor(radiusCells / 2)
    const centerDelta = derived.height[center] - base.height[center]
    const midDelta = derived.height[mid] - base.height[mid]
    const rimDelta = derived.height[rim] - base.height[rim]
    expect(centerDelta).toBeLessThan(-0.2)
    expect(midDelta).toBeLessThan(0)
    expect(midDelta).toBeGreaterThan(centerDelta)
    expect(rimDelta).toBeGreaterThan(0)
    expect(derived.terrain[center]).toBe(TERRAIN.scar)
    expect(derived.glow?.[center] ?? 0).toBeGreaterThan(0)
  })

  test('glow fades once the crater is older than the molten window', () => {
    const seed = 808
    const planet = samplePlanet('frozen', seed)
    const base = generateSurface(planet, 'frozen', seed)
    const impact = { lat: latOfRow(32), lon: lonOfCol(40), radiusCells: 6, time: 0 }
    const center = 32 * COLS + 40
    const fresh = applyImpacts(base, [impact], DAY * 0.5, DAY).glow?.[center] ?? 0
    const old = applyImpacts(base, [impact], DAY * 5, DAY).glow?.[center] ?? 0
    expect(fresh).toBeGreaterThan(0)
    expect(old).toBe(0)
  })

  test('an ocean impact leaves height and terrain unchanged and makes a splash', () => {
    const seed = 11
    const planet = samplePlanet('temperate', seed)
    const base = generateSurface(planet, 'temperate', seed)
    let idx = -1
    for (let i = 0; i < N; i++) {
      if (base.terrain[i] === TERRAIN.deepWater) {
        idx = i
        break
      }
    }
    expect(idx).toBeGreaterThanOrEqual(0)
    const row = Math.floor(idx / COLS)
    const col = idx % COLS
    const derived = applyImpacts(base, [{ lat: latOfRow(row), lon: lonOfCol(col), radiusCells: 5, time: 0 }], 0.1 * DAY, DAY)
    expect(Array.from(derived.height)).toEqual(Array.from(base.height))
    expect(Array.from(derived.terrain)).toEqual(Array.from(base.terrain))
    let splashed = 0
    for (let i = 0; i < N; i++) {
      if ((derived.splash?.[i] ?? 0) > 0) {
        splashed++
      }
    }
    expect(splashed).toBeGreaterThan(0)
  })

  test('applyImpacts is deterministic', () => {
    const impacts = [
      { lat: 0.4, lon: 1.1, radiusCells: 4, time: 0 },
      { lat: -0.7, lon: -2.0, radiusCells: 7, time: 10 },
    ]
    const run = (): Surface => {
      const base = generateSurface(samplePlanet('frozen', 77), 'frozen', 77)
      return applyImpacts(base, impacts, 40, DAY)
    }
    const first = run()
    const second = run()
    expect(Array.from(second.height)).toEqual(Array.from(first.height))
    expect(Array.from(second.terrain)).toEqual(Array.from(first.terrain))
  })

  test('impacts in the future are ignored', () => {
    const base = generateSurface(samplePlanet('frozen', 5), 'frozen', 5)
    expect(applyImpacts(base, [{ lat: 0, lon: 0, radiusCells: 4, time: 100 }], 10, DAY)).toBe(base)
  })
})

describe('weather timing', () => {
  test('96 px globe with clouds draws in under 2 ms median', () => {
    const seed = 808
    const { surface, climate } = build('temperate', seed, 288)
    const fb = new Framebuffer(256, 256)
    const opts = { rotation: 0, lightDir: { x: -1, y: 0 }, clouds: true, gameTime: 12, season: 0.2, axialTilt: 0.5 }
    for (let i = 0; i < 400; i++) {
      drawGlobe(fb, fb.emissive, 128.5, 127.25, 48, surface, opts, climate)
    }
    const times: number[] = []
    for (let i = 0; i < 50; i++) {
      opts.rotation = i * 0.11
      const t0 = performance.now()
      drawGlobe(fb, fb.emissive, 128.5, 127.25, 48, surface, opts, climate)
      times.push(performance.now() - t0)
    }
    const med = median(times)
    console.log(`drawGlobe with clouds 96 px median ${med.toFixed(3)} ms`)
    expect(med).toBeLessThan(2)
  })
})

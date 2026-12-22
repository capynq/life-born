import { describe, expect, test } from 'bun:test'
import { drawGlobe } from '../src/render/globe'
import { Framebuffer } from '../src/render/framebuffer'
import {
  BIOME,
  clearClimateCache,
  generateClimate,
  generateSurface,
  representativeTempK,
  samplePlanet,
  TERRAIN,
} from '../src/surface'
import type { Climate, Surface } from '../src/surface/types'
import type { PlanetClass, PlanetSpec } from '../src/systems/types'
import { warmDraw } from './helpers/warmDraw'

const SEEDS = [11, 2024, 77777, 4242, 9001]
const TEN_SEEDS = [11, 2024, 77777, 4242, 9001, 31337, 555, 8080, 123457, 999331]
const COLS = 128
const ROWS = 64
const N = COLS * ROWS
const LAND_BIOMES_EXCLUDED: readonly number[] = [BIOME.ocean, BIOME.seaIce, BIOME.lake]

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]
}

function build(cls: PlanetClass, seed: number, tempK: number = representativeTempK(cls)): {
  planet: PlanetSpec
  surface: Surface
  climate: Climate
} {
  const planet = samplePlanet(cls, seed)
  const surface = generateSurface(planet, cls, seed)
  const climate = generateClimate(surface, planet, tempK)
  return { planet, surface, climate }
}

function iceFraction(climate: Climate): number {
  let ice = 0
  for (let i = 0; i < N; i++) {
    if (climate.biome[i] === BIOME.iceSheet || climate.biome[i] === BIOME.seaIce) {
      ice++
    }
  }
  return ice / N
}

function rowMean(values: Float32Array, row: number): number {
  let sum = 0
  for (let col = 0; col < COLS; col++) {
    sum += values[row * COLS + col]
  }
  return sum / COLS
}

describe('climate determinism and memoisation', () => {
  test('generateClimate is deterministic for a surface and temperature', () => {
    for (const seed of SEEDS) {
      const planet = samplePlanet('temperate', seed)
      const surface = generateSurface(planet, 'temperate', seed)
      clearClimateCache()
      const first = generateClimate(surface, planet, 288)
      clearClimateCache()
      const second = generateClimate(surface, planet, 288)
      expect(second).not.toBe(first)
      expect(Array.from(second.biome)).toEqual(Array.from(first.biome))
      expect(Array.from(second.temp)).toEqual(Array.from(first.temp))
      expect(Array.from(second.precip)).toEqual(Array.from(first.precip))
      expect(Array.from(second.river)).toEqual(Array.from(first.river))
      expect(Array.from(second.lake)).toEqual(Array.from(first.lake))
    }
  })

  test('generateClimate memoises by key', () => {
    const planet = samplePlanet('temperate', 3)
    const surface = generateSurface(planet, 'temperate', 3)
    expect(generateClimate(surface, planet, 290)).toBe(generateClimate(surface, planet, 291))
  })
})

describe('climate physics', () => {
  test('poles are colder than the equator', () => {
    for (const seed of SEEDS) {
      const { climate } = build('temperate', seed, 288)
      const poles = (rowMean(climate.temp, 0) + rowMean(climate.temp, ROWS - 1)) / 2
      const equator = (rowMean(climate.temp, ROWS / 2 - 1) + rowMean(climate.temp, ROWS / 2)) / 2
      expect(poles).toBeLessThan(equator - 20)
    }
  })

  test('a higher equilibrium temperature gives less ice', () => {
    for (const seed of SEEDS) {
      const cold = iceFraction(build('temperate', seed, 200).climate)
      const mid = iceFraction(build('temperate', seed, 260).climate)
      const warm = iceFraction(build('temperate', seed, 330).climate)
      expect(cold).toBeGreaterThanOrEqual(mid)
      expect(mid).toBeGreaterThanOrEqual(warm)
      expect(cold).toBeGreaterThan(warm)
    }
  })

  test('the river network drains to the ocean, a lake or the map edge with no cycles', () => {
    for (const cls of ['temperate', 'super-earth'] as const) {
      for (const seed of SEEDS) {
        const { surface, climate } = build(cls, seed, 288)
        let rivers = 0
        for (let i = 0; i < N; i++) {
          if (climate.river[i] === 0) {
            continue
          }
          rivers++
          const d = climate.downstream[i]
          if (d >= 0) {
            expect(climate.filled[d]).toBeLessThanOrEqual(climate.filled[i])
            const drains =
              climate.river[d] > 0 ||
              climate.lake[d] === 1 ||
              surface.terrain[d] === TERRAIN.deepWater ||
              surface.terrain[d] === TERRAIN.shallowWater
            expect(drains).toBe(true)
          }
          let cur = i
          let steps = 0
          while (climate.downstream[cur] !== -1 && climate.lake[cur] === 0) {
            const next = climate.downstream[cur]
            expect(next).toBeGreaterThanOrEqual(0)
            expect(next).not.toBe(cur)
            cur = next
            steps++
            expect(steps).toBeLessThan(N)
          }
          const row = Math.floor(cur / COLS)
          const terminal =
            climate.lake[cur] === 1 ||
            surface.terrain[cur] === TERRAIN.deepWater ||
            surface.terrain[cur] === TERRAIN.shallowWater ||
            row === 0 ||
            row === ROWS - 1
          expect(terminal).toBe(true)
        }
        expect(rivers).toBeGreaterThan(0)
      }
    }
  })

  test('priority-flood leaves no interior pits: every land cell reaches an outlet', () => {
    for (const seed of SEEDS) {
      const { surface, climate } = build('temperate', seed, 288)
      for (let i = 0; i < N; i++) {
        const code = surface.terrain[i]
        if (code === TERRAIN.deepWater || code === TERRAIN.shallowWater) {
          continue
        }
        if (climate.downstream[i] >= 0) {
          expect(climate.filled[climate.downstream[i]]).toBeLessThanOrEqual(climate.filled[i])
        }
        let cur = i
        let steps = 0
        while (climate.downstream[cur] !== -1) {
          expect(climate.filled[climate.downstream[cur]]).toBeLessThanOrEqual(climate.filled[cur])
          cur = climate.downstream[cur]
          steps++
          expect(steps).toBeLessThan(N)
        }
        const row = Math.floor(cur / COLS)
        const outlet =
          surface.terrain[cur] === TERRAIN.deepWater ||
          surface.terrain[cur] === TERRAIN.shallowWater ||
          row === 0 ||
          row === ROWS - 1
        expect(outlet).toBe(true)
      }
    }
  })

  test('desert: liquid water under 8% and sand dominant over land', () => {
    for (const seed of SEEDS) {
      const { climate } = build('desert', seed)
      expect(climate.liquidFraction).toBeLessThan(0.08)
      const counts = new Map<number, number>()
      for (let i = 0; i < N; i++) {
        const b = climate.biome[i]
        if (LAND_BIOMES_EXCLUDED.includes(b)) {
          continue
        }
        counts.set(b, (counts.get(b) ?? 0) + 1)
      }
      let top = -1
      let topCount = -1
      for (const [b, c] of counts) {
        if (c > topCount) {
          top = b
          topCount = c
        }
      }
      expect(top).toBe(BIOME.hotDesert)
    }
  })

  test('frozen: ice covers more than 60% of the surface', () => {
    for (const seed of SEEDS) {
      expect(iceFraction(build('frozen', seed).climate)).toBeGreaterThan(0.6)
    }
  })

  test('giants get a trivial climate', () => {
    for (const cls of ['gas-giant', 'ice-giant'] as const) {
      for (const seed of SEEDS) {
        const { surface, climate } = build(cls, seed)
        expect(climate.precip.every((p) => p === 0)).toBe(true)
        expect(climate.river.every((r) => r === 0)).toBe(true)
        expect(climate.lake.every((l) => l === 0)).toBe(true)
        expect(climate.biome.every((b) => b === climate.biome[0])).toBe(true)
        expect(Array.from(climate.shade)).toEqual(Array.from(surface.terrain))
      }
    }
  })

  test('climate fields are sized to the map and stay in range', () => {
    const { climate } = build('temperate', 11, 288)
    expect(climate.temp.length).toBe(N)
    expect(climate.biome.length).toBe(N)
    for (let i = 0; i < N; i++) {
      expect(climate.precip[i]).toBeGreaterThanOrEqual(0)
      expect(climate.precip[i]).toBeLessThanOrEqual(1)
      expect(climate.river[i]).toBeLessThanOrEqual(3)
      expect(climate.lake[i]).toBeLessThanOrEqual(1)
    }
  })
})

function landShares(cls: PlanetClass, tempK: number, seeds: number[]): { vegetated: number; desert: number; coldCover: number } {
  const veg: number[] = []
  const desert: number[] = []
  const cold: number[] = []
  for (const seed of seeds) {
    const { climate } = build(cls, seed, tempK)
    const counts = new Map<number, number>()
    let land = 0
    for (let i = 0; i < N; i++) {
      const b = climate.biome[i]
      if (LAND_BIOMES_EXCLUDED.includes(b)) {
        continue
      }
      counts.set(b, (counts.get(b) ?? 0) + 1)
      land++
    }
    const share = (...codes: number[]): number => codes.reduce((sum, c) => sum + (counts.get(c) ?? 0), 0) / land
    veg.push(share(BIOME.rainforest, BIOME.temperateForest, BIOME.taiga, BIOME.grassland, BIOME.savanna, BIOME.wetland, BIOME.shrubland))
    desert.push(share(BIOME.hotDesert))
    cold.push(share(BIOME.iceSheet, BIOME.tundra, BIOME.taiga))
  }
  return { vegetated: median(veg), desert: median(desert), coldCover: median(cold) }
}

describe('climate biome shares over ten wet temperate seeds', () => {
  test('288 K: vegetated biomes at least 60% of land and hot desert at most 20%', () => {
    const shares = landShares('temperate', 288, TEN_SEEDS)
    console.log(`288 K vegetated ${shares.vegetated.toFixed(2)} hot desert ${shares.desert.toFixed(2)}`)
    expect(shares.vegetated).toBeGreaterThanOrEqual(0.6)
    expect(shares.desert).toBeLessThanOrEqual(0.2)
  })

  test('310 K: hot desert between 35% and 50% of land', () => {
    const shares = landShares('temperate', 310, TEN_SEEDS)
    expect(shares.desert).toBeGreaterThanOrEqual(0.35)
    expect(shares.desert).toBeLessThanOrEqual(0.5)
  })

  test('250 K: ice, tundra and taiga dominate land', () => {
    const shares = landShares('temperate', 250, TEN_SEEDS)
    expect(shares.coldCover).toBeGreaterThanOrEqual(0.5)
  })
})

describe('climate timing', () => {
  test('generateClimate median is under 40 ms over 10 seeds', () => {
    const times: number[] = []
    for (const seed of TEN_SEEDS) {
      const planet = samplePlanet('temperate', seed)
      const surface = generateSurface(planet, 'temperate', seed)
      clearClimateCache()
      const t0 = performance.now()
      generateClimate(surface, planet, 288)
      times.push(performance.now() - t0)
    }
    const med = median(times)
    console.log(`generateClimate median ${med.toFixed(2)} ms (target < 20 ms)`)
    expect(med).toBeLessThan(40)
  })

  test('96 px globe with climate draws in under 2 ms median', () => {
    const seed = 808
    const { surface, climate } = build('temperate', seed, 288)
    const fb = new Framebuffer(256, 256)
    const opts = { rotation: 0, lightDir: { x: -1, y: 0 } }
    warmDraw(() => drawGlobe(fb, fb.emissive, 128.5, 127.25, 48, surface, opts, climate), 2)
    const times: number[] = []
    for (let i = 0; i < 50; i++) {
      opts.rotation = i * 0.11
      const t0 = performance.now()
      drawGlobe(fb, fb.emissive, 128.5, 127.25, 48, surface, opts, climate)
      times.push(performance.now() - t0)
    }
    const med = median(times)
    console.log(`drawGlobe with climate 96 px median ${med.toFixed(3)} ms`)
    expect(med).toBeLessThan(2)
  })
})

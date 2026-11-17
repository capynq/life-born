import type { PlanetClass, PlanetSpec } from '../systems/types'
import { buildGiantMap } from './giants'
import { ValueNoise3 } from './noise'
import { unitFrom } from './seed'
import { TERRAIN } from './terrain'
import { MAP_COLS, MAP_ROWS, type Surface } from './types'

type Mode = 'water' | 'desert' | 'ice' | 'lava'

interface Recipe {
  mode: Mode
  seaLo: number
  seaHi: number
  relief: number
  capLat: number
  atmosphere: boolean
}

const WATER_TEMPERATE: Recipe = { mode: 'water', seaLo: 0.55, seaHi: 0.7, relief: 1, capLat: 1.25, atmosphere: true }
const DESERT: Recipe = { mode: 'desert', seaLo: 0, seaHi: 0.08, relief: 1, capLat: Infinity, atmosphere: false }

const RECIPES: Record<Exclude<PlanetClass, 'gas-giant' | 'ice-giant'>, Recipe> = {
  temperate: WATER_TEMPERATE,
  ocean: { mode: 'water', seaLo: 0.88, seaHi: 0.97, relief: 0.8, capLat: 1.35, atmosphere: true },
  desert: DESERT,
  frozen: { mode: 'ice', seaLo: 0.62, seaHi: 0.72, relief: 0.9, capLat: 0.75, atmosphere: true },
  lava: { mode: 'lava', seaLo: 0.08, seaHi: 0.14, relief: 1.2, capLat: Infinity, atmosphere: false },
  'super-earth': WATER_TEMPERATE,
}

const BASIN_QUANTILE = 0.3
const CACHE_LIMIT = 64
const cache = new Map<string, Surface>()

function recipeFor(planet: PlanetSpec, cls: PlanetClass): Recipe {
  if (cls === 'super-earth') {
    return planet.wet
      ? { ...WATER_TEMPERATE, relief: 1.5 }
      : { ...DESERT, relief: 1.5 }
  }
  if (cls === 'gas-giant' || cls === 'ice-giant') {
    return DESERT
  }
  return RECIPES[cls]
}

function targetSeaFraction(recipe: Recipe, seed: number): number {
  return recipe.seaLo + (recipe.seaHi - recipe.seaLo) * unitFrom(seed, 0x51)
}

function quantileIndex(n: number, frac: number): number {
  return Math.min(n - 1, Math.max(0, Math.floor(frac * n)))
}

export function unitDirection(col: number, row: number, cols: number, rows: number, out: Float64Array): void {
  const lat = Math.PI / 2 - ((row + 0.5) * Math.PI) / rows
  const lon = -Math.PI + ((col + 0.5) * 2 * Math.PI) / cols
  const cl = Math.cos(lat)
  out[0] = cl * Math.cos(lon)
  out[1] = Math.sin(lat)
  out[2] = cl * Math.sin(lon)
}

function buildTerrestrial(recipe: Recipe, cls: PlanetClass, seed: number, cols: number, rows: number): Surface {
  const n = cols * rows
  const noise = new ValueNoise3(seed)
  const height = new Float32Array(n)
  const ridge = new Float32Array(n)
  const dir = new Float64Array(3)
  let maxAbs = 1e-9

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      unitDirection(col, row, cols, rows, dir)
      const px = dir[0]
      const py = dir[1]
      const pz = dir[2]
      const wx = noise.fbm(px * 1.3 + 11.1, py * 1.3 + 3.7, pz * 1.3 + 7.9, 3)
      const wy = noise.fbm(px * 1.3 + 31.3, py * 1.3 + 17.2, pz * 1.3 + 27.5, 3)
      const wz = noise.fbm(px * 1.3 + 53.5, py * 1.3 + 41.9, pz * 1.3 + 59.1, 3)
      const qx = px + 0.55 * wx
      const qy = py + 0.55 * wy
      const qz = pz + 0.55 * wz
      const cont = noise.fbm(qx * 1.6, qy * 1.6, qz * 1.6, 5)
      const mask = Math.min(1, Math.max(0, noise.fbm(px * 1.1 + 71.2, py * 1.1, pz * 1.1, 2) * 1.6 + 0.2))
      const rd = noise.ridged(qx * 3.2 + 5, qy * 3.2, qz * 3.2, 4)
      const i = row * cols + col
      ridge[i] = rd
      const h = cont + 0.9 * recipe.relief * mask * rd
      height[i] = h
      if (Math.abs(h) > maxAbs) {
        maxAbs = Math.abs(h)
      }
    }
  }

  for (let i = 0; i < n; i++) {
    height[i] /= maxAbs
  }
  const sorted = Float32Array.from(height).sort()
  const sea = sorted[quantileIndex(n, targetSeaFraction(recipe, seed))]
  const minH = sorted[0]
  const maxH = sorted[n - 1]
  const landRange = Math.max(1e-6, maxH - sea)
  const depthRange = Math.max(1e-6, sea - minH)
  const basinLevel = sorted[quantileIndex(n, BASIN_QUANTILE)]
  const terrain = new Uint8Array(n)

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      unitDirection(col, row, cols, rows, dir)
      const px = dir[0]
      const py = dir[1]
      const pz = dir[2]
      const i = row * cols + col
      const h = height[i]
      const rel = h - sea
      if (rel < 0) {
        terrain[i] = belowSea(recipe.mode, sea - h, depthRange)
        continue
      }
      const lat = Math.abs(Math.asin(py))
      const capJitter = noise.sample(px * 2.7, py * 2.7, pz * 2.7) * 0.15
      if (lat + capJitter > recipe.capLat) {
        terrain[i] = TERRAIN.snow
        continue
      }
      terrain[i] = landTerrain(recipe.mode, {
        ridge: ridge[i],
        rel: rel / landRange,
        belowBasin: h < basinLevel,
        dune: noise.sample(px * 9, py * 9, pz * 9),
        crack: Math.abs(noise.sample(px * 6.5 + 3, py * 6.5 + 3, pz * 6.5 + 3)),
      })
    }
  }

  let water = 0
  let ice = 0
  let lava = 0
  for (let i = 0; i < n; i++) {
    const t = terrain[i]
    if (t === TERRAIN.deepWater || t === TERRAIN.shallowWater) {
      water++
    } else if (t === TERRAIN.ice || t === TERRAIN.snow) {
      ice++
    } else if (t === TERRAIN.lava) {
      lava++
    }
  }

  return {
    cls,
    seed,
    cols,
    rows,
    height,
    terrain,
    seaLevel: sea,
    waterFraction: water / n,
    iceFraction: ice / n,
    lavaCells: lava,
    atmosphere: recipe.atmosphere,
  }
}

function belowSea(mode: Mode, depth: number, depthRange: number): number {
  if (mode === 'lava') {
    return TERRAIN.lava
  }
  if (mode === 'ice') {
    return TERRAIN.ice
  }
  return depth > 0.25 * depthRange ? TERRAIN.deepWater : TERRAIN.shallowWater
}

interface LandSample {
  ridge: number
  rel: number
  belowBasin: boolean
  dune: number
  crack: number
}

function landTerrain(mode: Mode, s: LandSample): number {
  if (mode === 'lava') {
    if (s.crack < 0.045) {
      return TERRAIN.lava
    }
    return s.ridge > 0.62 && s.rel > 0.3 ? TERRAIN.mountain : TERRAIN.crust
  }
  if (mode === 'desert') {
    if (s.belowBasin) {
      return TERRAIN.basin
    }
    if (s.rel < 0.3) {
      return s.dune > 0.15 ? TERRAIN.dune : TERRAIN.basin
    }
    return s.ridge > 0.62 && s.rel > 0.3 ? TERRAIN.mountain : TERRAIN.highland
  }
  if (mode === 'water' && s.rel < 0.015) {
    return TERRAIN.beach
  }
  if (s.ridge > 0.62 && s.rel > 0.3) {
    return TERRAIN.mountain
  }
  if (mode === 'ice') {
    return s.rel < 0.3 ? TERRAIN.tundra : TERRAIN.highland
  }
  return s.rel < 0.35 ? TERRAIN.lowland : TERRAIN.highland
}

function buildGiant(cls: 'gas-giant' | 'ice-giant', seed: number, cols: number, rows: number): Surface {
  const map = buildGiantMap(cls, seed, cols, rows)
  return {
    cls,
    seed,
    cols,
    rows,
    height: map.height,
    terrain: map.terrain,
    seaLevel: 0,
    waterFraction: 0,
    iceFraction: 0,
    lavaCells: 0,
    atmosphere: false,
  }
}

export function buildSurface(planet: PlanetSpec, cls: PlanetClass, seed: number): Surface {
  if (cls === 'gas-giant' || cls === 'ice-giant') {
    return buildGiant(cls, seed, MAP_COLS, MAP_ROWS)
  }
  return buildTerrestrial(recipeFor(planet, cls), cls, seed, MAP_COLS, MAP_ROWS)
}

export function generateSurface(planet: PlanetSpec, cls: PlanetClass, seed: number): Surface {
  const key = `${seed >>> 0}|${cls}|${planet.wet ? 1 : 0}`
  const hit = cache.get(key)
  if (hit !== undefined) {
    cache.delete(key)
    cache.set(key, hit)
    return hit
  }
  const surface = buildSurface(planet, cls, seed >>> 0)
  cache.set(key, surface)
  if (cache.size > CACHE_LIMIT) {
    const oldest = cache.keys().next().value
    if (oldest !== undefined) {
      cache.delete(oldest)
    }
  }
  return surface
}

export function clearSurfaceCache(): void {
  cache.clear()
}

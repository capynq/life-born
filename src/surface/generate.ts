import { hash32 } from '../sim/rng'
import type { PlanetClass, PlanetSpec } from '../systems/types'
import { type Crater, stampCraters } from './impacts'
import { unitDirection } from './geometry'
import { giantSlices, type GiantKind } from './giants'
import { ValueNoise3 } from './noise'
import { unitFrom } from './seed'
import { whole, type Slices } from './slices'
import { TERRAIN } from './terrain'
import { ringKeyOf, ringSpecFor, type RingSpec } from './rings'
import { MAP_COLS, MAP_ROWS, type Surface } from './types'

export { unitDirection } from './geometry'

type Mode = 'water' | 'desert' | 'ice' | 'lava' | 'barren'

export interface Recipe {
  mode: Mode
  seaLo: number
  seaHi: number
  relief: number
  capLat: number
  atmosphere: boolean
}

const WATER_TEMPERATE: Recipe = { mode: 'water', seaLo: 0.55, seaHi: 0.7, relief: 1, capLat: 1.25, atmosphere: true }
const DESERT: Recipe = { mode: 'desert', seaLo: 0, seaHi: 0.06, relief: 1, capLat: Infinity, atmosphere: false }
const BARREN: Recipe = { mode: 'barren', seaLo: 0, seaHi: 0, relief: 1.1, capLat: Infinity, atmosphere: false }
const BARREN_CRATERS = 70
const BARE_CRATERS = 120
const CRATER_MIN_CELLS = 1.2
const CRATER_MAX_CELLS = 5

type SurfaceClass = Exclude<PlanetClass, 'hot-jupiter' | 'sub-neptune' | 'icy-ocean'>

const SURFACE_OF: Partial<Record<PlanetClass, SurfaceClass>> = { 'hot-jupiter': 'gas-giant', 'sub-neptune': 'ice-giant', 'icy-ocean': 'frozen' }

/* The kinds that share another kind's surface and differ by their spec and temperature: a hot Jupiter is a gas giant, a sub-Neptune a hazy ice giant, an icy ocean world an ice sheet. */
export function surfaceClassOf(cls: PlanetClass): SurfaceClass {
  return SURFACE_OF[cls] ?? (cls as SurfaceClass)
}

const RECIPES: Record<Exclude<SurfaceClass, 'gas-giant' | 'ice-giant' | 'greenhouse'>, Recipe> = {
  temperate: WATER_TEMPERATE,
  ocean: { mode: 'water', seaLo: 0.88, seaHi: 0.97, relief: 0.8, capLat: 1.35, atmosphere: true },
  desert: DESERT,
  frozen: { mode: 'ice', seaLo: 0.62, seaHi: 0.72, relief: 0.9, capLat: 0.75, atmosphere: true },
  lava: { mode: 'lava', seaLo: 0.08, seaHi: 0.14, relief: 1.2, capLat: Infinity, atmosphere: false },
  'super-earth': WATER_TEMPERATE,
  barren: BARREN,
}

const BASIN_QUANTILE = 0.3
const CACHE_LIMIT = 64
const ROWS_A_SLICE = 6
const CRATERS_A_SLICE = 12
const cache = new Map<string, Surface>()

function recipeFor(planet: PlanetSpec, cls: SurfaceClass): Recipe {
  if (cls === 'super-earth') {
    return planet.wet
      ? { ...WATER_TEMPERATE, relief: 1.5 }
      : { ...DESERT, relief: 1.5 }
  }
  if (cls === 'gas-giant' || cls === 'ice-giant' || cls === 'greenhouse') {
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

/* The raw heights and ridges of the rows from `from` up to `to`; the largest height seen, `most` included. */
function raiseRows(noise: ValueNoise3, recipe: Recipe, cols: number, rows: number, from: number, to: number, height: Float32Array, ridge: Float32Array, most: number): number {
  const dir = new Float64Array(3)
  let maxAbs = most
  for (let row = from; row < to; row++) {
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
  return maxAbs
}

interface Levels {
  sea: number
  landRange: number
  depthRange: number
  basinLevel: number
}

/* What the ground is, in the rows from `from` up to `to`. */
function nameRows(noise: ValueNoise3, recipe: Recipe, cols: number, rows: number, from: number, to: number, height: Float32Array, ridge: Float32Array, levels: Levels, terrain: Uint8Array): void {
  const { sea, landRange, depthRange, basinLevel } = levels
  const dir = new Float64Array(3)
  for (let row = from; row < to; row++) {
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
}

/* The lie of the land its seed gives a world with seas, whatever the world has become since. */
export const seaWorldSlices = (seed: number): Slices<Surface> => terrestrialSlices(WATER_TEMPERATE, 'temperate', seed, MAP_COLS, MAP_ROWS)

export function buildTerrestrial(recipe: Recipe, cls: PlanetClass, seed: number, cols: number, rows: number): Surface {
  return whole(terrestrialSlices(recipe, cls, seed, cols, rows))
}

export function* terrestrialSlices(recipe: Recipe, cls: PlanetClass, seed: number, cols: number, rows: number): Slices<Surface> {
  const n = cols * rows
  const noise = new ValueNoise3(seed)
  const height = new Float32Array(n)
  const ridge = new Float32Array(n)
  let maxAbs = 1e-9
  for (let row = 0; row < rows; row += ROWS_A_SLICE) {
    maxAbs = raiseRows(noise, recipe, cols, rows, row, Math.min(rows, row + ROWS_A_SLICE), height, ridge, maxAbs)
    yield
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
  yield
  const levels: Levels = { sea, landRange, depthRange, basinLevel }
  for (let row = 0; row < rows; row += ROWS_A_SLICE) {
    nameRows(noise, recipe, cols, rows, row, Math.min(rows, row + ROWS_A_SLICE), height, ridge, levels, terrain)
    yield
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
  if (mode === 'barren') {
    return TERRAIN.regolith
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
  if (mode === 'barren') {
    return TERRAIN.regolith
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

function* giantSurfaceSlices(kind: GiantKind, seed: number, cols: number, rows: number): Slices<Surface> {
  const map = yield* giantSlices(kind, seed, cols, rows)
  return {
    cls: kind,
    seed,
    cols,
    rows,
    height: map.height,
    terrain: map.terrain,
    seaLevel: 0,
    waterFraction: 0,
    iceFraction: 0,
    lavaCells: 0,
    atmosphere: kind !== 'gas-giant',
  }
}

const RADIUS_RAW_MIN = 1 / (CRATER_MIN_CELLS * CRATER_MIN_CELLS)
const RADIUS_RAW_MAX = 1 / (CRATER_MAX_CELLS * CRATER_MAX_CELLS)

export function craterSpecs(seed: number, count: number): Crater[] {
  const craters: Crater[] = []
  for (let k = 0; k < count; k++) {
    const h1 = hash32(seed ^ 0x6f3d, k) / 4294967296
    const h2 = hash32(seed ^ 0x2a7b, k) / 4294967296
    const h3 = hash32(seed ^ 0x9c1e, k) / 4294967296
    craters.push({
      lat: Math.asin(2 * h1 - 1),
      lon: h2 * 2 * Math.PI - Math.PI,
      radiusCells: 1 / Math.sqrt(RADIUS_RAW_MIN - h3 * (RADIUS_RAW_MIN - RADIUS_RAW_MAX)),
    })
  }
  return craters
}

export function* craterSlices(surface: Surface, seed: number, count: number): Slices<Surface> {
  const height = Float32Array.from(surface.height)
  const terrain = Uint8Array.from(surface.terrain)
  const craters = craterSpecs(seed, count)
  for (let k = 0; k < craters.length; k += CRATERS_A_SLICE) {
    stampCraters(height, terrain, surface.cols, surface.rows, craters.slice(k, k + CRATERS_A_SLICE))
    yield
  }
  return { ...surface, height, terrain, craters: { seed, count } }
}

export function buildSurface(planet: PlanetSpec, kind: PlanetClass, seed: number, ring: RingSpec | null = ringSpecFor(planet, kind)): Surface {
  return whole(buildSlices(planet, kind, seed, ring))
}

function* buildSlices(planet: PlanetSpec, kind: PlanetClass, seed: number, ring: RingSpec | null): Slices<Surface> {
  const cls = surfaceClassOf(kind)
  let surface: Surface
  if (cls === 'gas-giant' || cls === 'ice-giant' || cls === 'greenhouse') {
    surface = yield* giantSurfaceSlices(cls, seed, MAP_COLS, MAP_ROWS)
  } else if (cls === 'barren') {
    surface = yield* craterSlices(yield* terrestrialSlices(recipeFor(planet, cls), cls, seed, MAP_COLS, MAP_ROWS), seed, planet.bare === true ? BARE_CRATERS : BARREN_CRATERS)
  } else {
    surface = yield* terrestrialSlices(recipeFor(planet, cls), cls, seed, MAP_COLS, MAP_ROWS)
  }
  return { ...surface, kind, rings: ring }
}

export function generateSurface(planet: PlanetSpec, cls: PlanetClass, seed: number): Surface {
  return whole(surfaceSlices(planet, cls, seed))
}

/* generateSurface in slices: the same surface, from the same cache and into it. */
export function* surfaceSlices(planet: PlanetSpec, cls: PlanetClass, seed: number): Slices<Surface> {
  const ring = ringSpecFor(planet, cls)
  const key = `${seed >>> 0}|${cls}|${planet.wet ? 1 : 0}|${planet.bare === true ? 1 : 0}|${ringKeyOf(ring)}`
  const hit = cache.get(key)
  if (hit !== undefined) {
    cache.delete(key)
    cache.set(key, hit)
    return hit
  }
  const surface = yield* buildSlices(planet, cls, seed >>> 0, ring)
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

import { BIOME } from '../../surface/biomes'
import { ValueNoise3 } from '../../surface/noise'
import { TERRAIN } from '../../surface/terrain'
import type { Climate, Surface } from '../../surface/types'
import { MODE, SALT } from './config'

const FLOATING_BELOW = 0.06

/* What the land build reads, cell by cell: a plain seam between the surface and the regions, so a test can hand it any mask (one tiny island, no land at all). */
export interface LandInput {
  seed: number
  cols: number
  rows: number
  /* The people's life mode (MODE); a surface world with under 6% land becomes shelf. */
  mode: number
  hab: Uint8Array
  water: Uint8Array
  /* Cells under ice or snow (an ice sheet, sea ice or frozen ground): not home, and not sea either. Absent in a hand-made mask, which has none. */
  frozen?: Uint8Array
  shallow: Uint8Array
  rough: Uint8Array
  river: Uint8Array
  forest: Uint8Array
  temp: Float32Array
  rain: Float32Array
  fert: Float32Array
  vein: Float32Array
}

const FERTILITY: Record<number, number> = {
  [BIOME.grassland]: 1,
  [BIOME.temperateForest]: 0.8,
  [BIOME.savanna]: 0.7,
  [BIOME.wetland]: 0.6,
  [BIOME.rainforest]: 0.5,
  [BIOME.beach]: 0.45,
  [BIOME.shrubland]: 0.4,
  [BIOME.taiga]: 0.35,
  [BIOME.tundra]: 0.12,
  [BIOME.alpine]: 0.1,
  [BIOME.hotDesert]: 0.08,
  [BIOME.bareRock]: 0.05,
  [BIOME.saltFlat]: 0.02,
  [BIOME.lake]: 0.3,
  [BIOME.ocean]: 0.3,
  [BIOME.seaIce]: 0.1,
  [BIOME.iceSheet]: 0.02,
}

function isWaterTerrain(t: number): boolean {
  return t === TERRAIN.deepWater || t === TERRAIN.shallowWater
}

function dryLand(t: number, biome: number): boolean {
  return !isWaterTerrain(t) && t !== TERRAIN.lava && t !== TERRAIN.snow && t !== TERRAIN.ice && biome !== BIOME.iceSheet && biome !== BIOME.seaIce
}

/* Ore veins: a ridged noise of the seed (the shape of lifePaint's vein field, without building its other fields). */
function veinOf(seed: number, cols: number, rows: number): Float32Array {
  const noise = new ValueNoise3(seed ^ SALT.vein)
  const out = new Float32Array(cols * rows)
  const cosLon = new Float64Array(cols)
  const sinLon = new Float64Array(cols)
  for (let col = 0; col < cols; col++) {
    const lon = -Math.PI + ((col + 0.5) * 2 * Math.PI) / cols
    cosLon[col] = Math.cos(lon)
    sinLon[col] = Math.sin(lon)
  }
  for (let row = 0; row < rows; row++) {
    const lat = Math.PI / 2 - ((row + 0.5) * Math.PI) / rows
    const cl = Math.cos(lat)
    const y = Math.sin(lat)
    for (let col = 0; col < cols; col++) {
      out[row * cols + col] = noise.ridged(cl * cosLon[col] * 2.2, y * 2.2, cl * sinLon[col] * 2.2, 2)
    }
  }
  return out
}

/* The canonical land of a world for a life mode (design 3.1): the surface and its climate at season 0 with the neutral look. Under the ice every cell is home; a surface people with under 6% dry land also live on the shallow shelf; a world with no land and no shelf floats on the whole sea. */
export function landInputOf(surface: Surface, climate: Climate, under: boolean): LandInput {
  const { cols, rows, seed, terrain } = surface
  const n = cols * rows
  const hab = new Uint8Array(n)
  const water = new Uint8Array(n)
  const frozen = new Uint8Array(n)
  const shallow = new Uint8Array(n)
  const rough = new Uint8Array(n)
  const forest = new Uint8Array(n)
  const fert = new Float32Array(n)
  const river = Uint8Array.from(climate.river)
  const vein = veinOf(seed, cols, rows)
  let dry = 0
  for (let i = 0; i < n; i++) {
    const t = terrain[i]
    const b = climate.biome[i]
    water[i] = isWaterTerrain(t) ? 1 : 0
    shallow[i] = t === TERRAIN.shallowWater ? 1 : 0
    frozen[i] = t === TERRAIN.snow || t === TERRAIN.ice || b === BIOME.iceSheet || b === BIOME.seaIce ? 1 : 0
    rough[i] = t === TERRAIN.mountain || t === TERRAIN.highland ? 1 : 0
    forest[i] = b === BIOME.temperateForest || b === BIOME.taiga || b === BIOME.rainforest ? 1 : 0
    const rain = climate.precip[i]
    fert[i] = (FERTILITY[b] ?? 0.1) * (0.6 + 0.4 * Math.min(1, rain / 0.4))
    if (dryLand(t, b)) {
      hab[i] = 1
      dry++
    }
  }
  let mode: number = MODE.surface
  if (under) {
    mode = MODE.under
    hab.fill(1)
    for (let i = 0; i < n; i++) {
      fert[i] = 0.3 + 0.7 * vein[i]
    }
    water.fill(0)
  } else if (dry < n * FLOATING_BELOW) {
    mode = MODE.shelf
    let shelf = 0
    for (let i = 0; i < n; i++) {
      if (shallow[i] === 1) {
        hab[i] = 1
        shelf++
      }
    }
    if (dry + shelf < 3) {
      for (let i = 0; i < n; i++) {
        hab[i] = water[i]
      }
    }
  }
  return { seed, cols, rows, mode, hab, water, frozen, shallow, rough, river, forest, temp: Float32Array.from(climate.temp), rain: Float32Array.from(climate.precip), fert, vein }
}

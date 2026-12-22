import { hash32 } from '../sim/rng'
import { ValueNoise3 } from './noise'
import { whole, type Slices } from './slices'
import { TERRAIN } from './terrain'
import type { Climate, Surface } from './types'

const DEG = Math.PI / 180
const TAU = 2 * Math.PI
const TIME_BUCKETS_PER_DAY = 48
const DRIFT_TURNS_PER_DAY = 0.5
const CLOUD_FREQ = 2.2
const CLOUD_THRESHOLD_BASE = 0.16
const CLOUD_THRESHOLD_WET = 0.2
const CLOUD_RAMP = 0.18
const CYCLONE_SLOTS = 3
const CYCLE_DAYS = 4
const LIFE_DAYS = 3
const SLOT_OFFSET_DAYS = 1.3
const SST_K = 299
const MIN_LAT = 8 * DEG
const MAX_LAT = 25 * DEG
const MAX_POLEWARD = 40 * DEG
const POLEWARD_PER_DAY = 3 * DEG
const EAST_PER_DAY = 0.12
const CYCLONE_RADIUS = 0.13
const SITE_SEARCH = 3
const STRIDE = 8
const RISE_DAYS = 0.4
const DECAY_DAYS = 0.6
const SPIRAL_REACH = 2.5
const HEAT_CLOUD_CUT = 0.85

export interface Cyclone {
  row: number
  col: number
  lat0: number
  lon0: number
  lat: number
  lon: number
  strength: number
}

interface CloudEntry {
  bucket: number
  grid: Float32Array
}

const noises = new WeakMap<Surface, ValueNoise3>()
const fields = new WeakMap<Climate, CloudEntry>()
const ROWS_A_SLICE = 16
const cyclones = new Float64Array(CYCLONE_SLOTS * STRIDE)

function noiseFor(surface: Surface): ValueNoise3 {
  let noise = noises.get(surface)
  if (noise === undefined) {
    noise = new ValueNoise3(surface.seed ^ 0x3c6ef372)
    noises.set(surface, noise)
  }
  return noise
}

function latOfRow(row: number, rows: number): number {
  return Math.PI / 2 - ((row + 0.5) * Math.PI) / rows
}

function lonOfCol(col: number, cols: number): number {
  return -Math.PI + ((col + 0.5) * TAU) / cols
}

function wrapPi(x: number): number {
  return Math.atan2(Math.sin(x), Math.cos(x))
}

function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x
}

function fillCyclones(surface: Surface, climate: Climate, days: number): void {
  const { cols, rows, terrain } = surface
  for (let k = 0; k < CYCLONE_SLOTS; k++) {
    const base = k * STRIDE
    cyclones[base + 5] = 0
    cyclones[base + 4] = 0
    const t = days + k * SLOT_OFFSET_DAYS
    const cycle = Math.floor(t / CYCLE_DAYS)
    const age = t - cycle * CYCLE_DAYS
    if (age >= LIFE_DAYS) {
      continue
    }
    const h1 = hash32(surface.seed ^ 0x51ed27, cycle * CYCLONE_SLOTS + k) >>> 0
    const h2 = hash32(h1, 0x2f) >>> 0
    const sign = h1 & 1 ? 1 : -1
    const latMag = MIN_LAT + (MAX_LAT - MIN_LAT) * (h1 / 4294967296)
    const lon0 = (h2 / 4294967296) * TAU - Math.PI
    const row0 = Math.round((Math.PI / 2 - sign * latMag) / (Math.PI / rows) - 0.5)
    const col0 = Math.floor(((lon0 + Math.PI) / TAU) * cols) % cols
    let bestRow = -1
    let bestCol = -1
    let bestD = Infinity
    for (let dr = -SITE_SEARCH; dr <= SITE_SEARCH; dr++) {
      const r = row0 + dr
      if (r < 0 || r >= rows) {
        continue
      }
      const absLat = Math.abs(latOfRow(r, rows))
      if (absLat < MIN_LAT || absLat > MAX_LAT) {
        continue
      }
      for (let dc = -SITE_SEARCH; dc <= SITE_SEARCH; dc++) {
        const c = (col0 + dc + cols) % cols
        const idx = r * cols + c
        if (terrain[idx] !== TERRAIN.deepWater && terrain[idx] !== TERRAIN.shallowWater) {
          continue
        }
        if (climate.temp[idx] <= SST_K) {
          continue
        }
        const d = dr * dr + dc * dc
        if (d < bestD) {
          bestD = d
          bestRow = r
          bestCol = c
        }
      }
    }
    if (bestRow < 0) {
      continue
    }
    const lat0 = latOfRow(bestRow, rows)
    const lon0Cell = lonOfCol(bestCol, cols)
    const latNow = Math.sign(lat0) * Math.min(MAX_POLEWARD, Math.abs(lat0) + POLEWARD_PER_DAY * age)
    const lonNow = lon0Cell + EAST_PER_DAY * age
    const strength = clamp01(Math.min(age / RISE_DAYS, (LIFE_DAYS - age) / DECAY_DAYS))
    cyclones[base] = bestRow
    cyclones[base + 1] = bestCol
    cyclones[base + 2] = lat0
    cyclones[base + 3] = lon0Cell
    cyclones[base + 4] = strength
    cyclones[base + 5] = 1
    cyclones[base + 6] = latNow
    cyclones[base + 7] = lonNow
  }
}

export function spawnedCyclones(surface: Surface, climate: Climate, gameTime: number, dayLen: number): Cyclone[] {
  fillCyclones(surface, climate, gameTime / dayLen)
  const out: Cyclone[] = []
  for (let k = 0; k < CYCLONE_SLOTS; k++) {
    const base = k * STRIDE
    if (cyclones[base + 5] === 0) {
      continue
    }
    out.push({
      row: cyclones[base],
      col: cyclones[base + 1],
      lat0: cyclones[base + 2],
      lon0: cyclones[base + 3],
      strength: cyclones[base + 4],
      lat: cyclones[base + 6],
      lon: cyclones[base + 7],
    })
  }
  return out
}

const clear = new Map<number, Float32Array>()

function clearGrid(n: number): Float32Array {
  let grid = clear.get(n)
  if (grid === undefined) {
    grid = new Float32Array(n)
    clear.set(n, grid)
  }
  return grid
}

export function cloudCover(surface: Surface, climate: Climate, gameTime: number, dayLen: number): Float32Array {
  return whole(cloudSlices(surface, climate, gameTime, dayLen, fields.get(climate)?.grid))
}

/* The same grid in slices, into `into` or a grid of its own, so one that is being drawn is never half new. */
export function* cloudSlices(surface: Surface, climate: Climate, gameTime: number, dayLen: number, into?: Float32Array): Slices<Float32Array> {
  if (climate.airless === true) {
    return clearGrid(surface.cols * surface.rows)
  }
  const days = gameTime / dayLen
  const bucket = Math.floor(days * TIME_BUCKETS_PER_DAY)
  const hit = fields.get(climate)
  if (hit !== undefined && hit.bucket === bucket) {
    return hit.grid
  }
  const grid = into ?? new Float32Array(surface.cols * surface.rows)
  const { cols, rows } = surface
  const noise = noiseFor(surface)
  fillCyclones(surface, climate, days)
  const storms = cyclones.slice()
  const morph = days * 0.04
  const veil = 1 - HEAT_CLOUD_CUT * (climate.heat ?? 0)
  for (let row = 0; row < rows; row++) {
    const lat = latOfRow(row, rows)
    const absDeg = Math.abs(lat) / DEG
    const drift = absDeg < 30 || absDeg >= 62 ? -1 : 1
    const lonShift = drift * DRIFT_TURNS_PER_DAY * TAU * days
    const cl = Math.cos(lat)
    for (let col = 0; col < cols; col++) {
      const i = row * cols + col
      const lon = lonOfCol(col, cols) + lonShift
      const px = cl * Math.cos(lon)
      const py = Math.sin(lat)
      const pz = cl * Math.sin(lon)
      const f = noise.fbm(px * CLOUD_FREQ + 1.3, py * CLOUD_FREQ, pz * CLOUD_FREQ + morph, 3)
      const precip = climate.precip[i]
      const threshold = CLOUD_THRESHOLD_BASE - CLOUD_THRESHOLD_WET * precip
      let cover = clamp01((f - threshold) / CLOUD_RAMP) * (0.2 + 0.8 * precip)
      for (let k = 0; k < CYCLONE_SLOTS; k++) {
        const base = k * STRIDE
        if (storms[base + 5] === 0) {
          continue
        }
        const latNow = storms[base + 6]
        const dlat = lat - latNow
        const dlon = wrapPi(lon - storms[base + 7]) * Math.cos(latNow)
        const r = Math.hypot(dlat, dlon) / CYCLONE_RADIUS
        if (r >= SPIRAL_REACH) {
          continue
        }
        const theta = Math.atan2(dlat, dlon)
        const spiral = 0.5 + 0.5 * Math.cos(2 * theta + 5 * r)
        const value = storms[base + 4] * Math.exp(-r * r) * (0.4 + 0.6 * spiral)
        if (value > cover) {
          cover = value
        }
      }
      grid[i] = clamp01(cover) * veil
    }
    if (row % ROWS_A_SLICE === ROWS_A_SLICE - 1) {
      yield
    }
  }
  fields.set(climate, { bucket, grid })
  return grid
}

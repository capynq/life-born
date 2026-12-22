import { cellHash, isWater, lifeFieldSlices, uniform, type LifeFields } from './lifePaint'
import { ValueNoise3 } from './noise'
import { whole, type Slices } from './slices'
import { TERRAIN } from './terrain'
import type { Surface } from './types'

/* The fixed, seeded patterns a civilisation's marks are cut from (LB-9 C6): every one depends on the world's seed only, so a settlement grows in place, a blackout or a scar falls on the same ground each time and two sessions agree. A cell's rank is its place in the order the pattern fills: marks that show at a cover show at every higher cover. */
const SALT_SETTLE = 0x3a91
const SALT_BLOB = 0x4b27
const SALT_PATCH = 0x5c63
const SALT_CORE = 0x6d1f
const SALT_SCAR = 0x7e55
const SALT_LIT = 0x8f03
const SALT_FLICK = 0x90b7
const SALT_REGION = 0xa1d9
const NOT_ELIGIBLE = 2
const REGION_RANK = 0.2
/* A world with less land than this carries its settlements on its shallow shelf too (an ocean world's civilisation is not invisible). */
const FLOATING_BELOW = 0.06
const CELLS_A_SLICE = 1024
const COAST_SCORE = [0, 1, 0.75, 0.5, 0.25]

export interface CivFields {
  /* The order the dry land (and, on a sea world, the shelf) fills with settlement; NOT_ELIGIBLE for water and lava. */
  rank: Float32Array
  /* The same order over every cell, for a civ under the ice. */
  blob: Float32Array
  core: Float32Array
  patch: Float32Array
  scar: Float32Array
  lit: Float32Array
  flick: Float32Array
  /* The angle from the centre of the one region an uprising flickers in. */
  region: Float32Array
  floating: boolean
  vein: Float32Array
}

const made = new WeakMap<Surface, CivFields>()

function isLandCell(code: number): boolean {
  return !isWater(code) && code !== TERRAIN.lava
}

function ranksAmong(values: Float32Array, eligible: Uint8Array): Float32Array {
  const { length } = values
  const bits = new Int32Array(Float32Array.from(values, (v) => v + 0).buffer)
  const keys = new Float64Array(length)
  let picked = 0
  for (let cell = 0; cell < length; cell++) {
    if (eligible[cell] === 1) {
      const at = bits[cell]
      keys[picked++] = (at < 0 ? -(at & 0x7fffffff) : at) * length + cell
    }
  }
  const out = new Float32Array(length).fill(NOT_ELIGIBLE)
  const order = keys.subarray(0, picked).sort()
  for (let k = 0; k < picked; k++) {
    out[order[k] - Math.floor(order[k] / length) * length] = (k + 0.5) / picked
  }
  return out
}

/* The angle of every cell from the centre of the region an uprising flickers in: a settled cell picked by the seed from the first fifth of the settlement order, so the region always falls on lit land. */
function* fillRegion(region: Float32Array, rank: Float32Array, cols: number, rows: number, seed: number): Slices<void> {
  const aim = REGION_RANK * cellHash(seed ^ SALT_REGION, 1)
  let centre = 0
  let nearest = Infinity
  for (let cell = 0; cell < rank.length; cell++) {
    const miss = Math.abs(rank[cell] - aim)
    if (rank[cell] < NOT_ELIGIBLE && miss < nearest) {
      nearest = miss
      centre = cell
    }
  }
  const unit = (cell: number): [number, number, number] => {
    const col = cell % cols
    const row = (cell - col) / cols
    const lon = -Math.PI + ((col + 0.5) * 2 * Math.PI) / cols
    const lat = Math.PI / 2 - ((row + 0.5) * Math.PI) / rows
    return [Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)]
  }
  const [cx, cy, cz] = unit(centre)
  for (let cell = 0; cell < region.length; cell++) {
    const [x, y, z] = unit(cell)
    region[cell] = Math.acos(Math.max(-1, Math.min(1, x * cx + y * cy + z * cz)))
    if (cell % (2 * CELLS_A_SLICE) === 2 * CELLS_A_SLICE - 1) {
      yield
    }
  }
}

export function civFieldsOf(surface: Surface): CivFields {
  return whole(civFieldSlices(surface))
}

export function* civFieldSlices(surface: Surface): Slices<CivFields> {
  const hit = made.get(surface)
  if (hit !== undefined) {
    return hit
  }
  const life: LifeFields = yield* lifeFieldSlices(surface)
  const { cols, rows, seed, terrain } = surface
  const n = cols * rows
  const settleNoise = new ValueNoise3(seed ^ SALT_SETTLE)
  const blobNoise = new ValueNoise3(seed ^ SALT_BLOB)
  const patchNoise = new ValueNoise3(seed ^ SALT_PATCH)
  const coreNoise = new ValueNoise3(seed ^ SALT_CORE)
  const scarNoise = new ValueNoise3(seed ^ SALT_SCAR)
  const settle = new Float32Array(n)
  const blob = new Float32Array(n)
  const patch = new Float32Array(n)
  const core = new Float32Array(n)
  const scar = new Float32Array(n)
  const lit = new Float32Array(n)
  const flick = new Float32Array(n)
  const region = new Float32Array(n)
  const land = new Uint8Array(n)
  let landCells = 0
  for (let cell = 0; cell < n; cell++) {
    if (isLandCell(terrain[cell])) {
      land[cell] = 1
      landCells++
    }
  }
  const floating = landCells < n * FLOATING_BELOW
  if (floating) {
    for (let cell = 0; cell < n; cell++) {
      if (terrain[cell] === TERRAIN.shallowWater) {
        land[cell] = 1
      }
    }
  }
  for (let cell = 0; cell < n; cell++) {
    const col = cell % cols
    const row = (cell - col) / cols
    const lon = -Math.PI + ((col + 0.5) * 2 * Math.PI) / cols
    const lat = Math.PI / 2 - ((row + 0.5) * Math.PI) / rows
    const x = Math.cos(lat) * Math.cos(lon)
    const y = Math.sin(lat)
    const z = Math.cos(lat) * Math.sin(lon)
    const noise = settleNoise.fbm(x * 3.2, y * 3.2, z * 3.2, 3)
    const coast = COAST_SCORE[life.dist[cell] <= 4 ? life.dist[cell] : 0] ?? 0
    const jitter = cellHash(seed ^ SALT_SETTLE, cell)
    const polar = Math.abs(lat) / (Math.PI / 2)
    settle[cell] = 0.55 * noise + 0.22 * coast + 0.12 * jitter + 0.22 * polar * polar
    blob[cell] = blobNoise.fbm(x * 2.4, y * 2.4, z * 2.4, 3) + 0.2 * jitter
    patch[cell] = patchNoise.fbm(x * 1.7, y * 1.7, z * 1.7, 2)
    core[cell] = coreNoise.fbm(x * 6.5, y * 6.5, z * 6.5, 2)
    scar[cell] = scarNoise.ridged(x * 2.6, y * 2.6, z * 2.6, 2)
    lit[cell] = cellHash(seed ^ SALT_LIT, cell)
    flick[cell] = cellHash(seed ^ SALT_FLICK, cell)
    if (cell % CELLS_A_SLICE === CELLS_A_SLICE - 1) {
      yield
    }
  }
  const rank = ranksAmong(settle, land)
  yield
  yield* fillRegion(region, rank, cols, rows, seed)
  yield
  const scarRank = uniform(scar)
  for (let cell = 0; cell < n; cell++) {
    scarRank[cell] = 1 - scarRank[cell]
  }
  yield
  const blobRank = uniform(blob)
  yield
  const coreRank = uniform(core)
  yield
  const patchRank = uniform(patch)
  yield
  const fields: CivFields = {
    rank,
    blob: blobRank,
    core: coreRank,
    patch: patchRank,
    scar: scarRank,
    lit,
    flick,
    region,
    floating,
    vein: life.vein,
  }
  made.set(surface, fields)
  return fields
}

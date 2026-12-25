import { seedReach } from '../systems/acts'
import { BIOME, BIOME_SHADE_BASE, LIFE_SHADE } from './biomes'
import { sownCodeOf } from './lifeGate'
import { noteLifeRung } from './markedLand'
import { ValueNoise3 } from './noise'
import { whole, type Slices } from './slices'
import { TERRAIN } from './terrain'
import { MAP_COLS, MAP_ROWS, type Climate, type Surface } from './types'

/* How a world's life shows on its globe (LB-117). The rung the world's life has reached sets how much of a fixed, seeded pattern is painted over the map: a surface world gets a mat along its shores from the first rung, a bloom in its water from photosynthesis, and a reef on its shelf from many cells; a world under an ice shell gets a faint tint and a net of glowing cracks that grow with the rungs it can climb. Rung 6 and up add nothing on land here: the vegetation is the biome paint. The pattern depends on the world's seed only, so a world grows its marks in place and two sessions agree. */
const SALT_SHORE = 0x5e0a
const SALT_BLOOM = 0x6b1c
const SALT_VEIN = 0x7c2e
const SALT_JITTER = 0x1d3f
const FIELD_BINS = 512
const SHORE_REACH = 2
const SHELF_REACH = 3
const SEARCH_REACH = 4
const NO_DIST = 255
const CELLS_A_SLICE = 1024

/* Per rung (0 to 7): the share of shore cells carrying the mat, and the share of water carrying the bloom. */
const SHORE_COVER = [0, 0.7, 0.78, 0.84, 0.9, 0.94, 0.94, 0.94]
const BLOOM_COVER = [0, 0, 0.1, 0.16, 0.22, 0.27, 0.31, 0.35]
const LAND_MAT_TOP = 5
const REEF_RUNG = 5
const DENSE_RUNG = 4
const DEEP_BLOOM_SHARE = 0.55
const REEF_SHARE = 0.65
/* Per rung: how much of the under-ice pattern shows (the rungs an ice world can reach are 1, 4, 5 and 7). */
const ICE_STRENGTH = [0, 0.3, 0.36, 0.42, 0.56, 0.7, 0.85, 1]
const VEIN_BASE = 0.015
const VEIN_GROWTH = 0.11
const VEIN_FAINT = 0.5
const VEIN_FAINT_SHARE = 0.55
const GLOW_AT = 0.5
const GLOW_SHARE = 0.45
const TINT_SHARE = 0.4
const TINT_DITHER = 0.5

const SURFACE_KINDS = new Set(['temperate', 'ocean'])

export interface LifeFields {
  dist: Uint8Array
  shore: Float32Array
  bloom: Float32Array
  vein: Float32Array
  jitter: Float32Array
}

const fields = new WeakMap<Surface, LifeFields>()
const painted = new WeakMap<Climate, Map<number, Climate>>()

export function isWater(code: number): boolean {
  return code === TERRAIN.deepWater || code === TERRAIN.shallowWater
}

/* A field turned into ranks, so that "the cells below 0.3" is exactly 30% of the map whatever the noise did. */
export function uniform(values: Float32Array): Float32Array {
  let lo = Infinity
  let hi = -Infinity
  for (let i = 0; i < values.length; i++) {
    lo = Math.min(lo, values[i])
    hi = Math.max(hi, values[i])
  }
  const scale = (FIELD_BINS - 1) / Math.max(1e-9, hi - lo)
  const cdf = new Float32Array(FIELD_BINS)
  for (let i = 0; i < values.length; i++) {
    cdf[Math.floor((values[i] - lo) * scale)]++
  }
  let run = 0
  for (let b = 0; b < FIELD_BINS; b++) {
    run += cdf[b]
    cdf[b] = (run - 0.5 * cdf[b]) / values.length
  }
  const out = new Float32Array(values.length)
  for (let i = 0; i < values.length; i++) {
    out[i] = cdf[Math.floor((values[i] - lo) * scale)]
  }
  return out
}

export function cellHash(seed: number, cell: number): number {
  let h = Math.imul(seed ^ Math.imul(cell + 1, 0x9e3779b1), 0x85ebca6b)
  h ^= h >>> 15
  h = Math.imul(h, 0xc2b2ae35)
  h ^= h >>> 13
  return (h >>> 0) / 4294967296
}

/* The distance of each cell to the nearest cell of the other medium (water to land, land to water), up to SEARCH_REACH, by a breadth-first pass over the eight neighbours. */
function* distances(surface: Surface): Slices<Uint8Array> {
  const { cols, rows, terrain } = surface
  const n = cols * rows
  const dist = new Uint8Array(n).fill(NO_DIST)
  const queue = new Int32Array(n)
  let tail = 0
  const neighbour = (cell: number, k: number): number => {
    const col = cell % cols
    const row = (cell - col) / cols
    const dc = (k % 3) - 1
    const dr = Math.floor(k / 3) - 1
    const r = row + dr
    if (r < 0 || r >= rows) {
      return -1
    }
    return r * cols + ((col + dc + cols) % cols)
  }
  for (let cell = 0; cell < n; cell++) {
    for (let k = 0; k < 9; k++) {
      const other = k === 4 ? -1 : neighbour(cell, k)
      if (other >= 0 && isWater(terrain[other]) !== isWater(terrain[cell])) {
        dist[cell] = 1
        queue[tail++] = cell
        break
      }
    }
    if (cell % CELLS_A_SLICE === CELLS_A_SLICE - 1) {
      yield
    }
  }
  for (let head = 0; head < tail; head++) {
    const cell = queue[head]
    if (dist[cell] >= SEARCH_REACH) {
      continue
    }
    for (let k = 0; k < 9; k++) {
      const other = k === 4 ? -1 : neighbour(cell, k)
      if (other >= 0 && dist[other] === NO_DIST && isWater(terrain[other]) === isWater(terrain[cell])) {
        dist[other] = dist[cell] + 1
        queue[tail++] = other
      }
    }
    if (head % CELLS_A_SLICE === CELLS_A_SLICE - 1) {
      yield
    }
  }
  return dist
}

export function fieldsOf(surface: Surface): LifeFields {
  return whole(lifeFieldSlices(surface))
}

export function* lifeFieldSlices(surface: Surface): Slices<LifeFields> {
  const hit = fields.get(surface)
  if (hit !== undefined) {
    return hit
  }
  const { cols, rows, seed } = surface
  const n = cols * rows
  const shoreNoise = new ValueNoise3(seed ^ SALT_SHORE)
  const bloomNoise = new ValueNoise3(seed ^ SALT_BLOOM)
  const veinNoise = new ValueNoise3(seed ^ SALT_VEIN)
  const shore = new Float32Array(n)
  const bloom = new Float32Array(n)
  const vein = new Float32Array(n)
  const jitter = new Float32Array(n)
  yield
  for (let cell = 0; cell < n; cell++) {
    const col = cell % cols
    const row = (cell - col) / cols
    const lon = -Math.PI + ((col + 0.5) * 2 * Math.PI) / cols
    const lat = Math.PI / 2 - ((row + 0.5) * Math.PI) / rows
    const x = Math.cos(lat) * Math.cos(lon)
    const y = Math.sin(lat)
    const z = Math.cos(lat) * Math.sin(lon)
    jitter[cell] = cellHash(seed ^ SALT_JITTER, cell)
    shore[cell] = shoreNoise.fbm(x * 5, y * 5, z * 5, 3)
    bloom[cell] = bloomNoise.fbm(x * 2.6, y * 2.6, z * 2.6, 3)
    vein[cell] = veinNoise.ridged(x * 2.2, y * 2.2, z * 2.2, 2)
    if (cell % CELLS_A_SLICE === CELLS_A_SLICE - 1) {
      yield
    }
  }
  const shoreRank = uniform(shore)
  for (let cell = 0; cell < n; cell++) {
    shoreRank[cell] = 0.65 * shoreRank[cell] + 0.35 * jitter[cell]
  }
  yield
  const veinRank = uniform(vein)
  for (let cell = 0; cell < n; cell++) {
    veinRank[cell] = 1 - veinRank[cell]
  }
  yield
  const dist = yield* distances(surface)
  yield
  const shoreShare = uniform(shoreRank)
  yield
  const made = { dist, shore: shoreShare, bloom: uniform(bloom), vein: veinRank, jitter }
  fields.set(surface, made)
  return made
}

function paintSurfaceWorld(base: Climate, f: LifeFields, rung: number): Uint8Array {
  const shade = Uint8Array.from(base.shade)
  const shoreCover = SHORE_COVER[rung]
  const bloomCover = BLOOM_COVER[rung]
  const landMat = rung <= LAND_MAT_TOP
  for (let cell = 0; cell < shade.length; cell++) {
    const was = shade[cell]
    const d = f.dist[cell]
    if (isWater(was)) {
      if (d <= SHORE_REACH && f.shore[cell] < shoreCover) {
        shade[cell] = LIFE_SHADE.shoreWater
      }
      const reach = was === TERRAIN.shallowWater ? 1 : DEEP_BLOOM_SHARE
      const u = f.bloom[cell] / reach
      if (bloomCover > 0 && u < bloomCover && shade[cell] === was) {
        shade[cell] = rung >= DENSE_RUNG && u < bloomCover * 0.35 ? LIFE_SHADE.bloomDense : u < bloomCover * 0.7 ? LIFE_SHADE.bloom : LIFE_SHADE.bloomThin
      }
      if (rung >= REEF_RUNG && was === TERRAIN.shallowWater && d <= SHELF_REACH && f.jitter[cell] < REEF_SHARE) {
        shade[cell] = LIFE_SHADE.reef
      }
    } else if (landMat && d <= SHORE_REACH && isDryLand(was) && f.shore[cell] < (d === 1 ? shoreCover : shoreCover * 0.5)) {
      shade[cell] = LIFE_SHADE.shoreLand
    }
  }
  return shade
}

export function isDryLand(code: number): boolean {
  if (code < BIOME_SHADE_BASE) {
    return code !== TERRAIN.lava && code !== TERRAIN.snow && code !== TERRAIN.ice
  }
  const biome = code - BIOME_SHADE_BASE
  return biome !== BIOME.iceSheet && biome !== BIOME.seaIce && biome !== BIOME.alpine && biome <= BIOME.bareRock
}

function paintIceWorld(base: Climate, f: LifeFields, rung: number): Uint8Array {
  const shade = Uint8Array.from(base.shade)
  const k = ICE_STRENGTH[rung]
  const width = VEIN_BASE + VEIN_GROWTH * k
  for (let cell = 0; cell < shade.length; cell++) {
    const v = f.vein[cell]
    if (v < width) {
      if (k < VEIN_FAINT && f.jitter[cell] > VEIN_FAINT_SHARE) {
        continue
      }
      shade[cell] = k >= GLOW_AT && v < width * GLOW_SHARE ? LIFE_SHADE.iceGlow : LIFE_SHADE.iceVein
    } else if (f.bloom[cell] < k * TINT_SHARE && f.jitter[cell] < TINT_DITHER) {
      shade[cell] = LIFE_SHADE.iceTint
    }
  }
  return shade
}

function dirOf(cell: number, cols: number, rows: number): readonly [number, number, number] {
  const col = cell % cols
  const lon = ((col + 0.5) / cols) * 2 * Math.PI
  const lat = Math.PI / 2 - (((cell - col) / cols + 0.5) / rows) * Math.PI
  return [Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)]
}

/* A map painted with life, bare again wherever life sown at a cell has not come yet. */
function shadeWithin(painted: Uint8Array, bare: Uint8Array, cols: number, sown: number, rung: number): Uint8Array {
  const reach = seedReach(rung)
  if (reach >= Math.PI) {
    return painted
  }
  const [x, y, z] = dirOf(sown, MAP_COLS, MAP_ROWS)
  const least = Math.cos(reach)
  return painted.map((code, cell) => {
    const [u, v, w] = dirOf(cell, cols, painted.length / cols)
    return x * u + y * v + z * w >= least ? code : bare[cell]
  })
}

function kindOf(surface: Surface): string {
  return surface.kind ?? surface.cls
}

/* Whether life at this rung shows on this world. */
export function paintsLife(surface: Surface, rung: number | undefined): boolean {
  const kind = kindOf(surface)
  return rung !== undefined && rung >= 1 && (kind === 'icy-ocean' || SURFACE_KINDS.has(kind))
}

/* The climate with the life of its world painted on: `rung` is the world's life (0 or none for no paint). The marks depend on the world's seed and the rung, and the result is cached per base climate and rung, so a frame costs nothing. Life `sown` at a cell is painted only as far round it as it has come. */
export function lifeClimate(base: Climate, surface: Surface, rung: number | undefined, sown?: number): Climate {
  if (rung === undefined || !paintsLife(surface, rung)) {
    return base
  }
  const ice = kindOf(surface) === 'icy-ocean'
  const level = Math.min(7, Math.floor(rung))
  let mine = painted.get(base)
  if (mine === undefined) {
    mine = new Map()
    painted.set(base, mine)
  }
  const key = sownCodeOf(sown) * 8 + level
  let hit = mine.get(key)
  if (hit === undefined) {
    const f = fieldsOf(surface)
    const shade = ice ? paintIceWorld(base, f, level) : paintSurfaceWorld(base, f, level)
    hit = { ...base, shade: sown === undefined ? shade : shadeWithin(shade, base.shade, surface.cols, sown, level) }
    noteLifeRung(hit.shade, level)
    mine.set(key, hit)
  }
  return hit
}

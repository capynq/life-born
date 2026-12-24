import { hash32 } from '../sim/rng'
import { BODY_TABLE, GAS, GAS_DEEP, GAS_KNOT, GAS_KNOT_BLUE, GAS_OLD, GAS_YOUNG, TABLE_ROWS, WISP } from './galaxyBody.constants'
import { EXTENT } from './galaxyForm.constants'
import { mix, smooth, type GalaxySpec } from './galaxyShape'
import { CELL, type GalaxySprite } from './galaxySprite'

/* The numbers of one cell of a table: the colour of the light that turns with the galaxy, and the light that does not. */
export const BODY_CELL = 4

/* A galaxy's sprite boiled down for its body: the colour of its gas, smooth enough to be read between cells. `ball` is the colour of the light that does not turn. */
export interface BodyTable {
  cells: Float32Array
  ball: readonly number[]
  /* How far from the middle the light that does not turn goes, in cells. */
  ballReach: number
  /* The most light there is in each block of PEAK cells each way, so that dark ground is passed over at once. */
  peaks: Float32Array
}

export const PEAK = 8
export const PEAKS = Math.ceil(BODY_TABLE / PEAK)

/* What a galaxy whose body has not been made yet is read from: nothing. */
export const NO_TABLE: BodyTable = { cells: new Float32Array(BODY_TABLE * BODY_TABLE * BODY_CELL), ball: GAS_OLD, ballReach: 0, peaks: new Float32Array(PEAKS * PEAKS) }

interface Making {
  table: BodyTable
  row: number
}

const tables = new WeakMap<GalaxySprite, Making>()

/* The table of a sprite, made TABLE_ROWS rows a call: null until it is whole. */
export function bodyTableOf(sprite: GalaxySprite, spec: GalaxySpec): BodyTable | null {
  let making = tables.get(sprite)
  if (making === undefined) {
    making = { table: { cells: new Float32Array(BODY_TABLE * BODY_TABLE * BODY_CELL), ball: spec.shape.old === 1 ? GAS_DEEP : GAS_OLD, ballReach: 0, peaks: NO_TABLE.peaks }, row: 0 }
    tables.set(sprite, making)
  }
  const { table } = making
  if (making.row < BODY_TABLE) {
    const to = Math.min(BODY_TABLE, making.row + TABLE_ROWS)
    boil(sprite, table, making.row, to)
    making.row = to
    if (to === BODY_TABLE) {
      softenArms(table.cells)
      table.ballReach = ballReachOf(table.cells)
      table.peaks = peaksOf(table.cells)
    }
  }
  return tableMade(sprite) ? table : null
}

export const tableMade = (sprite: GalaxySprite): boolean => tables.get(sprite)?.row === BODY_TABLE

function boil(sprite: GalaxySprite, table: BodyTable, begin: number, end: number): void {
  const { n, cells: from } = sprite
  const { cells, ball: warm } = table
  const edge = (i: number): number => Math.floor((i * n) / BODY_TABLE)
  for (let y = begin; y < end; y++) {
    for (let x = 0; x < BODY_TABLE; x++) {
      let old = 0
      let young = 0
      let still = 0
      let pink = 0
      let blue = 0
      let count = 0
      for (let j = edge(y); j < Math.max(edge(y) + 1, edge(y + 1)); j++) {
        for (let i = edge(x); i < Math.max(edge(x) + 1, edge(x + 1)); i++) {
          const o = (j * n + i) * CELL
          const keep = 1 - Math.min(0.88, from[o + 2])
          old += from[o] * keep
          young += from[o + 1] * keep
          still += from[o + 4]
          pink += Math.max(0, -from[o + 3])
          blue += Math.max(0, from[o + 3])
          count++
        }
      }
      const o = (y * BODY_TABLE + x) * BODY_CELL
      const a = GAS.old * Math.pow(old / count, GAS.power)
      const b = GAS.young * Math.pow(young / count, GAS.power)
      for (let k = 0; k < 3; k++) {
        cells[o + k] = warm[k] * a + GAS_YOUNG[k] * b + (GAS.knot * (GAS_KNOT[k] * pink + GAS_KNOT_BLUE[k] * blue)) / count
      }
      cells[o + 3] = GAS.still * Math.pow(still / count, GAS.power)
    }
  }
}

function ballReachOf(cells: Float32Array): number {
  let reach = 0
  for (let i = 0; i < BODY_TABLE * BODY_TABLE; i++) {
    if (cells[i * BODY_CELL + 3] > 0) {
      reach = Math.max(reach, Math.hypot((i % BODY_TABLE) + 0.5 - BODY_TABLE / 2, Math.floor(i / BODY_TABLE) + 0.5 - BODY_TABLE / 2) + Math.SQRT2)
    }
  }
  return reach
}

/* A block also counts the first cells of the next, which a place at its edge is read from. */
function peaksOf(cells: Float32Array): Float32Array {
  const out = new Float32Array(PEAKS * PEAKS)
  for (let q = 0; q < PEAKS; q++) {
    for (let p = 0; p < PEAKS; p++) {
      let turning = 0
      let still = 0
      for (let y = q * PEAK; y <= Math.min(BODY_TABLE - 1, (q + 1) * PEAK); y++) {
        for (let x = p * PEAK; x <= Math.min(BODY_TABLE - 1, (p + 1) * PEAK); x++) {
          const o = (y * BODY_TABLE + x) * BODY_CELL
          turning = Math.max(turning, cells[o], cells[o + 2])
          still = Math.max(still, cells[o + 3])
        }
      }
      out[q * PEAKS + p] = turning + still
    }
  }
  return out
}

/* Draws the light that turns towards what is usual at its distance from the middle. */
function softenArms(cells: Float32Array): void {
  const rings = new Float64Array(BODY_TABLE * BODY_CELL)
  const ringOf = (x: number, y: number): number => Math.floor(Math.hypot(x + 0.5 - BODY_TABLE / 2, y + 0.5 - BODY_TABLE / 2))
  const each = (visit: (o: number, ring: number) => void): void => {
    for (let y = 0; y < BODY_TABLE; y++) {
      for (let x = 0; x < BODY_TABLE; x++) {
        visit((y * BODY_TABLE + x) * BODY_CELL, ringOf(x, y) * BODY_CELL)
      }
    }
  }
  each((o, ring) => {
    for (let k = 0; k < 3; k++) {
      rings[ring + k] += cells[o + k]
    }
    rings[ring + 3]++
  })
  each((o, ring) => {
    for (let k = 0; k < 3; k++) {
      cells[o + k] = mix(rings[ring + k] / rings[ring + 3], cells[o + k], GAS.arms)
    }
  })
}

/* One light of a table at (x, y) in cells, read between them; nothing outside. */
export function readTable(cells: Float32Array, x: number, y: number, k: number): number {
  const fx = x - 0.5
  const fy = y - 0.5
  const x0 = Math.floor(fx)
  const y0 = Math.floor(fy)
  if (x0 < 0 || y0 < 0 || x0 >= BODY_TABLE - 1 || y0 >= BODY_TABLE - 1) {
    return 0
  }
  const u = fx - x0
  const v = fy - y0
  const o = (y0 * BODY_TABLE + x0) * BODY_CELL + k
  const down = BODY_TABLE * BODY_CELL
  const top = cells[o] + (cells[o + BODY_CELL] - cells[o]) * u
  const low = cells[o + down] + (cells[o + down + BODY_CELL] - cells[o + down]) * u
  return top + (low - top) * v
}

/* The three lights that turn at (x, y), put into `out`. */
export function readColour(cells: Float32Array, x: number, y: number, out: Float32Array): void {
  const fx = x - 0.5
  const fy = y - 0.5
  const x0 = Math.floor(fx)
  const y0 = Math.floor(fy)
  if (x0 < 0 || y0 < 0 || x0 >= BODY_TABLE - 1 || y0 >= BODY_TABLE - 1) {
    out[0] = out[1] = out[2] = 0
    return
  }
  const u = fx - x0
  const v = fy - y0
  const right = u * (1 - v)
  const down = (1 - u) * v
  const both = u * v
  const here = 1 - u - down
  const o = (y0 * BODY_TABLE + x0) * BODY_CELL
  const p = o + BODY_TABLE * BODY_CELL
  out[0] = cells[o] * here + cells[o + 4] * right + cells[p] * down + cells[p + 4] * both
  out[1] = cells[o + 1] * here + cells[o + 5] * right + cells[p + 1] * down + cells[p + 5] * both
  out[2] = cells[o + 2] * here + cells[o + 6] * right + cells[p + 2] * down + cells[p + 6] * both
}

/* Cells of a table in one radius of the galaxy. */
export const TABLE_SCALE = BODY_TABLE / (2 * EXTENT)

/* Soft noise on a grid of `knots` cells a tile, joined at the tile's edges. */
function tileNoise(x: number, y: number, knots: number, salt: number): number {
  const i = Math.floor(x)
  const j = Math.floor(y)
  const wrap = (v: number): number => ((v % knots) + knots) % knots
  const at = (di: number, dj: number): number => hash32(salt, wrap(j + dj) * knots + wrap(i + di)) / 4294967296
  const ease = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10)
  const u = ease(x - i)
  const v = ease(y - j)
  const top = at(0, 0) + (at(1, 0) - at(0, 0)) * u
  return top + (at(0, 1) + (at(1, 1) - at(0, 1)) * u - top) * v
}

function cloudNoise(x: number, y: number, salt: number): number {
  let sum = 0
  let all = 0
  for (let o = 0; o < WISP.octaves; o++) {
    const share = 0.55 ** o
    const knots = WISP.knots * 2 ** o
    sum += share * tileNoise((x * knots) / WISP.size, (y * knots) / WISP.size, knots, salt + o)
    all += share
  }
  return sum / all
}

const wisps = new Float32Array(WISP.size * WISP.size)
let wispRow = 0

/* Makes some more rows of the tile of clouds, which all galaxies share; whether it is whole. */
export function stepWisps(rows: number): boolean {
  const { size, warp, dark, range, low, high } = WISP
  const end = Math.min(size, wispRow + rows)
  for (; wispRow < end; wispRow++) {
    for (let x = 0; x < size; x++) {
      const u = x + warp * 2 * (cloudNoise(x, wispRow, 71) - 0.5) * 2
      const v = wispRow + warp * 2 * (cloudNoise(x, wispRow, 83) - 0.5) * 2
      wisps[wispRow * size + x] = mix(low, high, smooth(dark, dark + range, cloudNoise(u, v, 97)))
    }
  }
  return wispRow === size
}

/* The clouds at a place of the tile, whose side is 1: how much of the light is let through there, about 1 on the whole. */
export function wispAt(x: number, y: number): number {
  const { size } = WISP
  if (wispRow < size) {
    stepWisps(size)
  }
  const mask = size - 1
  const fx = x * size
  const fy = y * size
  const x0 = Math.floor(fx)
  const y0 = Math.floor(fy)
  const u = fx - x0
  const v = fy - y0
  const row = (y0 & mask) * size
  const next = ((y0 + 1) & mask) * size
  const a = x0 & mask
  const b = (x0 + 1) & mask
  const top = wisps[row + a] * (1 - u) + wisps[row + b] * u
  const low = wisps[next + a] * (1 - u) + wisps[next + b] * u
  return top + (low - top) * v
}

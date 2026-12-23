import { hash32 } from '../sim/rng'
import { smoothstep } from './bangFx'
import { CELLS, OFFSET_SALT, THREADS, TILE, TILE_CELLS, TILE_ROWS } from './deathDetail.constants'
import { noise3 } from './deathNoise'

const TEXELS = TILE / TILE_CELLS
const FULL = 255

/* One tile of threads that repeats without a seam, made once in slices; every octave of detail is this tile at its own scale and place. */
const tile = new Uint8Array(TILE * TILE)
let rows = 0

function paintTileRow(row: number): void {
  const y = row / TEXELS
  for (let i = 0; i < TILE; i++) {
    const x = i / TEXELS
    const bend = (noise3(x, y, THREADS.bendAt.z, THREADS.bendAt.seed) - 0.5) * THREADS.bend
    const crest = 1 - Math.abs(2 * noise3(x + bend, y - bend, THREADS.firstAt.z, THREADS.firstAt.seed) - 1)
    const second = 1 - Math.abs(2 * noise3(x * 2 - bend, y * 2 + bend, THREADS.secondAt.z, THREADS.secondAt.seed) - 1)
    tile[row * TILE + i] = Math.round(FULL * Math.min(1, Math.pow(crest, THREADS.power) * (1 - THREADS.second) + Math.pow(second, THREADS.power) * THREADS.second))
  }
}

/* A frame's share of the tile; true once it is whole. */
export function stepDetailTile(count: number = TILE_ROWS): boolean {
  for (const until = Math.min(TILE, rows + count); rows < until; rows++) {
    paintTileRow(rows)
  }
  return rows === TILE
}

export function detailTile(): Uint8Array | null {
  return rows === TILE ? tile : null
}

/* One octave as it is read: tile texels per screen pixel, where the cloud's centre lies on the tile, and its share of the sum. */
export interface Octave {
  step: number
  atX: number
  atY: number
  weight: number
}

/* The octaves whose cells show between these sizes on the screen at a radius. Each is fixed to the cloud and grows with it, coming in fine and going when it is wide. */
export function octavesAt(radius: number, cells: readonly [number, number, number, number], seed: number): Octave[] {
  const found: Octave[] = []
  let sum = 0
  const first = Math.max(0, Math.floor(Math.log2(radius / (CELLS * cells[3]))))
  for (let m = first; radius / (CELLS * 2 ** m) > cells[0]; m++) {
    const cellPx = radius / (CELLS * 2 ** m)
    const weight = smoothstep(0, 1, Math.log2(cellPx / cells[0]) / Math.log2(cells[1] / cells[0])) * (1 - smoothstep(0, 1, Math.log2(cellPx / cells[2]) / Math.log2(cells[3] / cells[2])))
    if (weight <= 0) {
      continue
    }
    const at = hash32(seed + m, OFFSET_SALT)
    found.push({ step: TEXELS / cellPx, atX: at % TILE, atY: (at >>> 12) % TILE, weight })
    sum += weight
  }
  for (const o of found) {
    o.weight /= sum
  }
  return found
}

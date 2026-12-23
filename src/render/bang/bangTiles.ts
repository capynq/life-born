import { hash32 } from '../../sim/rng'
import { BOIL, FIELD_TILE, FINE, SMOOTH, THREAD_TILE, TILE_SEEDS } from './bangTiles.constants'
import { eased, sloped, wrapped } from './tileNoise'
import { WispBake } from './wispBake'

/* The plasma's patterns, each a tile that repeats without a seam, made once in slices before the bang. */

function smoothAt(x: number, y: number): number {
  let sum = 0
  let gain = 1
  let cells: number = SMOOTH.cells
  for (let k = 0; k < SMOOTH.octaves; k++) {
    sum += gain * sloped(x * cells + SMOOTH.apart * k, y * cells + SMOOTH.apart * k, cells, TILE_SEEDS.smooth + k)
    gain *= SMOOTH.gain
    cells *= 2
  }
  return sum
}

/* Distance to the nearest and second nearest of a jittered lattice that repeats. */
function boilAt(x: number, y: number): number {
  const n = BOIL.cells
  const bx = (wrapped(x * BOIL.bendCells, y * BOIL.bendCells, BOIL.bendCells, TILE_SEEDS.bendX) - 0.5) * BOIL.bend
  const by = (wrapped(x * BOIL.bendCells, y * BOIL.bendCells, BOIL.bendCells, TILE_SEEDS.bendY) - 0.5) * BOIL.bend
  const px = x * n + bx
  const py = y * n + by
  const ix = Math.floor(px)
  const iy = Math.floor(py)
  let best = 9
  let second = 9
  let own = 0
  for (let j = iy - 1; j <= iy + 1; j++) {
    for (let i = ix - 1; i <= ix + 1; i++) {
      const h = hash32(TILE_SEEDS.boil + (((j % n) + n) % n) * n, ((i % n) + n) % n)
      const dx = i + (h & 1023) / 1024 - px
      const dy = j + ((h >>> 10) & 1023) / 1024 - py
      const d = dx * dx + dy * dy
      if (d < best) {
        second = best
        best = d
        own = (h >>> 20) / 4096
      } else if (d < second) {
        second = d
      }
    }
  }
  const open = Math.min(1, (Math.sqrt(second) - Math.sqrt(best)) / BOIL.lane)
  const billow = Math.abs(2 * wrapped(x * BOIL.billowCells, y * BOIL.billowCells, BOIL.billowCells, TILE_SEEDS.billow) - 1)
  return eased(open) * (0.55 + 0.6 * own) - 0.35 * Math.sqrt(best) + BOIL.billow * (0.5 - billow)
}

function fineAt(x: number, y: number): number {
  const bx = (wrapped(x * FINE.bendCells, y * FINE.bendCells, FINE.bendCells, TILE_SEEDS.fineX) - 0.5) * FINE.bend
  const by = (wrapped(x * FINE.bendCells, y * FINE.bendCells, FINE.bendCells, TILE_SEEDS.fineY) - 0.5) * FINE.bend
  const n = FINE.cells
  const crest = 1 - Math.abs(2 * wrapped(x * n + bx, y * n + by, n, TILE_SEEDS.fine) - 1)
  const second = 1 - Math.abs(2 * wrapped(x * 2 * n - by, y * 2 * n + bx, 2 * n, TILE_SEEDS.fineTwo) - 1)
  return Math.pow(crest, FINE.power) * (1 - FINE.second) + Math.pow(second, FINE.power) * FINE.second
}

/* Mean 0 and spread 1, so a pattern's weight means the same for each. */
function evened(values: Float32Array): void {
  let sum = 0
  for (const v of values) {
    sum += v
  }
  const mean = sum / values.length
  let square = 0
  for (const v of values) {
    square += (v - mean) ** 2
  }
  const by = 1 / Math.sqrt(square / values.length)
  for (let i = 0; i < values.length; i++) {
    values[i] = (values[i] - mean) * by
  }
}

export interface BangTiles {
  smooth: Float32Array
  boil: Float32Array
  /* 0 to 255. */
  fine: Uint8Array
  wisps: Uint8Array
  /* The wisps' mean, 0 to 255. */
  wispMean: number
}

/* Rows in the order they are needed: the smooth field, which is all the waiting point reads, then the boiling one, the threads and the wisps. */
const BOIL_AT = FIELD_TILE
const THREADS_AT = BOIL_AT + FIELD_TILE
const WISPS_AT = THREADS_AT + THREAD_TILE

export class BangTileBake {
  private readonly wisp = new WispBake()
  private readonly tiles: BangTiles = {
    smooth: new Float32Array(FIELD_TILE * FIELD_TILE),
    boil: new Float32Array(FIELD_TILE * FIELD_TILE),
    fine: new Uint8Array(THREAD_TILE * THREAD_TILE),
    wisps: this.wisp.out,
    wispMean: 0,
  }
  private row = 0

  get whole(): boolean {
    return this.row === WISPS_AT + THREAD_TILE
  }

  /* The smooth field once it is made. */
  get smooth(): Float32Array | null {
    return this.row >= BOIL_AT ? this.tiles.smooth : null
  }

  /* Rows until `budgetMs` is spent, one at the least; true once all is made. */
  step(budgetMs: number = Number.POSITIVE_INFINITY): boolean {
    const until = performance.now() + budgetMs
    while (!this.whole) {
      this.bakeRow(this.row++)
      if (performance.now() >= until) {
        break
      }
    }
    return this.whole
  }

  /* The tiles, whatever is left of them made now. */
  get(): BangTiles {
    this.step()
    return this.tiles
  }

  private bakeRow(row: number): void {
    if (row < BOIL_AT) {
      this.fieldRow(this.tiles.smooth, smoothAt, row)
    } else if (row < THREADS_AT) {
      this.fieldRow(this.tiles.boil, boilAt, row - BOIL_AT)
    } else if (row < WISPS_AT) {
      this.threadRow(row - THREADS_AT)
    } else {
      this.wispRow(row - WISPS_AT)
    }
  }

  private fieldRow(tile: Float32Array, at: (x: number, y: number) => number, row: number): void {
    for (let i = 0; i < FIELD_TILE; i++) {
      tile[row * FIELD_TILE + i] = at(i / FIELD_TILE, row / FIELD_TILE)
    }
    if (row === FIELD_TILE - 1) {
      evened(tile)
    }
  }

  private threadRow(row: number): void {
    this.wisp.prepare(row)
    for (let i = 0; i < THREAD_TILE; i++) {
      this.tiles.fine[row * THREAD_TILE + i] = Math.round(255 * fineAt(i / THREAD_TILE, row / THREAD_TILE))
    }
  }

  private wispRow(row: number): void {
    this.wisp.draw(row)
    if (row === THREAD_TILE - 1) {
      this.wisp.finish()
      this.tiles.wispMean = this.wisp.mean
    }
  }
}

export const bangTiles = new BangTileBake()

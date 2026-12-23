import { FIELD_TILE } from './bangTiles.constants'

const MASK = FIELD_TILE - 1

/* A repeating tile read smoothly at a place given in tiles. */
export function read(tile: Float32Array, u: number, v: number): number {
  const x = u * FIELD_TILE
  const y = v * FIELD_TILE
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = x - ix
  const fy = y - iy
  const x0 = ix & MASK
  const x1 = (ix + 1) & MASK
  const y0 = (iy & MASK) * FIELD_TILE
  const y1 = ((iy + 1) & MASK) * FIELD_TILE
  const top = tile[y0 + x0] + (tile[y0 + x1] - tile[y0 + x0]) * fx
  const low = tile[y1 + x0] + (tile[y1 + x1] - tile[y1 + x0]) * fx
  return top + (low - top) * fy
}

import { hash32 } from '../../sim/rng'

const UNIT = 1 / 4294967296
export const eased = (t: number): number => t * t * (3 - 2 * t)

/* Smooth noise in 0 to 1 whose lattice repeats every `cells`. */
export function wrapped(x: number, y: number, cells: number, seed: number): number {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const u = eased(x - ix)
  const v = eased(y - iy)
  const x0 = ((ix % cells) + cells) % cells
  const y0 = ((iy % cells) + cells) % cells
  const x1 = (x0 + 1) % cells
  const y1 = (y0 + 1) % cells
  const at = (i: number, j: number): number => hash32(seed + j * cells, i) * UNIT
  const top = at(x0, y0) + (at(x1, y0) - at(x0, y0)) * u
  const low = at(x0, y1) + (at(x1, y1) - at(x0, y1)) * u
  return top + (low - top) * v
}

/* Noise of random slopes round 0 on a lattice that repeats every `cells`; its bend is even across the lattice's lines. */
export function sloped(x: number, y: number, cells: number, seed: number): number {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = x - ix
  const fy = y - iy
  const fade = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10)
  const corner = (i: number, j: number): number => {
    const turn = hash32(seed + (((iy + j) % cells) + cells) % cells * cells, (((ix + i) % cells) + cells) % cells) * UNIT * Math.PI * 2
    return Math.cos(turn) * (fx - i) + Math.sin(turn) * (fy - j)
  }
  const u = fade(fx)
  const top = corner(0, 0) + (corner(1, 0) - corner(0, 0)) * u
  const low = corner(0, 1) + (corner(1, 1) - corner(0, 1)) * u
  return top + (low - top) * fade(fy)
}

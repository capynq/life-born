import { hash32 } from '../../../sim/rng'

const SIZE = 64
const MASK = SIZE - 1

/* A keyed value noise read from one small table, so a whole ground costs a table look-up per pixel and octave, not a hash. */
export class TableNoise {
  private readonly table = new Float32Array(SIZE * SIZE)

  constructor(seed: number) {
    let h = hash32(seed, 0x6e6f6973)
    for (let i = 0; i < this.table.length; i++) {
      h = (Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0
      this.table[i] = ((h ^ (h >>> 13)) >>> 0) / 4294967296
    }
  }

  /* 0..1 at a point; whole numbers are the lattice. */
  at(x: number, y: number): number {
    const x0 = Math.floor(x)
    const y0 = Math.floor(y)
    const u = x - x0
    const v = y - y0
    const fx = u * u * (3 - 2 * u)
    const fy = v * v * (3 - 2 * v)
    const t = this.table
    const r0 = (y0 & MASK) * SIZE
    const r1 = ((y0 + 1) & MASK) * SIZE
    const c0 = x0 & MASK
    const c1 = (x0 + 1) & MASK
    const a = t[r0 + c0]
    const b = t[r0 + c1]
    const c = t[r1 + c0]
    const d = t[r1 + c1]
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy
  }

  /* Four octaves, 0..1, most of it in the middle. */
  fbm(x: number, y: number): number {
    return 0.5 * this.at(x, y) + 0.26 * this.at(x * 2.03 + 17.1, y * 2.03 + 5.7) + 0.15 * this.at(x * 4.1 + 3.3, y * 4.1 + 41.9) + 0.09 * this.at(x * 8.3 + 29.4, y * 8.3 + 11.2)
  }

  /* Sharp crests: 1 on a ridge line, falling away on both sides. */
  ridge(x: number, y: number): number {
    const a = 1 - Math.abs(2 * this.at(x, y) - 1)
    const b = 1 - Math.abs(2 * this.at(x * 2.1 + 9.2, y * 2.1 + 31.4) - 1)
    return a * a * 0.7 + b * b * 0.3
  }
}

export const unitOf = (seed: number, k: number): number => hash32(seed, k) / 4294967296

export function smoothstep(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v)
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t

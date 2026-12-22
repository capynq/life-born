import { hash32 } from '../sim/rng'
import { NOISE_SEED, THREAD } from './deathPaint.constants'

/* Smooth noise for the death paintings, read from one small table instead of hashing eight corners a sample. It repeats every 32 cells, wider than any painting. */
const SIZE = 32
const MASK = SIZE - 1
let table: Float32Array | null = null

function lattice(): Float32Array {
  if (table === null) {
    table = new Float32Array(SIZE * SIZE * SIZE)
    for (let i = 0; i < table.length; i++) {
      table[i] = hash32(i, NOISE_SEED) / 4294967296
    }
  }
  return table
}

const ease = (t: number): number => t * t * (3 - 2 * t)

/* 0 to 1; `salt` is any 32-bit number and moves the sample to its own part of the table. */
export function noise3(x: number, y: number, z: number, salt: number): number {
  const t = table ?? lattice()
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const iz = Math.floor(z)
  const u = ease(x - ix)
  const v = ease(y - iy)
  const w = ease(z - iz)
  const x0 = (ix + (salt & MASK)) & MASK
  const x1 = (x0 + 1) & MASK
  const y0 = ((iy + ((salt >>> 5) & MASK)) & MASK) << 5
  const y1 = (y0 + SIZE) & (MASK << 5)
  const z0 = ((iz + ((salt >>> 10) & MASK)) & MASK) << 10
  const z1 = (z0 + SIZE * SIZE) & (MASK << 10)
  const a = t[x0 | y0 | z0]
  const b = t[x0 | y1 | z0]
  const c = t[x0 | y0 | z1]
  const d = t[x0 | y1 | z1]
  const near = a + (t[x1 | y0 | z0] - a) * u
  const nearUp = b + (t[x1 | y1 | z0] - b) * u
  const far = c + (t[x1 | y0 | z1] - c) * u
  const farUp = d + (t[x1 | y1 | z1] - d) * u
  const front = near + (nearUp - near) * v
  const back = far + (farUp - far) * v
  return front + (back - front) * w
}

/* Threads: the crest lines of a noise field bent by a coarser one. */
export function threads(x: number, y: number, z: number, frequency: number, salt: number, bend: number, sharp: number): number {
  const coarse = frequency * THREAD.coarse
  const w = (noise3(x * coarse, y * coarse, z * coarse, bend) - 0.5) * THREAD.bend
  const crest = 1 - Math.abs(2 * noise3(x * frequency + w, y * frequency - w, z * frequency + w * 0.5, salt) - 1)
  return Math.pow(crest, sharp)
}

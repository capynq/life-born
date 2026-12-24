import { hash32 } from '../../sim/rng'
import { NOISE } from './rare.constants'

/* One sheet of cloudy noise, 0 to 1, that all the rare stars' gas is cut from. It joins at its edges and is made a slice at a time. */

const { size: N } = NOISE
const LAST = N - 1
const UNIT = 1 / 4294967296
const sheet = new Float32Array(N * N)
let made = 0

const eased = (t: number): number => t * t * (3 - 2 * t)

function lattice(x: number, y: number, cells: number, octave: number): number {
  const i = Math.floor(x)
  const j = Math.floor(y)
  const at = (a: number, b: number): number => hash32(hash32(NOISE.seed + octave, a % cells), b % cells) * UNIT
  const u = eased(x - i)
  const upper = at(i, j) + (at(i + 1, j) - at(i, j)) * u
  const lower = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * u
  return upper + (lower - upper) * eased(y - j)
}

function pointAt(x: number, y: number): number {
  let sum = 0
  let weight = 0.5
  let total = 0
  let cells: number = NOISE.cells
  for (let k = 0; k < NOISE.octaves; k++) {
    sum += weight * lattice((x * cells) / N, (y * cells) / N, cells, k)
    total += weight
    weight /= 2
    cells *= 2
  }
  return sum / total
}

/* A slice more, once a frame while a rare star is in view; true when the sheet is whole. */
export function stepNoiseSheet(count: number = NOISE.slice): boolean {
  const end = Math.min(N * N, made + count)
  for (; made < end; made++) {
    sheet[made] = pointAt(made & LAST, made >> 8)
  }
  return made >= N * N
}

/* In points of the sheet; it repeats without a seam. */
export function noiseAt(x: number, y: number): number {
  const i = Math.floor(x)
  const j = Math.floor(y)
  const u = x - i
  const v = y - j
  const top = (j & LAST) * N
  const low = ((j + 1) & LAST) * N
  const left = i & LAST
  const right = (i + 1) & LAST
  const a = sheet[top + left] + (sheet[top + right] - sheet[top + left]) * u
  const b = sheet[low + left] + (sheet[low + right] - sheet[low + left]) * u
  return a + (b - a) * v
}

import { smoothstep } from './bangFx'
import type { Clearing } from './deathCells'
import { detailTile, octavesAt, type Octave } from './deathDetail'
import { DETAIL_FROM_PX, FINE_CELLS, FINE_GAIN, PRESS_BY, PRESS_FROM, TILE } from './deathDetail.constants'

const WRAP = TILE - 1
const FIXED = 65536
const BYTE = 1 / 255
const NO_OCTAVE: Octave = { step: 0, atX: 0, atY: 0, weight: 0 }

/* The tile's threads at `n` places along one row of the screen, `stride` pixels apart from `x0`, on top of `base`: each octave by its own weight times `gain`. All in 65536ths. At most three octaves show at once. */
export function threadRow(out: Int32Array, octaves: readonly Octave[], base: number, gain: number, x0: number, y: number, n: number, stride: number): void {
  const tile = detailTile()
  const floor = Math.round(base * FIXED)
  if (tile === null || octaves.length === 0) {
    out.fill(floor, 0, n)
    return
  }
  for (let k = 0; k < octaves.length; k += 2) {
    const a = octaves[k]
    const b = octaves[k + 1] ?? NO_OCTAVE
    const rowA = (Math.floor(y * a.step + a.atY) & WRAP) * TILE
    const rowB = (Math.floor(y * b.step + b.atY) & WRAP) * TILE
    const byA = Math.round(gain * a.weight * BYTE * FIXED)
    const byB = Math.round(gain * b.weight * BYTE * FIXED)
    const stepA = Math.round(a.step * FIXED) * stride
    const stepB = Math.round(b.step * FIXED) * stride
    let u = startOf(a, x0)
    let v = startOf(b, x0)
    if (k === 0) {
      for (let i = 0; i < n; i++) {
        out[i] = floor + byA * tile[rowA + ((u >> 16) & WRAP)] + byB * tile[rowB + ((v >> 16) & WRAP)]
        u = (u + stepA) | 0
        v = (v + stepB) | 0
      }
    } else {
      for (let i = 0; i < n; i++) {
        out[i] += byA * tile[rowA + ((u >> 16) & WRAP)] + byB * tile[rowB + ((v >> 16) & WRAP)]
        u = (u + stepA) | 0
        v = (v + stepB) | 0
      }
    }
  }
}

/* Counted from the star in whole steps, so a row reads the same wherever the view begins. */
function startOf(o: Octave, x0: number): number {
  return (Math.floor(o.atX * FIXED) + x0 * Math.round(o.step * FIXED)) | 0
}

/* How much the threads thicken or thin the gas along one row of the screen, `n` pixels from `x0`, into `out` in 65536ths. */
export function strandRow(out: Int32Array, octaves: readonly Octave[], share: number, x0: number, y: number, n: number): void {
  threadRow(out, octaves, 1 - share + share * FINE_GAIN.least, share * (FINE_GAIN.most - FINE_GAIN.least), x0, y, n, 1)
}

/* What the clearing leaves of the gas `r` pixels from the star. */
export function openedAt(clearing: Clearing, r: number): number {
  return 1 - clearing.share * (1 - smoothstep(clearing.from, clearing.to, r))
}

/* A strength over PRESS_FROM, brought under 255. */
export function pressed(strength: number): number {
  const over = strength - PRESS_FROM
  return PRESS_FROM + ((255 - PRESS_FROM) * over) / (over + PRESS_BY)
}

/* The threads of a cloud at one size on the screen: which octaves, and how far they show. */
export interface Strands {
  octaves: Octave[]
  share: number
}

/* What the clearing leaves in 256ths, over the square of the distance from the star, up to its end. */
const OPENED_STEPS = 1024
const opened = new Int32Array(OPENED_STEPS + 1)

export function openedTable(clearing: Clearing): { table: Int32Array; scale: number } {
  const scale = OPENED_STEPS / (clearing.to * clearing.to)
  for (let k = 0; k <= OPENED_STEPS; k++) {
    opened[k] = Math.round(256 * openedAt(clearing, Math.sqrt(k / scale)))
  }
  return { table: opened, scale }
}

/* The octaves of threads at a radius and how far they show: a small cloud is drawn by its painting alone. */
export function strandsAt(radius: number, seed: number): Strands {
  const share = detailTile() === null ? 0 : smoothstep(DETAIL_FROM_PX[0], DETAIL_FROM_PX[1], radius)
  return { octaves: share > 0 ? octavesAt(radius, FINE_CELLS, seed) : [], share }
}

import { BAYER } from '../../base/math'
import { LENS, WAYS } from './look.constants'

/* How space lies about a place, all in cells. */
export interface Bent {
  /* From so far off on it lies still. */
  reach: number
  /* What is behind the place is pushed out to a ring so wide; below 0 it is drawn in instead. */
  ring: number
  /* What is farther off comes so much nearer. */
  draws: number
  /* How far it winds round the place, in radians. */
  turns: number
  /* How much of its light is gone, 0 to 1. */
  dims: number
  /* A ripple that runs outward: where it is now and how high. */
  ripple: number
  high: number
}

export const newBent = (): Bent => ({ reach: 0, ring: 0, draws: 0, turns: 0, dims: 0, ripple: 0, high: 0 })

/* How far off each step is, in shares of the reach, and how much the bend is felt there: the same for every bend, so laid once. */
const OFF = Float64Array.from({ length: WAYS }, (_, k) => Math.sqrt((k + 0.5) / WAYS))
const FELT = OFF.map((f) => (1 - f * f) ** 2)

/* Below this no cell of the dither goes a shade darker. */
const FAINTEST = 1 - Math.max(...BAYER)

/* What a cell shows by how far off it is: the place `across` times as far off and `aside` of it to the side, so much darker. */
export class Ways {
  readonly across = new Float32Array(WAYS)
  readonly aside = new Float32Array(WAYS)
  readonly shade = new Float32Array(WAYS)
  /* The rings in which anything is other than it was: from which step, up to which, and so on. */
  readonly rings: number[] = []

  lay({ reach, ring, draws, turns, dims, ripple, high }: Bent): void {
    const { across, aside, shade, rings } = this
    const push = ring * Math.abs(ring)
    rings.length = 0
    let bends = false
    for (let k = 0; k < WAYS; k++) {
      const r = reach * OFF[k]
      const w = FELT[k]
      const off = (r - ripple) / LENS.wide
      const lifts = high === 0 || off < -LENS.spent || off > LENS.spent ? 0 : high * Math.exp(-off * off)
      const from = r - (push * w) / Math.max(1, r) + draws * w * OFF[k] * LENS.hump - lifts
      const a = turns * w
      across[k] = (from / r) * Math.cos(a)
      aside[k] = (from / r) * Math.sin(a)
      shade[k] = dims * w * LENS.shades
      const other = Math.abs(from - r) + Math.abs(a * from) > LENS.still || shade[k] >= FAINTEST
      if (other !== bends) {
        rings.push(k)
        bends = other
      }
    }
    if (bends) {
      rings.push(WAYS)
    }
  }
}

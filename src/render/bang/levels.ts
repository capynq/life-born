import { smoothstep } from '../bangFx'
import { CELLS } from './bang.constants'
import type { BangRoll } from './bangRoll'

/* Two neighbouring sizes of one pattern, so that it can stretch without end and keep its grain on the screen. `per` is tiles a pixel. Once space rests (`rest` 1) a whole number of tiles spans the box, so the box's edge has no seam. */
export interface Level {
  /* Which doubling it is. */
  step: number
  per: number
  weight: number
  u: number
  v: number
  /* Which way its cells drift as they boil; its own at every size, so nothing jumps when the pair moves on. */
  way: number
}

export function levelPair(size: number, tilePx: number, roll: BangRoll, first: number, rest: number): [Level, Level] {
  const free = Math.log2(size / tilePx)
  const at = free < 0 ? free * (1 - rest) : free
  const m = Math.floor(at)
  const f = smoothstep(0, 1, at - m)
  const even = 1 / Math.hypot(1 - f, f)
  const make = (k: number, weight: number): Level => {
    const salt = (((k + 64) % CELLS.levels) + first) * 2
    return { step: k, per: 2 ** k / size, weight: weight * even, u: roll.salts[salt % 24], v: roll.salts[(salt + 1) % 24], way: (k & 1) === 0 ? 1 : -1 }
  }
  return [make(m, 1 - f), make(m + 1, f)]
}

import { hash, TAU } from '../base/math'
import { STEAM } from '../danger/danger.constants'
import type { Bench } from '../hands/bench'
import { FORE } from '../land/ground/ground.constants'
import { topOf } from '../village/folk/fires'
import type { Hut } from '../village/village'
import { BUCKET, HISS } from './fire.constants'

/* The fire goes out: a white cloud goes up from all the roof, and the water runs off it. */
export function hiss({ puffs }: Bench, hut: Hut): void {
  const high = topOf(hut)
  const long = hut.hd === 0 ? hut.hw * 0.6 : hut.hw
  for (let k = 0; k < HISS.steam; k++) {
    const f = (hash(k, 381) - 0.5) * 2 * long
    puffs.add({ x: hut.col + f * hut.ux, y: hut.row + f * hut.uy + hut.r, z: high * (0.5 + 0.5 * hash(k, 382)) + hut.r * FORE, vx: (hash(k, 383) - 0.4) * 26, vy: 0, vz: 14 + 42 * hash(k, 384), life: 1.4 + 2 * hash(k, 385), r: 4, grow: 9, c: STEAM, a: 0.62 })
  }
  for (let k = 0; k < HISS.drops; k++) {
    const a = hash(k, 386) * TAU
    const v = 20 + 40 * hash(k, 387)
    puffs.add({ x: hut.col, y: hut.row + hut.r, z: high, vx: Math.cos(a) * v, vy: Math.sin(a) * v * FORE, vz: 30 + 50 * hash(k, 388), life: 1.6, r: k % 3 === 0 ? 1.8 : 1, grow: 0, c: BUCKET.ink, a: 1, fall: 150 })
  }
}

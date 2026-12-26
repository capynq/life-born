import { FORE } from '../../land/ground/ground.constants'
import type { Cell } from '../../land/here'
import { BANK, TRAIL } from '../river.constants'
import { dampOf, greenOf, isLand, raggedAt } from '../run/bank'
import type { Bed } from './layRivers'

/* How far from where it seeps out a trickle is still seen, 1 to 0. */
export const lastsAt = (long: number): number => Math.max(0, 1 - long / TRAIL.long)

/* What seeps by a stone has wetted the ground below it for ages: a dark streak that grows thin, and green beside it where life is. */
export function layTrail({ f, bears }: Bed, way: readonly Cell[]): void {
  const near = new Map<number, number>()
  way.forEach(({ col, row }, k) => {
    const wide = TRAIL.wet * lastsAt(k) + (bears ? TRAIL.green * lastsAt(k) ** 0.5 : 0)
    for (let j = -Math.ceil(wide * FORE); k < TRAIL.long && j <= wide * FORE; j++) {
      for (let i = -Math.ceil(wide); i <= wide; i++) {
        const o = (Math.round(row) + j) * f.w + Math.round(col) + i
        const d = Math.hypot(i, j / FORE)
        if (d <= wide * (0.5 + raggedAt(o, f.w)) && d < (near.get(o) ?? Infinity)) {
          near.set(o, d)
        }
      }
    }
  })
  for (const [o, d] of near) {
    const m = f.matTop[o]
    if (f.owner[o] === 0 && isLand(m)) {
      const damp = dampOf(m, o, f.w, d * BANK.melts / TRAIL.melts, bears)
      f.matTop[o] = bears && d > TRAIL.bed ? greenOf(damp, o, f.w, d) : damp
    }
  }
}

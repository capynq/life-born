import { FORE } from '../../land/ground/ground.constants'
import { isOwn } from '../../land/edge/core'
import type { Cell } from '../../land/here'
import { BANK, TRAIL } from '../river.constants'
import { dampOf, greenOf, isLand, raggedAt } from '../run/bank'
import type { Bed } from './layRivers'

/* What is seen of the way below a stone, and over how long a way it dries up. */
export interface Seep {
  way: readonly Cell[]
  long: number
}

/* It has dried up before one could see it from the ground beside. */
export function seepOf(trail: readonly Cell[]): Seep {
  const out = trail.findIndex((k) => !isOwn(k))
  const long = out < 0 ? TRAIL.long : Math.min(TRAIL.long, out)
  return { way: trail.slice(0, long), long }
}

/* How much of a trickle is still seen so far from where it seeps out, 1 to 0. */
export const lastsAt = (at: number, { long }: Seep): number => Math.max(0, 1 - at / long)

/* What seeps by a stone has wetted the ground below it for ages: a dark streak that grows thin, and green beside it where life is. */
export function layTrail({ f, bears }: Bed, seep: Seep): void {
  const near = new Map<number, number>()
  seep.way.forEach(({ col, row }, k) => {
    const wide = TRAIL.wet * lastsAt(k, seep) + (bears ? TRAIL.green * lastsAt(k, seep) ** 0.5 : 0)
    for (let j = -Math.ceil(wide * FORE); j <= wide * FORE; j++) {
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

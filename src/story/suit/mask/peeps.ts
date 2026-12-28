import { clamp, hash, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { Cell, Here, Standing } from '../../land/here'
import { apart } from '../../village/lay/lie'
import type { Hamlet } from '../../village/village'
import { DOOR } from '../../village/village.constants'
import { PEEP } from './mask.constants'

const GAP: RGB = [24, 14, 20]
const WHITE: RGB = [255, 248, 226]

/* Behind barred doors one looks out through a gap, after him; who comes too near sees nobody. */
export function peeps(p: Screen, here: Here, { huts }: Hamlet, him: Cell, t: number): Standing[] {
  return huts.filter(({ way }) => way.y >= DOOR.seen).flatMap((hut, n) => {
    const beat = t / PEEP.s + hash(n, 653)
    const look = hash(n * 31 + Math.floor(beat), 659)
    if (look > PEEP.share || apart(hut.door, him) < PEEP.ducks) {
      return []
    }
    return [{
      row: hut.row + hut.r + 0.31,
      paint: () => {
        const x = Math.round(here.x(Math.round(hut.door.col)))
        const y = Math.round(here.flat(Math.round(hut.door.row))) - hut.floor - hut.posts - PEEP.up
        for (let i = -2; i <= 2; i++) {
          p.ink(x + i, y, GAP)
        }
        if (beat % 1 > PEEP.blinks) {
          const to = Math.round(clamp((him.col - hut.door.col) / 40, -1, 1))
          p.ink(x - 1 + Math.min(to, 0), y, WHITE)
          p.ink(x + 1 + Math.max(to, 0), y, WHITE)
        }
      },
    }]
  })
}

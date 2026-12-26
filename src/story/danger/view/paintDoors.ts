import type { Screen } from '../../base/screen'
import { FORE } from '../../land/ground/ground.constants'
import type { Here, Standing } from '../../land/here'
import type { Hamlet } from '../../village/village'
import { DOOR } from '../../village/village.constants'
import { BOARDS } from '../danger.constants'

/* Boards before every doorway one can see, with two bars across them. */
export function shutDoors(p: Screen, here: Here, { huts }: Hamlet): Standing[] {
  return huts.filter(({ way }) => way.y >= DOOR.seen).map((hut) => ({
    row: hut.row + hut.r + 0.3,
    paint: () => {
      const { door, ux, uy } = hut
      for (let e = -DOOR.half + 1; e < DOOR.half; e++) {
        const x = Math.round(here.x(Math.round(door.col + ux * e)))
        const y = Math.round(here.flat(Math.round(door.row + uy * e * FORE))) - hut.floor - hut.posts
        for (let k = -1; k < DOOR.high - 1; k++) {
          p.ink(x, y - k, BOARDS.bars.some((q) => q === k) ? BOARDS.bar : e === 0 ? BOARDS.seam : BOARDS.wood)
        }
      }
    },
  }))
}

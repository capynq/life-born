import { ground, pool, ring } from '../../../hints/film/cast'
import { hero } from '../../../hints/film/figures'
import { CLIFF, GREEN, HUT, ROPE } from '../../../hints/film/film.constants'
import type { Film } from '../../../hints/film/films'
import type { Stage } from '../../../hints/film/stage'

const arc = (f: number): number => Math.sin(f * Math.PI)

/* A small tree, its foot at y. */
function bush({ s }: Stage, x: number, y: number): void {
  for (let j = 0; j < 7; j++) {
    s.ink(x, y - j, HUT[1])
    s.ink(x + 1, y - j, CLIFF[0])
  }
  for (let j = -5; j <= 5; j++) {
    for (let i = -6; i <= 6; i++) {
      if ((i / 6.4) ** 2 + (j / 5.4) ** 2 < 1) {
        s.ink(x + i, y - 10 + j, GREEN, i + j > 3 ? 0.62 : i + j < -4 ? 1 : 0.84)
      }
    }
  }
}

/* Over the water on a rope, from one bank to the other. */
export const SWINGS: Film = { lasts: 3.4, down: [0.16, 0.66],
  still: [0.34, 0.6],
  play: (k) => {
    const [flies, f] = [k.at(0.16, 0.28), k.at(0.3, 0.68)]
    const [him, tree] = [{ x: 9 + f * 36, y: 36 - arc(f) * 13 }, { x: 50, y: 27 }]
    ground(k)
    pool(k, 28, 34, 14, 9)
    bush(k, tree.x, 36)
    if (flies < 1) {
      ring(k, tree.x, tree.y, 5)
      k.hand(tree.x, tree.y)
    }
    if (flies > 0 && f < 1) {
      k.s.stroke(him.x, him.y - 13, him.x + (tree.x - him.x) * flies, him.y - 13 + (tree.y - him.y + 13) * flies, ROPE)
    }
    const hangs = f > 0 && f < 1
    hero(k, him.x, him.y, { arms: hangs, lift: hangs ? (0.5 - f) * 160 : undefined, bent: f >= 1 && k.f < 0.76 })
  },
}

import type { Screen } from '../../base/screen'
import type { Beast } from '../../beasts/herd/beast'
import type { Here } from '../../land/here'
import type { Hunters } from '../hunters'
import { eyesOf } from './eyes'
import { SIGHT } from './paint.constants'

interface Spot {
  readonly who: Beast
  /* Where in the picture's ink its eyes and the place between them lie, and what was there before the thing now painted. */
  readonly at: readonly number[]
  readonly was: number[]
}

/* Whose eyes lie behind something that stands nearer: the ink over them is another once it is painted. Their own grass hides none. */
export class Sight {
  readonly hidden = new Set<Beast>()
  private spots: Spot[] = []

  begins(p: Screen, here: Here, { pack, evening }: Hunters): void {
    this.hidden.clear()
    this.spots = pack === null || evening.dark <= 0 ? [] : pack.beasts.flatMap((who) => {
      const eyes = eyesOf(here, who)
      const at = eyes === null ? [] : [-1, 0, 1].flatMap((side) => inkAt(p, eyes.x + side * eyes.wide, eyes.y))
      return at.length === 0 ? [] : [{ who, at, was: [] }]
    })
  }

  /* Before a thing on this row is painted. */
  before({ px32 }: Screen, row: number): void {
    for (const { who, at, was } of this.spots) {
      if (row > who.row + SIGHT.own) {
        at.forEach((k, n) => (was[n] = px32[k]))
      }
    }
  }

  after({ px32 }: Screen, row: number): void {
    for (const { who, at, was } of this.spots) {
      if (row > who.row + SIGHT.own && at.filter((k, n) => px32[k] !== was[n]).length * 2 > at.length) {
        this.hidden.add(who)
      }
    }
  }
}

function inkAt({ w, h, fine }: Screen, x: number, y: number): number[] {
  const [i, j] = [Math.round(x * fine), Math.round(y * fine)]
  return i < 0 || j < 0 || i >= w * fine || j >= h * fine ? [] : [j * w * fine + i]
}

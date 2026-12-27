import type { By } from '../force/force'
import type { GroundKey } from '../hands/finds'
import { placeOn } from '../land/edge/spots'
import type { Cell } from '../land/here'
import { apart } from '../village/lay/lie'
import { DEEDS } from './deeds.constants'

/* `met`: he was with them before; `scar`, `burnt`: where a rock came down, and a house it took; `saved`: he turned one from them. */
export type DeedKind = 'hurt' | 'met' | 'scar' | 'burnt' | 'saved'

/* Something done on a world that no sleep wipes. Its place is kept by its cell on the ground it was done from. */
export interface Deed extends Cell {
  ground: GroundKey
  what: DeedKind
  by: By
  year: number
  /* How much it weighs when one must go. */
  size: number
}

/* One of them as it lies on the ground it is seen from. */
export interface SeenDeed extends Deed {
  deed: Deed
  /* From beyond a pole. */
  over: boolean
}

/* What was done since the story began, the smallest and then the oldest let go first. */
export class Deeds {
  private list: Deed[] = []

  add({ ground: { sysId, slot, moon, spot }, col, row, what, by, year, size }: Deed): void {
    this.list.push( { ground: { sysId, slot, moon, spot }, col: Math.round(col), row: Math.round(row), what, by, year, size })
    if (this.list.length > DEEDS.most) {
      const least = this.list.reduce((a, b) => ((b.size - a.size || b.year - a.year) < 0 ? b : a))
      this.list.splice(this.list.indexOf(least), 1)
    }
  }

  /* What was done within `reach` cells of a place of this ground, whichever ground of its world it was done from. */
  at(ground: GroundKey, place: Cell, reach: number): readonly SeenDeed[] {
    return this.on(ground).map((deed) => ({ ...deed, ...placeOn(deed.ground.spot, deed, ground.spot), deed })).filter((k) => apart(k, place) <= reach)
  }

  /* What was done on any ground of a world. */
  on({ sysId, slot, moon }: Pick<GroundKey, 'sysId' | 'slot' | 'moon'>): readonly Deed[] {
    return this.list.filter(({ ground: g }) => g.sysId === sysId && g.slot === slot && g.moon === moon)
  }

  /* Undefined while nothing was done. */
  get state(): Deed[] | undefined {
    return this.list.length === 0 ? undefined : this.list.map((k) => ({ ...k, ground: { ...k.ground } }))
  }

  restore(kept: readonly Deed[] | undefined): void {
    this.list = (kept ?? []).map((k) => ({ ...k, ground: { ...k.ground } }))
  }
}

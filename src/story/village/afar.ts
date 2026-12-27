import { clamp } from '../base/math'
import type { Cell, Here } from '../land/here'
import type { Near } from '../land/near/near'
import { moved } from '../land/edge/moved'
import { placeOnGround } from '../land/spread'
import { EdgeMark } from './edgeMark'
import { inSight, toVisit } from './sight'
import type { Hamlet, People, Village } from './village'
import { AFAR } from './village.constants'

/* Whose mark it is: a village of this ground that is out of the picture, or one that stands beyond the ground. */
interface Whose {
  hamlet: Hamlet | null
  village: Village | null
  /* Its place in cells of the ground, however far beyond it. */
  at: Cell
}

const idOf = ({ village, hamlet }: Whose): number => village?.id ?? hamlet?.id ?? 0

/* A small mark at the very edge of the picture, on the side where the nearest people live who are not seen from here. None while a house of anybody's is in the picture. The mark of others fades before theirs comes: it never leaps from one side to the other. */
export class Afar extends EdgeMark {
  whose: Whose | null = null
  /* Another mark stands at the edge: this one goes. */
  quiet = false
  private known: { people: People; spot: number; whose: Whose | null } | null = null

  constructor(here: Here) {
    super(here, 'home')
  }

  /* `near` is how one looks, `sill` how far her sill stands in the picture; `people` those the world has now; `knows`: he may know of them by now. */
  step(dt: number, people: People | null, near: Near, sill: number, knows: boolean): void {
    const next = this.find(people)
    const fades = this.share > 0 && this.whose !== null && next !== null && idOf(this.whose) !== idOf(next)
    if (!fades) {
      this.whose = next
    }
    if (this.whose !== null) {
      this.place(this.whose.at, near, sill)
    }
    this.share = this.whose === null ? 0 : clamp(this.share + (knows && !this.quiet && !fades && !this.sees(near) ? dt : -dt) / AFAR.comes)
  }

  /* Something of a house of this ground stands in the picture. */
  sees(near: Near): boolean {
    const { here } = this
    const { picture: { w, h } } = near
    return (here.ground?.hamlets ?? []).some(({ huts }) => huts.some((k) => {
      const [x, y] = [near.across(here.x(k.col)), near.down(here.flat(k.row))]
      const wide = k.r * near.z
      return x > -wide && y > -wide && x < w + wide && y < h + wide
    }))
  }

  /* She is on another ground, which lies `by` from the one before. */
  carry(by: Cell): void {
    if (this.whose !== null) {
      this.whose = { ...this.whose, at: moved(this.whose.at, by) }
    }
  }

  leave(): void {
    this.whose = null
    this.share = 0
  }

  private find(people: People | null): Whose | null {
    const { ground, view } = this.here
    if (ground === null) {
      return null
    }
    const far = ({ hearth }: Hamlet): number => Math.hypot(hearth.col - view.cx, hearth.row - view.cy)
    let hamlet: Hamlet | null = null
    for (const h of ground.hamlets) {
      hamlet = hamlet === null || far(h) < far(hamlet) ? h : hamlet
    }
    if (hamlet !== null) {
      return { hamlet, village: null, at: hamlet.hearth }
    }
    if (people === null) {
      return null
    }
    const { spot } = ground
    if (this.known?.people !== people || this.known.spot !== spot) {
      this.known = { people, spot, whose: beyond(people, spot) }
    }
    return this.known.whose
  }
}

/* The nearest village that stands beyond a ground; none while one is to come up on the ground itself. */
function beyond(people: People, spot: number): Whose | null {
  const [village] = people.villages.length > 0 ? toVisit(people, spot) : []
  if (village === undefined || inSight(people.villages, spot).length > 0) {
    return null
  }
  return { hamlet: null, village, at: placeOnGround(spot, village.cell) }
}

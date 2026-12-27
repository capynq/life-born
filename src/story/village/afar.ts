import { clamp } from '../base/math'
import type { Screen } from '../base/screen'
import { SILL } from '../dash/dash.constants'
import { rowsAt } from '../hints/keycap'
import { INK, SIGNS } from '../hints/hints.constants'
import { paintBack } from '../hints/paintHints'
import type { Cell, Here } from '../land/here'
import type { Near } from '../land/near/near'
import { LOW } from '../land/land.constants'
import { placeOnGround } from '../land/spread'
import type { Will } from '../land/will'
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

/* A small mark at the very edge of the picture, on the side where the nearest people live who are not seen from here. None while a house of anybody's is in the picture. */
export class Afar {
  whose: Whose | null = null
  /* Its middle on the sheet and in the picture, which way it points, and how much of it is seen. */
  readonly foot = { x: 0, y: 0 }
  readonly to = { x: 1, y: 0 }
  readonly on = { x: 0, y: 0 }
  share = 0
  /* How large a cell of the sheet is in the picture. */
  private z = 1
  private pushed = 0
  private known: { people: People; spot: number; whose: Whose | null } | null = null

  constructor(private readonly here: Here) {}

  /* `near` is how one looks, `sill` how far her sill stands in the picture; `people` those the world has now; `knows`: he may know of them by now. */
  step(dt: number, people: People | null, near: Near, sill: number, knows: boolean): void {
    this.whose = this.find(people)
    if (this.whose !== null) {
      this.place(this.whose, near, sill)
    }
    this.share = this.whose === null ? 0 : clamp(this.share + (knows && !this.sees(near) ? dt : -dt) / AFAR.comes)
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

  /* Puts it where the way to them leaves the picture, clear of the keys above and of her sill. */
  private place({ at }: Whose, near: Near, sill: number): void {
    const { here, foot, on, to } = this
    const { z, fx, fy, picture: { w, h } } = near
    const { side, corners } = AFAR
    const dx = near.across(here.x(at.col)) - w / 2
    const dy = near.down(here.flat(at.row)) - h / 2
    const far = Math.max(1, Math.hypot(dx, dy))
    const s = Math.min((w / 2 - side) / Math.max(1, Math.abs(dx)), (h / 2 - side - (dy < 0 ? 0 : SILL.high * sill)) / Math.max(1, Math.abs(dy)))
    on.x = Math.round(w / 2 + dx * s)
    on.y = Math.round(h / 2 + dy * s)
    on.y = Math.max(on.y, on.x < corners.left.w ? corners.left.h : on.x > w - corners.right.w ? corners.right.h : 0)
    to.x = dx / far
    to.y = dy / far
    this.z = z
    foot.x = fx + on.x / z
    foot.y = fy + on.y / z
  }

  /* On the mark, in cells of the sheet. */
  hit(x: number, y: number): boolean {
    const { foot, share, z } = this
    return share > AFAR.seen && Math.max(Math.abs(x - foot.x), Math.abs(y - foot.y)) * z < AFAR.half
  }

  /* She is flown on against the edge of the ground, toward them. */
  isPushed(dt: number, { col, row }: Cell, { keys, x, y }: Will): boolean {
    const { ground } = this.here
    const { rim } = LOW
    const at = this.whose?.at
    if (ground === null || at === undefined || !keys || this.share <= AFAR.seen) {
      this.pushed = 0
      return false
    }
    const edge = col <= rim.x + 1 || row <= rim.top + 1 || col >= ground.w - rim.x - 1 || row >= ground.h - rim.foot - 1
    const toward = x * (at.col - col) + y * (at.row - row)
    this.pushed = edge && toward > AFAR.toward * Math.hypot(x, y) * Math.hypot(at.col - col, at.row - row) ? this.pushed + dt : 0
    return this.pushed > AFAR.push
  }

  /* Straight onto the picture: a small house, and a tip that points to where it stands. */
  paint(p: Screen): void {
    const { share, on, to } = this
    if (share <= 0.02) {
      return
    }
    const { rows, c } = SIGNS.home
    const { back, tip, a } = AFAR
    paintBack(p, on.x, on.y, back, back, share * a)
    const [x, y] = [on.x - Math.floor(rows[0].length / 2), on.y - Math.floor(rows.length / 2)]
    rowsAt(p, rows, x + 1, y + 1, INK.dark, share * a)
    rowsAt(p, rows, x, y, c, share * a)
    for (let k = 0; k < tip.long; k++) {
      for (let i = k + 1 - tip.long; i < tip.long - k; i++) {
        p.ink(Math.round(on.x + to.x * (tip.from + k) - to.y * i), Math.round(on.y + to.y * (tip.from + k) + to.x * i), c, share * a)
      }
    }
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

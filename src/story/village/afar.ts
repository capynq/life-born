import { bayer, clamp, smooth } from '../base/math'
import type { Screen } from '../base/screen'
import { SILL } from '../dash/dash.constants'
import type { Cell, Here } from '../land/here'
import type { Near } from '../land/near/near'
import { LOW } from '../land/land.constants'
import { placeOnGround } from '../land/spread'
import { cloud } from '../land/view/puff'
import type { Will } from '../land/will'
import { EMBER } from './folk/folk.constants'
import { swayOf } from './folk/fires'
import { paintPlume } from './folk/smoke'
import { cellsApart, inSight, toVisit } from './sight'
import type { Hamlet, People, Village } from './village'
import { AFAR } from './village.constants'

/* Who makes the smoke: a village of this ground that is out of the picture, or one that stands beyond the ground. */
interface Whose {
  hamlet: Hamlet | null
  village: Village | null
  /* Its place in cells of the ground, however far beyond it. */
  at: Cell
  /* So many of them stand close together. */
  many: number
}

/* The smoke of the nearest people one does not see from here: it stands at the edge of the picture, on the side they live on, and is no larger from near: it is a sign. */
export class Afar {
  whose: Whose | null = null
  /* Its foot on the sheet and in the picture, and how much of it is seen. */
  readonly foot = { x: 0, y: 0 }
  readonly on = { x: 0, y: 0 }
  share = 0
  /* How large a cell of the sheet is in the picture. */
  private z = 1
  private up = 0
  private pushed = 0
  private known: { people: People; spot: number; whose: Whose | null } | null = null

  constructor(private readonly here: Here) {}

  /* `near` is how one looks, `sill` how far her sill stands in the picture; `people` those the world has now. */
  step(dt: number, people: People | null, near: Near, sill: number): void {
    const next = this.find(people)
    this.up = next === null ? 0 : clamp(this.up + dt / AFAR.rises)
    this.whose = next
    this.share = next === null ? 0 : this.up * this.place(next, near, sill)
  }

  leave(): void {
    this.whose = null
    this.share = 0
    this.up = 0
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
      return { hamlet, village: null, at: hamlet.hearth, many: 1 }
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

  /* Puts its foot where the way to them leaves the picture; how plainly it is seen from here comes back. */
  private place({ at, hamlet }: Whose, near: Near, sill: number): number {
    const { here, foot, on } = this
    const { z, fx, fy, picture: { w, h } } = near
    const dx = near.across(here.x(at.col)) - w / 2
    const dy = near.down(here.flat(at.row)) - h / 2
    const low = h / 2 - AFAR.foot - SILL.high * sill
    const s = Math.min((w / 2 - AFAR.side) / Math.max(1, Math.abs(dx)), (dy < 0 ? h / 2 - AFAR.top : low) / Math.max(1, Math.abs(dy)))
    on.x = Math.round(w / 2 + dx * s)
    on.y = Math.round(h / 2 + dy * s)
    this.z = z
    foot.x = fx + on.x / z
    foot.y = fy + on.y / z
    return hamlet === null ? 1 : smooth(0, AFAR.near, (Math.hypot(dx, dy) * (1 - s)) / z)
  }

  /* On the smoke, in cells of the sheet. */
  hit(x: number, y: number): boolean {
    const { foot, share, z } = this
    const up = (foot.y - y) * z
    return share > AFAR.seen && Math.abs(x - foot.x) * z < AFAR.half && up > -AFAR.foot && up < AFAR.high + 6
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

  /* The rows of the picture it takes. */
  get rows(): { from: number; to: number } {
    return { from: this.on.y - AFAR.high - AFAR.foot, to: this.on.y + AFAR.foot }
  }

  /* Straight onto the picture, as its light. */
  paint(p: Screen, t: number): void {
    const { share, on: { x, y }, whose, here } = this
    if (whose === null || share <= 0.02) {
      return
    }
    const seed = whose.village?.id ?? whose.hamlet?.seed ?? 0
    paintHaze(p, x, y, share, seed + t * AFAR.haze.drifts)
    AFAR.threads.slice(0, whose.many).forEach(({ off, back, tall }, k) => {
      paintPlume(p, { x: x + off, y: y - back, high: AFAR.high * tall * share, from: AFAR.from, to: AFAR.to, seed: seed * 7 + k * 31, row: Infinity }, t * AFAR.pace, here)
    })
  }

  /* By night their fire is a spark at its foot. */
  glow(p: Screen, t: number, night: number): void {
    if (night > 0.05 && this.share > 0.3) {
      p.glow(this.on.x, this.on.y - 2, AFAR.ember, EMBER, AFAR.lit * night * this.share * swayOf(t, 3), 5)
    }
  }
}

/* The nearest village that stands beyond a ground, and how many are with it; none while one is to come up on the ground itself. */
function beyond(people: People, spot: number): Whose | null {
  const [village] = people.villages.length > 0 ? toVisit(people, spot) : []
  if (village === undefined || inSight(people.villages, spot).length > 0) {
    return null
  }
  const many = people.villages.filter((v) => {
    const { cols, rows } = cellsApart(v.cell, village.cell)
    return Math.hypot(cols, rows) <= AFAR.together
  }).length
  return { hamlet: null, village, at: placeOnGround(spot, village.cell), many }
}

/* What lies at the edge of sight is pale: low streaks of mist the smoke stands in, torn and slowly drifting. */
function paintHaze(p: Screen, x: number, y: number, share: number, ran: number): void {
  const { wide, high, dense, thin, swell, fine, tall, ink } = AFAR.haze
  for (let j = -high; j <= high; j++) {
    for (let i = -wide; i <= wide; i++) {
      const round = 1 - (i / wide) ** 2 - (j / high) ** 2
      const d = round > 0 ? cloud((i + ran) * fine, j * tall) - thin + round * swell : 0
      if (d > bayer(x + i, y + j) * 0.12) {
        p.ink(x + i, y + j, ink, (d > 0.2 ? 1 : 0.55) * dense * share)
      }
    }
  }
}

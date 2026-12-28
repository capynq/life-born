import { clamp, smooth } from '../../base/math'
import { inBox, inHollow, inRoom, type Box, type Ground } from '../plans/plan'
import { BOOTS, WEIGHT, type Weight } from '../weight/weight.constants'
import { BODY, DRAW, HANDS } from './walk.constants'

const { ceil, floor } = Math
const MADE = new WeakMap<Ground, Solid>()

/* What is hard of a station or a great rock, and how it draws him: a hull is hollow where the rooms are. */
export class Solid {
  /* The first and the last column that has any hull. */
  from = 0
  to = 0
  /* Column by column: what is hard is told that way, and looked for downward. */
  private readonly cells: Uint8Array
  /* The highest hard cell of each column, and over a gap a line from edge to edge. */
  private readonly roof: Float32Array

  /* Always the same one for a plan: it is much to work out. */
  static of(plan: Ground): Solid {
    const made = MADE.get(plan) ?? new Solid(plan)
    MADE.set(plan, made)
    return made
  }

  private constructor(readonly plan: Ground) {
    const { box: { left, w, h } } = plan
    this.cells = new Uint8Array(w * h)
    this.roof = new Float32Array(w).fill(NaN)
    this.fill(left, left + w)
    this.bridge()
  }

  /* What changed between two columns, worked out anew. */
  renew(x0: number, x1: number): void {
    const { left, w, h } = this.plan.box
    const [a, b] = [Math.max(0, floor(x0) - left), Math.min(w, ceil(x1) - left)]
    this.cells.fill(0, a * h, b * h)
    this.roof.fill(NaN, a, b)
    this.fill(a + left, b + left)
    this.bridge()
  }

  /* All that is hard, then out of it the rooms and the doors: to ask each hard cell whether it lies in one is dear. */
  private fill(x0: number, x1: number): void {
    const { cells, roof, plan: { rooms, doors, hard, shaft, box: { left, top, h } } } = this
    const foot = top + h
    for (const k of hard) {
      for (let x = Math.max(x0, k.x0); x < Math.min(x1, k.x1); x++) {
        const from = Math.max(top, ceil(k.top(x)))
        const i = floor(x) - left
        const end = Math.min(foot, ceil(k.foot(x)))
        if (from < end) {
          cells.fill(1, i * h + from - top, i * h + end - top)
          roof[i] = roof[i] <= from ? roof[i] : from
        }
      }
    }
    for (const r of rooms) {
      this.carve(r, x0, x1, (x, y) => inRoom(r, x, y))
    }
    for (const d of doors) {
      this.carve(d, x0, x1, null)
    }
    for (let i = x0 - left; i < x1 - left; i++) {
      if (!Number.isNaN(roof[i])) {
        let j = roof[i] - top
        while (j < h && cells[i * h + j] === 0) {
          j++
        }
        /* A shaft open down to its foot is a gap as well. */
        const well = shaft !== undefined && j + top >= shaft.y1 && i + left >= shaft.x0 && i + left < shaft.x1
        roof[i] = j < h && !well ? j + top : NaN
      }
    }
  }

  private carve(b: Box, x0: number, x1: number, is: ((x: number, y: number) => boolean) | null): void {
    const { cells, plan: { box: { left, top, h } } } = this
    const [from, to] = [Math.max(x0, ceil(b.x0)), Math.min(x1, b.x1)]
    const [high, low] = [Math.max(top, ceil(b.y0)), Math.min(top + h, b.y1)]
    for (let x = from; x < to; x++) {
      for (let y = high; y < low; y++) {
        if (is === null || is(x, y)) {
          cells[(x - left) * h + y - top] = 0
        }
      }
    }
  }

  /* Over a gap from edge to edge. */
  private bridge(): void {
    const { roof, plan: { box: { left } } } = this
    let last = -1
    for (let i = 0; i < roof.length; i++) {
      if (Number.isNaN(roof[i])) {
        continue
      }
      this.from = last < 0 ? i + left : this.from
      for (let k = last + 1; last >= 0 && k < i; k++) {
        roof[k] = roof[last] + ((roof[i] - roof[last]) * (k - last)) / (i - last)
      }
      last = i
    }
    this.to = last + left
  }

  /* Whether any of three cells of its own measure about one is hard: the one right and below, right, and below. */
  blocks(i: number, j: number): boolean {
    const { cells, plan: { box: { w, h } } } = this
    const [right, low] = [i + 2 < w, j + 2 < h]
    return (right && cells[(i + 2) * h + j] === 1) || (low && cells[i * h + j + 2] === 1) || (right && low && cells[(i + 2) * h + j + 2] === 1)
  }

  hard(x: number, y: number): boolean {
    const { left, top, w, h } = this.plan.box
    const i = floor(x) - left
    const j = floor(y) - top
    return i >= 0 && j >= 0 && i < w && j < h && this.cells[i * h + j] === 1
  }

  /* In a room or a doorway. */
  within(x: number, y: number): boolean {
    return inHollow(this.plan, floor(x), floor(y))
  }

  inDoor(x: number, y: number): boolean {
    return this.plan.doors.some((d) => inBox(d, x, y))
  }

  /* Where one goes in from outside. */
  atMouth(x: number, y: number): boolean {
    const [mouth] = this.plan.doors
    return mouth !== undefined && inBox(mouth, x, y)
  }

  /* Where the hull's upper side is in a column; NaN beyond its ends. */
  roofAt(x: number): number {
    return this.roof[floor(x) - this.plan.box.left] ?? NaN
  }

  /* The first hard cell from `y` down, or null within `deep` cells. */
  floorUnder(x: number, y: number, deep: number): number | null {
    for (let j = floor(y); j <= y + deep; j++) {
      if (this.hard(x, j)) {
        return j
      }
    }
    return null
  }

  /* Whether there is room for him, his soles at a place. */
  free(x: number, y: number): boolean {
    for (let j = 1; j <= BODY.high; j += 4) {
      if (this.hard(x - BODY.half, y - j) || this.hard(x + BODY.half, y - j)) {
        return false
      }
    }
    return true
  }

  /* The nearest place with room for him, or null within `far` cells. */
  roomBy(x: number, y: number, far: number): { x: number; y: number } | null {
    for (let r = 0; r <= far; r++) {
      for (let k = -r; k <= r; k++) {
        for (const [dx, dy] of [[k, -r], [-r, k], [r, k], [k, r]]) {
          if (this.free(x + dx, y + dy)) {
            return { x: x + dx, y: y + dy }
          }
        }
      }
    }
    return null
  }

  /* Whether he is inside: there the hull is all round him. */
  holds({ x, y }: { x: number; y: number }): boolean {
    return this.within(x, y - BODY.middle)
  }

  /* What a place weighs on what is there. */
  weightAt(x: number, y: number): Weight {
    const { out, within, open, parts } = this.plan.weighs
    const part = parts?.find((k) => inBox(k.box, x, y))
    return part !== undefined ? part.now : !this.within(x, y) || (open !== undefined && inBox(open, x, y)) ? out : within
  }

  /* His soles are in a shaft that is open from above, or over its rim. */
  inShaft(x: number, y: number): boolean {
    const { shaft } = this.plan
    return shaft !== undefined && inBox(shaft, x, y)
  }

  /* What weighs nothing there never did: else it once fell, and lies. */
  floats(x: number, y: number): boolean {
    return this.weightAt(x, y) === 'none' && this.plan.weighs.parts?.some((k) => inBox(k.box, x, y)) !== true
  }

  /* How he is drawn where his soles are: by the weight of the place, or where it has none by his boots. `bare`: he leapt, and they hold him no more. */
  drawAt(x: number, y: number, bare = false): number {
    const weight = this.weightAt(x, y - BODY.middle)
    const within = this.within(x, y - BODY.middle)
    if (weight === 'none' && bare) {
      return this.nearHull(x, y, within) ? BOOTS.pull : 0
    }
    const pull = weight === 'none' ? DRAW.pull : WEIGHT[weight]
    const { hold } = this.plan
    if (within || this.inShaft(x, y)) {
      return pull
    }
    if (hold !== undefined) {
      return inBox(hold, x, y) ? pull : 0
    }
    const roof = this.roofAt(x)
    const over = roof - y
    if (Number.isNaN(roof) || over < -DRAW.under) {
      return 0
    }
    return pull * (1 - smooth(DRAW.near, DRAW.far, over))
  }

  /* So close over it that his soles still feel it; over a gap as from edge to edge. */
  private nearHull(x: number, y: number, within: boolean): boolean {
    const over = this.roofAt(x) - y
    return within ? this.floorUnder(x, y, BOOTS.floor) !== null : over >= 0 && over < BOOTS.reach
  }

  /* How far up its mast a height is, 0 at the foot, and where the mast stands there; NaN without one. */
  upMast(y: number): number {
    const { mast } = this.plan
    return mast === null ? NaN : (y - mast.y0) / (mast.y1 - mast.y0)
  }

  /* Whether his soles are where the mast stands on the hull. */
  atFoot({ x, y }: { x: number; y: number }): boolean {
    const { mast } = this.plan
    return mast !== null && Math.abs(x - mast.x0) < HANDS.foot && Math.abs(y - mast.y0) < HANDS.foot
  }

  /* Whether a place is by the mast, where one reaches it only by climbing. */
  byMast(x: number, y: number): boolean {
    const f = this.upMast(y)
    return f > 0.12 && f < 1.1 && Math.abs(x - this.mastAt(y)) < BODY.mast
  }

  mastAt(y: number): number {
    const { mast } = this.plan
    return mast === null ? NaN : mast.x0 + (mast.x1 - mast.x0) * clamp(this.upMast(y), -1, 2)
  }
}

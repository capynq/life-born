import { clamp, mix, smooth } from '../../base/math'
import { Soft } from '../../base/soft'
import { jolt } from './descent'
import { moved } from '../edge/moved'
import { MIDDLE } from '../ground/ground.constants'
import type { Cell, Here } from '../here'
import type { Near } from '../near/near'
import { BACK, GLANCES, KEEPS, NEAREST } from '../near/near.constants'

const EAGER = 2.2
/* He is seen with a little more of what lies before him, and leans toward his ship. */
const ABOVE = 14
const TO_SHIP = 0.3

const within = (x: number, half: number, all: number): number => Math.max(half, Math.min(Math.max(half, all - half), x))

/* A jolt never shows what lies beyond the edge either. */
function steady(s: number, c: number, side: number, all = 0): number {
  return Math.round(all < side ? s : Math.max(side - all + c, Math.min(c, s)))
}

/* What of the ground is on the screen: it follows whoever one is, and never looks past the edge. */
export class Camera {
  private readonly cx = new Soft(MIDDLE.col, EAGER)
  private readonly cy = new Soft(MIDDLE.row, EAGER)
  private on: Cell = MIDDLE
  /* 1 while the view leans to something else, then less. */
  private loose = 0
  /* It comes back from what woke him, and may only come as near as she stays in the picture. */
  private back = false

  put(at: Cell): void {
    this.cx.put(at.col)
    this.cy.put(at.row)
    this.loose = 0
    this.back = false
  }

  /* The middle of what is seen of the ground. */
  middle({ w, h }: { w: number; h: number }, { half }: Near): Cell {
    return { col: within(this.cx.x, half.x, w), row: within(this.cy.x, half.y, h) }
  }

  /* The same picture on a ground that lies `by` from this one: `at` was its middle. */
  carry(at: Cell, by: Cell): void {
    this.cx.x = at.col - by.col
    this.cy.x = at.row - by.row
    this.on = moved(this.on, by)
  }

  /* How near it may be now, `high` as she stands: while it goes to a `glance` at what woke him, and until it is with her again, never so near that she is out of the picture. It never draws back for that. */
  room(near: Near, on: Cell, high: number, glance: Cell | null): number {
    const { cx: { x: col }, cy: { x: row } } = this
    if (!this.back && glance === null) {
      return Infinity
    }
    const { picture: { w, h } } = near
    const { x, y } = glance === null ? BACK : GLANCES
    const off = (at: number, now: number, then = now): number => Math.max(Math.abs(at - now), Math.abs(at - then))
    const most = Math.min((w * x) / off(on.col, col, glance?.col), (h * y) / off(on.row - high, row, glance?.row))
    this.back = glance !== null || most < NEAREST.foot
    return Math.max(near.z, most)
  }

  /* The nearer the view, the closer it keeps to him. `lean`: the middle of the picture, where something else is to be seen as well; for so long, and a moment after, he may be nearer to its rim. `high`: how high he stands, which from near takes the view up a hill with him. */
  follow(dt: number, on: Cell, ship: Cell, near: Near, lean: Cell | null = null, high = 0): void {
    const { cx, cy } = this
    this.on = on
    this.loose = lean === null ? this.loose * Math.exp(-dt * KEEPS.tightens) : 1
    const k = smooth(KEEPS.from, KEEPS.at, near.z)
    const side = TO_SHIP * (1 - k)
    const above = mix(ABOVE, KEEPS.above, k)
    const pace = lean === null ? mix(1, KEEPS.pace, k) : 1
    cx.step(lean?.col ?? mix(on.col, ship.col, side), dt * pace)
    cy.step(lean?.row ?? mix(on.row, ship.row, side) - above - high * k, dt * pace)
    if (k > 0) {
      const { half } = near
      const far = mix(KEEPS.hold * 2, KEEPS.loose, this.loose) + (1 - k) * 2
      const mid = on.row - high * k - above * (1 - this.loose)
      cx.x = clamp(cx.x, on.col - half.x * far, on.col + half.x * far)
      cy.x = clamp(cy.x, mid - half.y * far, mid + half.y * far)
    }
  }

  /* `shake` 0 to 1. The ground lies on whole cells of the sheet; from near the picture lies between them, so that it glides. */
  look({ view, ground }: Here, near: Near, shake: number, t: number): void {
    const { w, h, half, between } = near
    const j = jolt(shake, t)
    const x = ground === null ? this.cx.x : within(this.cx.x, half.x, ground.w)
    const y = ground === null ? this.cy.x : within(this.cy.x, half.y, ground.h)
    const far = near.z === 1
    view.cx = Math.round(x)
    view.cy = Math.round(y)
    view.sx = far ? steady(w / 2 + j.x, view.cx, w, ground?.w) : Math.round(w / 2)
    view.sy = far ? steady(h / 2 + j.y, view.cy, h, ground?.h) : Math.round(h / 2)
    view.z = 1
    if (!far) {
      const dx = ground === null ? j.x * KEEPS.jolts : x - within(x - j.x * KEEPS.jolts, half.x, ground.w)
      const dy = ground === null ? j.y * KEEPS.jolts : y - within(y - j.y * KEEPS.jolts, half.y, ground.h)
      near.middle(view.sx + (x - view.cx) * between - dx, view.sy + (y - view.cy) * between - dy, { x: view.sx + this.on.col - view.cx, y: view.sy + this.on.row - view.cy })
    }
  }
}

import { mix } from '../../base/math'
import { Soft } from '../../base/soft'
import { jolt } from './descent'
import { MIDDLE } from '../ground/ground.constants'
import type { Cell, Here } from '../here'

const EAGER = 2.2
/* He is seen with a little more of what lies before him, and leans toward his ship. */
const ABOVE = 14
const TO_SHIP = 0.3

const within = (x: number, half: number, all: number): number => Math.round(Math.max(half, Math.min(Math.max(half, all - half), x)))

/* What of the ground is on the screen: it follows whoever one is, and never looks past the edge. */
export class Camera {
  private readonly cx = new Soft(MIDDLE.col, EAGER)
  private readonly cy = new Soft(MIDDLE.row, EAGER)

  put(at: Cell): void {
    this.cx.put(at.col)
    this.cy.put(at.row)
  }

  follow(dt: number, on: Cell, ship: Cell): void {
    this.cx.step(mix(on.col, ship.col, TO_SHIP), dt)
    this.cy.step(mix(on.row, ship.row, TO_SHIP) - ABOVE, dt)
  }

  /* `shake` 0 to 1, for a picture of `w` by `h` cells. */
  look({ view, ground }: Here, { w, h }: { w: number; h: number }, shake: number, t: number): void {
    const j = jolt(shake, t)
    view.cx = ground === null ? Math.round(this.cx.x) : within(this.cx.x, w / 2, ground.w)
    view.cy = ground === null ? Math.round(this.cy.x) : within(this.cy.x, h / 2, ground.h)
    view.sx = Math.round(w / 2 + j.x)
    view.sy = Math.round(h / 2 + j.y)
    view.z = 1
  }
}

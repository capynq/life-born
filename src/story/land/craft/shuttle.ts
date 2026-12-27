import { clamp, mix, smooth, turnTo } from '../../base/math'
import { Soft } from '../../base/soft'
import { FORE, MIDDLE } from '../ground/ground.constants'
import { moved } from '../edge/moved'
import type { Cell, Here } from '../here'
import { MARK } from '../aboard/aboard.constants'
import { HOP, LEAN, LOW, SHIP } from '../land.constants'

/* What she does with herself in a step of time: how high she wants to be, her engines, her legs and her hatch. */
export interface Trim {
  high: number
  power: number
  legs: number
  door: number
}

/* Her body over the ground: where, how high, how she turns, and how she leans on a bad leg. */
export class Shuttle implements Cell {
  col: number = MIDDLE.col
  row: number = MIDDLE.row
  vx = 0
  vy = 0
  heading = -0.5
  goal: Cell | null = null
  readonly z = new Soft(SHIP.hover, 2.6)
  readonly bank = new Soft(0, 5)
  readonly legs = new Soft(0, 4)
  readonly door = new Soft(0, 6)
  readonly power = new Soft(0, 5)
  tip = 0
  shake = 0
  private tipV = 0

  /* Whether a cell of the screen is on her, or on the mark over her that says up. */
  isAt(here: Here, x: number, y: number): boolean {
    return Math.hypot(x - here.x(this.col), (y - here.y(this.row, this.col) + this.z.x + SHIP.leg + 6) * 1.3) < 27
  }

  isMark(here: Here, x: number, y: number): boolean {
    return Math.hypot(x - here.x(this.col), y - here.y(this.row, this.col) + this.z.x + MARK.up) < MARK.r
  }

  /* High over the middle of a new ground, still in the air. */
  reset(heading: number): void {
    this.col = MIDDLE.col
    this.row = MIDDLE.row
    this.vx = 0
    this.vy = 0
    this.heading = heading
    this.goal = null
    this.z.put(SHIP.hover)
    this.bank.put(0)
    this.legs.put(0)
    this.door.put(0)
    this.power.put(0)
    this.tip = 0
    this.tipV = 0
    this.shake = 0
  }

  /* She is where she was, on a ground that lies `by` from the one before. */
  carry(by: Cell): void {
    this.col -= by.col
    this.row -= by.row
    this.goal = this.goal === null ? null : moved(this.goal, by)
  }

  still(dt: number, ease: number): void {
    const e = Math.exp(-dt * ease)
    this.vx *= e
    this.vy *= e
  }

  /* Pushed by (ax, ay) over the ground; idle she runs out sooner. */
  fly(dt: number, ax: number, ay: number, idle: boolean, here: Here): void {
    const g = here.ground
    if (g === null) {
      return
    }
    const e = Math.exp(-dt * (idle ? LOW.idle : LOW.drag))
    this.vx = (this.vx + ax * dt) * e
    this.vy = (this.vy + ay * dt) * e
    this.col = clamp(this.col + this.vx * dt, LOW.rim.x, g.w - LOW.rim.x)
    this.row = clamp(this.row + this.vy * FORE * dt, LOW.rim.top, g.h - LOW.rim.foot)
    const turn = Math.hypot(this.vx, this.vy) > 14 ? turnTo(this.heading, Math.atan2(this.vy, this.vx)) : 0
    this.heading += clamp(turn * LOW.turn, -LOW.turn, LOW.turn) * dt
    this.bank.step(clamp(turn * 0.35, -0.5, 0.5), dt)
  }

  /* Toward her goal and to rest over it; true when she is there. */
  seek(dt: number, fast: number, push: number, here: Here): boolean {
    if (this.goal === null) {
      return true
    }
    const dx = this.goal.col - this.col
    const dy = (this.goal.row - this.row) / FORE
    const d = Math.hypot(dx, dy) || 1
    const v = Math.min(fast, d * LOW.ease)
    this.fly(dt, ((dx / d) * v - this.vx) * LOW.gain * push, ((dy / d) * v - this.vy) * LOW.gain * push, false, here)
    if (d < LOW.near && Math.hypot(this.vx, this.vy) < LOW.slow) {
      this.goal = null
      return true
    }
    return false
  }

  /* She turns to where she is going, and leans into it. */
  turn(dt: number, to: number): void {
    const turn = turnTo(this.heading, to)
    this.heading += turn * (1 - Math.exp(-dt * HOP.turn))
    this.bank.step(clamp(turn * 0.35, -0.5, 0.5), dt)
  }

  /* She strikes the ground and swings on what is left of her legs. */
  slam(hard: number): void {
    this.shake = hard
    this.tipV = 2.6 * hard
    this.z.x = 7
    this.z.v = -30
  }

  step(dt: number, trim: Trim, weak: number): void {
    this.z.step(trim.high, dt)
    this.legs.step(trim.legs, dt)
    this.power.step(trim.power, dt)
    if (this.z.x > 6) {
      this.door.put(0)
    }
    this.door.step(this.z.x > 2 ? 0 : trim.door, dt)
    const to = this.z.x < 5 ? LEAN.most * smooth(0.12, 0.9, weak) : 0
    this.tipV += ((to - this.tip) * LEAN.pull - this.tipV * LEAN.drag) * dt
    this.tip += this.tipV * dt
    this.shake = Math.max(0, this.shake - dt * LEAN.calm)
  }

  /* Her heading eases to one that shows her well on the ground. */
  face(dt: number, q: number, ease: number): void {
    const to = clamp(turnTo(0, this.heading), -2.6, -0.3)
    this.heading += turnTo(this.heading, to) * dt * ease * mix(0.2, 1, q)
  }
}

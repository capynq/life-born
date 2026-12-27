import { hash, turnTo, TAU } from '../../../base/math'
import type { Cell } from '../../here'

const TURNS = 3.2

/* Too heavy for his arms: a fallen trunk, which floats, or a boulder. */
export class Drift implements Cell {
  /* Where its length points, in a ground seen from above. */
  turn: number
  /* How far it has rolled. */
  roll = 0
  /* How far it is burnt, 0 to 1. */
  char = 0

  constructor(public col: number, public row: number, readonly is: 'log' | 'lump', readonly r: number, readonly seed: number) {
    this.turn = hash(seed, 3) * TAU
  }

  /* A trunk comes about to where it is drawn; a boulder rolls. */
  goes(vx: number, vy: number, dt: number): void {
    const v = Math.hypot(vx, vy)
    if (v < 2) {
      return
    }
    this.roll += (v * dt) / this.r
    const to = Math.atan2(vy, vx)
    const off = turnTo(this.turn, to)
    const near = Math.abs(off) > TAU / 4 ? off - Math.sign(off) * (TAU / 2) : off
    this.turn += near * Math.min(1, dt * TURNS)
  }
}

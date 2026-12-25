import { HELD, PLAN_X, PLAN_Y } from './streets.constants'
import { VIEW_H, VIEW_W } from '../types'
import { FORE } from '../land/field'

const MASK_W = VIEW_W + PLAN_X * 2
const MASK_H = Math.ceil(VIEW_H / FORE) + PLAN_Y * 2

/* Which ground of the plan is taken, and by what. */
export class Taken {
  readonly held = new Uint16Array(MASK_W * MASK_H)

  at(x: number, y: number): number {
    const i = Math.round(x) + PLAN_X
    const j = Math.round(y) + PLAN_Y
    return i < 0 || j < 0 || i >= MASK_W || j >= MASK_H ? HELD.wall : this.held[j * MASK_W + i]
  }

  disc(x: number, y: number, r: number, by: number, over = false): void {
    for (let j = Math.ceil(y - r); j <= y + r; j++) {
      for (let i = Math.ceil(x - r); i <= x + r; i++) {
        const c = (j + PLAN_Y) * MASK_W + i + PLAN_X
        if ((i - x) ** 2 + (j - y) ** 2 <= r * r && j + PLAN_Y >= 0 && j + PLAN_Y < MASK_H && i + PLAN_X >= 0 && i + PLAN_X < MASK_W && (over || this.held[c] === HELD.free || this.held[c] === HELD.wall)) {
          this.held[c] = by
        }
      }
    }
  }
}

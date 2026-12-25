import { SHORE } from '../land/landform.constants'
import type { Landform } from '../land/landform'
import { clamp, mix, unitOf } from '../land/noise'
import { WALL_REACH } from './streets.constants'

const TAU = Math.PI * 2
const TURN = 256

/* The line of the town's wall as it will one day stand, and of the ring road after it: straight lengths between corners set by the ground, close in where water or a hill is near. */
export class WallLine {
  private readonly far = new Float32Array(TURN)

  constructor(private readonly land: Landform, seed: number, readonly x: number, readonly y: number) {
    const n = 8 + Math.floor(unitOf(seed, 1100) * 4)
    const corners = Array.from({ length: n }, (_, k) => {
      const a = ((k + (unitOf(seed, 1110 + k) - 0.5) * 0.7) / n) * TAU
      const r = this.corner(a, WALL_REACH * (0.68 + 0.56 * unitOf(seed, 1130 + k)))
      return { x: Math.cos(a) * r, y: Math.sin(a) * r }
    })
    corners.forEach((p, k) => {
      const q = corners[(k + 1) % n]
      for (let s = 0; s <= 48; s++) {
        const [px, py] = [mix(p.x, q.x, s / 48), mix(p.y, q.y, s / 48)]
        this.far[this.slot(Math.atan2(py, px))] = Math.hypot(px, py)
      }
    })
    for (let k = 0; k < TURN * 2; k++) {
      this.far[k % TURN] ||= this.far[(k + TURN - 1) % TURN]
    }
  }

  private slot(a: number): number {
    return ((Math.round((a / TAU) * TURN) % TURN) + TURN) % TURN
  }

  /* A corner stops short of open water and of steep ground. */
  private corner(a: number, most: number): number {
    for (let r = 34; r < most; r += 3) {
      const [x, y] = [this.x + Math.cos(a) * r, this.y + Math.sin(a) * r]
      if (this.land.water(x, y) > SHORE - 0.06 || this.land.height(x, y) > 17) {
        return clamp(r - 5, 34, most)
      }
    }
    return most
  }

  /* How far from the market the wall runs in a direction. */
  reach(a: number): number {
    return this.far[this.slot(a)]
  }

  /* Units a spot lies outside the wall, below 0 within it. */
  past(x: number, y: number): number {
    return Math.hypot(x - this.x, y - this.y) - this.reach(Math.atan2(y - this.y, x - this.x))
  }
}

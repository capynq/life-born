import { clamp, mix, smooth } from '../base/math'
import type { Cell, Here } from '../land/here'
import type { Pilot } from '../land/pilot/pilot'
import { FLING } from './yonder.constants'

/* Too short over the cleft: his hoops strike a ledge far down, and up he comes again to where he leapt from. */
export class Fling {
  on = false
  private from: Cell & { z: number } = { col: 0, row: 0, z: 0 }
  private to: Cell = { col: 0, row: 0 }
  private t = 0

  begin(pilot: Pilot, here: Here, to: Cell): void {
    this.on = true
    this.t = 0
    this.from = { col: pilot.col, row: pilot.row, z: here.height(pilot.col, pilot.row) + pilot.climb }
    this.to = { ...to }
    pilot.stop()
    pilot.turn(to.col - pilot.col, to.row - pilot.row)
  }

  /* True when he is back. He is high up before he goes sideways, so no wall is in his way. */
  step(dt: number, pilot: Pilot, here: Here): boolean {
    const { from, to } = this
    this.t += dt
    const k = clamp(this.t / FLING.s)
    const aside = smooth(FLING.aside, 1, k)
    const high = here.height(to.col, to.row)
    pilot.col = mix(from.col, to.col, aside)
    pilot.row = mix(from.row, to.row, aside)
    const z = mix(from.z, high, k) + 4 * (FLING.arch - from.z / 2) * k * (1 - k)
    pilot.climb = Math.max(k < FLING.aside ? -Infinity : 0, z - here.height(pilot.col, pilot.row))
    pilot.lift = 1 - 2 * k
    pilot.gait = 0
    this.on = k < 1
    if (!this.on) {
      pilot.climb = 0
    }
    return !this.on
  }
}

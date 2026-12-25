import { clamp, smooth } from '../base/math'
import { FORE } from '../land/ground/ground.constants'
import type { Cell } from '../land/here'
import type { Pilot } from '../land/pilot/pilot'
import type { Tracks } from '../land/view/tracks'
import { WASH } from './leap.constants'

/* Too short over deep water: the sea bears him to land from where he can walk to his ship. */
export class Wash {
  on = false
  private from: Cell = { col: 0, row: 0 }
  private to: Cell = { col: 0, row: 0 }
  private lasts = 1
  private t = 0

  begin(pilot: Pilot, to: Cell): void {
    this.on = true
    this.t = 0
    this.from = { col: pilot.col, row: pilot.row }
    this.to = to
    this.lasts = clamp(Math.hypot(to.col - pilot.col, (to.row - pilot.row) / FORE) / WASH.pace, WASH.least, WASH.most)
    pilot.stop()
    pilot.turn(to.col - pilot.col, to.row - pilot.row)
  }

  step(dt: number, pilot: Pilot, tracks: Tracks): void {
    const rings = Math.floor(this.t / WASH.ring)
    this.t += dt
    const k = smooth(0, 1, this.t / this.lasts)
    pilot.col = this.from.col + (this.to.col - this.from.col) * k
    pilot.row = this.from.row + (this.to.row - this.from.row) * k
    if (Math.floor(this.t / WASH.ring) !== rings) {
      tracks.ring(pilot.col, pilot.row)
    }
    this.on = this.t < this.lasts
  }
}

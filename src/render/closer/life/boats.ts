import { ERA } from '../../../systems/world/config'
import { M, WATERS } from '../mats.constants'
import type { Brush } from './brush'
import { BOATS, BOAT_LONG, BOAT_PACE, LANE_STEP } from './life.constants'
import { Draws } from '../draws'
import type { CityNet } from './net'

const MOST = Math.max(...BOATS)
/* A boat keeps this far to the right of its lane, so two can meet. */
const RIGHT = 2.6

/* Boats on the lanes between the harbour and the open water: out, away for a while, and home again. */
export class Boats {
  private readonly lane = new Uint8Array(MOST)
  /* How far along its lane, in points; and which way. */
  private readonly at = new Float32Array(MOST)
  private readonly way = new Int8Array(MOST)
  private readonly wait = new Float32Array(MOST)
  private readonly draws: Draws
  /* The age and the hour they are drawn in. */
  private era = 0
  private dark = false

  constructor(seed: number, private readonly net: CityNet) {
    this.draws = new Draws(seed ^ 0x626f6174)
    const n = net.lanes.length
    for (let k = 0; k < MOST && n > 0; k++) {
      this.lane[k] = k % n
      this.at[k] = this.draws.next() * (net.lanes[k % n].length / 2 - 1)
      this.way[k] = this.draws.next() < 0.5 ? 1 : -1
    }
  }

  private count(era: number, lots: number): number {
    return this.net.lanes.length === 0 || lots === 0 ? 0 : Math.min(BOATS[era], 1 + Math.floor(lots / 14))
  }

  step(dt: number, era: number, lots: number): void {
    for (let k = 0; k < this.count(era, lots); k++) {
      if (this.wait[k] > 0) {
        this.wait[k] -= dt
        continue
      }
      const last = this.net.lanes[this.lane[k]].length / 2 - 1
      this.at[k] += (this.way[k] * BOAT_PACE[era] * (0.8 + (k % 5) * 0.1) * dt) / LANE_STEP
      if (this.at[k] >= last || this.at[k] <= 0) {
        this.at[k] = Math.min(last, Math.max(0, this.at[k]))
        this.way[k] = this.way[k] > 0 ? -1 : 1
        this.wait[k] = 5 + this.draws.next() * 14
      }
    }
  }

  draw(brush: Brush, era: number, lots: number, up: number): void {
    this.era = era
    this.dark = up < 0.04
    for (let k = 0; k < this.count(era, lots); k++) {
      const lane = this.net.lanes[this.lane[k]]
      const last = lane.length / 2 - 1
      const i = Math.min(last - 1, Math.max(0, Math.floor(this.at[k])))
      const t = this.at[k] - i
      /* The way it heads, over a few points, so it swings round slowly. */
      const a = Math.max(0, i - 2)
      const b = Math.min(last, i + 3)
      let ux = lane[b * 2] - lane[a * 2]
      let uy = lane[b * 2 + 1] - lane[a * 2 + 1]
      const len = Math.hypot(ux, uy) || 1
      ux *= this.way[k] / len
      uy *= this.way[k] / len
      const x = lane[i * 2] + (lane[i * 2 + 2] - lane[i * 2]) * t - uy * RIGHT
      const y = lane[i * 2 + 1] + (lane[i * 2 + 3] - lane[i * 2 + 1]) * t + ux * RIGHT
      if (WATERS.has(brush.matAt(x, y))) {
        this.boat(brush, k, x, y, ux, uy)
      }
    }
  }

  private boat(brush: Brush, k: number, x: number, y: number, ux: number, uy: number): void {
    const { era, dark } = this
    const rests = this.wait[k] > 0
    const long = BOAT_LONG[era]
    const steel = era >= ERA.industrial
    if (!rests) {
      for (let n = 1; n <= 5; n++) {
        const back = long + n * 1.3
        const wide = 0.4 + n * 0.45
        if (((n + k) & 1) === 0) {
          brush.dot(x - ux * back - uy * wide, y - uy * back + ux * wide, 0, M.foam)
        } else {
          brush.dot(x - ux * back + uy * wide, y - uy * back - ux * wide, 0, M.foam)
        }
      }
    }
    for (let a = -long; a <= long; a += 0.8) {
      const px = x + ux * a
      const py = y + uy * a
      brush.dot(px, py, 0, steel ? M.steelB : M.timberDark)
      brush.dot(px, py, 1, steel ? (era >= ERA.interstellar ? M.metalA : M.metalB) : M.timber)
      if (steel && a < long * 0.1 && a > -long * 0.7) {
        brush.dot(px, py, 2, dark ? M.lit : M.plasterA)
        brush.dot(px, py, 3, M.peopleA)
      }
    }
    if (!steel) {
      this.sail(brush, k, x, y)
    }
  }

  private sail(brush: Brush, k: number, x: number, y: number): void {
    if (this.era === ERA.camps) {
      brush.dot(x, y, 2, M.peopleA)
      return
    }
    const tall = Math.round(3 + BOAT_LONG[this.era] * 1.7)
    const cloth = (k & 1) === 0 ? M.canvas : M.peopleA
    for (let z = 2; z <= tall; z++) {
      brush.dot(x, y, z, M.timberDark)
      const wide = this.wait[k] > 0 || z < 3 ? 0 : Math.ceil((tall - z + 1) * 0.55)
      for (let d = 1; d <= wide; d++) {
        brush.dot(x, y, z, cloth, d)
      }
    }
    if (this.dark) {
      brush.dot(x, y, 2, M.lit)
    }
  }
}

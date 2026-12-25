import { hash, TAU, type RGB } from '../base/math'
import type { Screen } from '../base/screen'
import { FORE } from '../land/ground/ground.constants'
import type { Cell, Here } from '../land/here'
import type { Pilot } from '../land/pilot/pilot'
import { DEEP, PEBBLE } from './yonder.constants'

interface Pebble extends Cell {
  z: number
  vc: number
  vr: number
  vz: number
  r: number
}

const WAYS = 12

/* Little stones that break off where he stands at the edge, and fall as long as one can see them. */
export class Brink {
  readonly pebbles: Pebble[] = []
  private due = 0
  private n = 0

  constructor(private readonly here: Here, private readonly pilot: Pilot) {}

  clear(): void {
    this.pebbles.length = 0
  }

  /* `near`: he is on foot, and his weight is on the ground. */
  step(dt: number, near: boolean): void {
    this.due -= dt
    if (near && this.due <= 0) {
      const { pilot } = this
      const edge = this.edge()
      const walks = Math.hypot(pilot.vx, pilot.vy) > PEBBLE.walks
      this.due = edge === null ? PEBBLE.looks : (walks ? PEBBLE.often : PEBBLE.seldom) * (0.5 + hash(this.n, 71))
      if (edge !== null) {
        this.crumble(edge.at, edge.way, walks ? 2 : 1)
      }
    }
    for (const k of this.pebbles) {
      this.fall(k, dt)
    }
    while (this.pebbles.length > 0 && this.pebbles[0].z < -DEEP.floor) {
      this.pebbles.shift()
    }
  }

  /* The nearest place about him where the ground ends. */
  private edge(): { at: Cell; way: number } | null {
    const { here, pilot } = this
    for (let d = 2; d <= PEBBLE.near; d += 2) {
      for (let k = 0; k < WAYS; k++) {
        const way = (k / WAYS) * TAU
        const at = { col: pilot.col + Math.cos(way) * d, row: pilot.row + Math.sin(way) * d * FORE }
        if (here.lost(at.col, at.row)) {
          return { at, way }
        }
      }
    }
    return null
  }

  crumble(at: Cell, way: number, many: number, z = this.here.height(this.pilot.col, this.pilot.row)): void {
    for (let k = 0; k < many; k++) {
      const q = this.n++
      const a = way + (hash(q, 72) - 0.5) * 1.6
      const v = PEBBLE.fast * (0.4 + hash(q, 73))
      this.pebbles.push({ col: at.col + (hash(q, 74) - 0.5) * 7, row: at.row + (hash(q, 75) - 0.5) * 3, z: z - 1, vc: Math.cos(a) * v, vr: Math.sin(a) * v * FORE, vz: 8 * hash(q, 76), r: hash(q, 77) < 0.35 ? 1 : 0 })
    }
    if (this.pebbles.length > PEBBLE.most) {
      this.pebbles.splice(0, this.pebbles.length - PEBBLE.most)
    }
  }

  private fall(k: Pebble, dt: number): void {
    const { here } = this
    k.vz -= PEBBLE.pull * dt
    k.z += k.vz * dt
    const [col, row] = [k.col + k.vc * dt, k.row + k.vr * dt]
    if (here.deep(col, row) > k.z + 2) {
      k.vc *= -0.5
      k.vr *= -0.5
    } else {
      k.col = col
      k.row = row
    }
  }

  paint(p: Screen, dust: RGB): void {
    const { here } = this
    for (const { col, row, z, r } of this.pebbles) {
      const x = Math.round(here.x(col))
      const y = Math.round(here.flat(row) - z)
      const seen = 1 + z / DEEP.floor
      if (seen <= 0 || here.hides(x, y, row)) {
        continue
      }
      for (let j = 0; j <= r; j++) {
        for (let i = 0; i <= r; i++) {
          const k = (j === 0 ? 1.05 : 0.6) * (0.25 + 0.75 * seen)
          p.ink(x + i, y + j, [dust[0] * k, dust[1] * k, dust[2] * k], seen)
        }
      }
    }
  }
}

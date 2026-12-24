import { wrapDelta, wrapIndex } from '../../sim/period'
import { GAS_NEAR } from '../rareReader.constants'

/* A way and a speed. */
export interface Way {
  x: number
  y: number
  speed: number
}

interface Cloud {
  x: number
  y: number
  vx: number
  vy: number
  mass: number
}

/* The gas of the universe by where it lies, so that a star finds what is about it without asking every cloud. */
export class GasFlow {
  private readonly cells = new Map<number, Cloud[]>()
  private readonly across: number
  private readonly side: number

  constructor(private readonly period: number) {
    this.across = period > 0 ? Math.max(1, Math.floor(period / GAS_NEAR.reach)) : 1 << 20
    this.side = period > 0 ? period / this.across : GAS_NEAR.reach
  }

  note(cloud: Cloud): void {
    const key = this.keyOf(Math.floor(cloud.x / this.side), Math.floor(cloud.y / this.side))
    const cell = this.cells.get(key)
    if (cell === undefined) {
      this.cells.set(key, [cloud])
    } else {
      cell.push(cloud)
    }
  }

  /* How a body goes through the gas about it; null where there is too little to go through. */
  through(x: number, y: number, vx: number, vy: number): Way | null {
    const [cx, cy] = [Math.floor(x / this.side), Math.floor(y / this.side)]
    const span = Math.min(3, this.across)
    let [w, gx, gy, n] = [0, 0, 0, 0]
    for (let k = 0; k < span * span; k++) {
      for (const cloud of this.cells.get(this.keyOf(cx - 1 + (k % span), cy - 1 + Math.floor(k / span))) ?? []) {
        const dx = this.period > 0 ? wrapDelta(cloud.x - x, this.period) : cloud.x - x
        const dy = this.period > 0 ? wrapDelta(cloud.y - y, this.period) : cloud.y - y
        const near = (1 - (dx * dx + dy * dy) / (GAS_NEAR.reach * GAS_NEAR.reach)) * cloud.mass
        if (near > 0) {
          w += near
          gx += near * cloud.vx
          gy += near * cloud.vy
          n++
        }
      }
    }
    if (n < GAS_NEAR.least) {
      return null
    }
    const [ox, oy] = [vx - gx / w, vy - gy / w]
    const speed = Math.hypot(ox, oy)
    return { x: speed > 0 ? ox / speed : 1, y: speed > 0 ? oy / speed : 0, speed }
  }

  private keyOf(cx: number, cy: number): number {
    return wrapIndex(cx, this.across) * this.across + wrapIndex(cy, this.across)
  }
}

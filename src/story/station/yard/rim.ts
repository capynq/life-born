import type { Spot } from '../plans/plan'
import { seatBox } from './growth'
import { RIM } from './yard.constants'

/* What can be done to a thing, whatever tool or ship or weather does it. */
export type Force = 'heat' | 'cut' | 'push' | 'pull' | 'water' | 'grow' | 'shock' | 'ward'

/* The gap about a plate that sits but is not fast yet: down its one side, along its foot, up the other. Her back is its fourth. */
export class Rim {
  readonly way: readonly Spot[]
  /* 0 open, else how hot the bead still is, never quite 0. */
  readonly bead: Float32Array
  left: number

  constructor(readonly seat: number) {
    const { x0, x1, top, foot } = seatBox(seat)
    const way: Spot[] = []
    for (let y = Math.ceil(top(x0)) + 3; y < foot(x0); y++) {
      way.push({ x: x0, y })
    }
    for (let x = x0; x < x1; x++) {
      way.push({ x, y: Math.round(foot(x)) })
    }
    for (let y = Math.floor(foot(x1 - 1)); y > top(x1 - 1) + 3; y--) {
      way.push({ x: x1 - 1, y })
    }
    this.way = way
    this.bead = new Float32Array(way.length)
    this.left = way.length
  }

  get middle(): Spot {
    const { x0, x1, top, foot } = seatBox(this.seat)
    const x = (x0 + x1) / 2
    return { x, y: (top(x) + foot(x)) / 2 }
  }

  /* The place on it nearest to another, first one that is still open. */
  nearest(x: number, y: number, open = false): Spot {
    let best = Infinity
    let out = 0
    this.way.forEach((k, n) => {
      const d = Math.hypot(k.x - x, k.y - y) + (open && this.bead[n] > 0 ? 1000 : 0)
      if (d < best) {
        best = d
        out = n
      }
    })
    return this.way[out]
  }

  /* `d` cells on from a place, the way that lies nearer to a push. */
  along(at: Spot, wx: number, wy: number, d: number): Spot {
    const { way } = this
    const n = way.indexOf(this.nearest(at.x, at.y))
    const goes = (e: number): number => {
      const to = way[Math.max(0, Math.min(way.length - 1, n + e * 3))]
      return to.x === way[n].x && to.y === way[n].y ? 0 : ((to.x - way[n].x) * wx + (to.y - way[n].y) * wy) / Math.hypot(to.x - way[n].x, to.y - way[n].y)
    }
    const [back, on] = [goes(-1), goes(1)]
    if (Math.max(back, on) < 0.2) {
      return at
    }
    const to = way[Math.max(0, Math.min(way.length - 1, n + (on >= back ? 2 : -2)))]
    const far = Math.hypot(to.x - at.x, to.y - at.y) || 1
    return { x: at.x + ((to.x - at.x) * Math.min(far, d)) / far, y: at.y + ((to.y - at.y) * Math.min(far, d)) / far }
  }

  cool(dt: number): void {
    this.bead.forEach((h, n) => {
      this.bead[n] = h > 0 ? Math.max(RIM.least, h - dt * RIM.cools) : 0
    })
  }
}

/* What a plate that sits answers to a force at a place: heat closes its gap there, all else leaves it as it is. True while there was still something open. */
export function answerOf(rim: Rim, force: Force, at: Spot): boolean {
  if (force !== 'heat') {
    return false
  }
  let fresh = false
  rim.way.forEach((k, n) => {
    if (Math.hypot(k.x - at.x, k.y - at.y) <= RIM.melt) {
      fresh ||= rim.bead[n] === 0
      rim.left -= rim.bead[n] === 0 ? 1 : 0
      rim.bead[n] = 1
    }
  })
  return fresh
}

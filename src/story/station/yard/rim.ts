import { toward } from '../../hands/weld/seam'
import type { Spot } from '../plans/plan'
import type { Make } from '../ships/make'
import { RIM } from './yard.constants'

/* What can be done to a thing, whatever tool or ship or weather does it. */
export type Force = 'heat' | 'cut' | 'push' | 'pull' | 'water' | 'grow' | 'shock' | 'ward'

/* No tooth of the line is narrower than this: in a narrower one the flame would lie on both its sides at once, and could not be led round its tip. */
const TOOTH = 7

/* The foot of a plate without its narrow teeth, down or up. Beyond its ends its sides go up. */
function blunt(line: readonly number[]): number[] {
  const n = line.length
  const spans = (from: number, to: number, of: readonly number[], pick: (...all: number[]) => number): number =>
    pick(...of.slice(Math.max(0, from), Math.max(0, to)))
  const worn = Array.from({ length: Math.max(1, n - TOOTH + 1) }, (_, k) => spans(k, k + TOOTH, line, Math.min))
  const low = line.map((_, k) => spans(k - TOOTH + 1, k + 1, worn, Math.max))
  const filled = Array.from({ length: n + TOOTH - 1 }, (_, k) => spans(k - TOOTH + 1, k + 1, low, Math.max))
  return low.map((_, k) => spans(k, k + TOOTH, filled, Math.min))
}

/* The gap about a plate that sits but is not fast yet: down its one side, along its foot, up the other. Her back is its fourth. */
export class Rim {
  readonly way: readonly Spot[]
  /* 0 open, else how hot the bead still is, never quite 0. */
  readonly bead: Float32Array
  left: number

  constructor(private readonly make: Make, readonly seat: number) {
    const { x0, x1, top, foot } = make.seat(seat)
    const line = blunt(Array.from({ length: x1 - x0 }, (_, k) => Math.round(foot(x0 + k))))
    const way: Spot[] = [{ x: x0, y: Math.min(line[0], Math.ceil(top(x0)) + 3) }]
    /* Cell by cell, so that no step of it is longer than another. */
    const on = (x: number, y: number): void => {
      const from = way[way.length - 1].y
      const step = Math.sign(y - from)
      for (let j = from + step; j !== y + step && step !== 0; j += step) {
        way.push({ x, y: j })
      }
      if (step === 0) {
        way.push({ x, y })
      }
    }
    line.forEach((y, k) => on(x0 + k, y))
    on(x1 - 1, Math.min(line[line.length - 1], Math.floor(top(x1 - 1)) + 4))
    this.way = way
    this.bead = new Float32Array(way.length)
    this.left = way.length
  }

  get middle(): Spot {
    const { x0, x1, top, foot } = this.make.seat(this.seat)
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

  /* Which place of the way that is open yet comes next from one, on either side; -1 when all is closed. */
  private next(from: number): number {
    let best = -1
    this.bead.forEach((h, k) => {
      if (h === 0 && (best < 0 || Math.abs(k - from) < Math.abs(best - from))) {
        best = k
      }
    })
    return best
  }

  /* That end of what is open which is nearer to a place: from there one goes along all of it without turning back. */
  end(x: number, y: number): Spot {
    const { way, bead } = this
    const [a, b] = [way[Math.max(0, bead.indexOf(0))], way[Math.max(0, bead.lastIndexOf(0))]]
    return Math.hypot(a.x - x, a.y - y) <= Math.hypot(b.x - x, b.y - y) ? a : b
  }

  /* `d` cells on along the way to what is open next. */
  onward(at: Spot, d: number): Spot {
    const { way } = this
    let spot = at
    for (let left = d; left > 0; left--) {
      const n = way.indexOf(this.nearest(spot.x, spot.y))
      const to = this.next(n)
      if (to < 0) {
        return spot
      }
      spot = toward(spot, way[n + Math.sign(to - n) * Math.min(Math.abs(to - n), 2)], Math.min(1, left))
    }
    return spot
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

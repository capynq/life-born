import { clamp, hash, turnTo } from '../../base/math'
import type { Plan } from '../plans/plan'
import type { Solid } from '../walk/solid'
import { DRIFT, SINKS } from './loose.constants'
import type { Drawn } from './sprites'

export interface Adrift {
  is: Drawn
  x: number
  y: number
  r: number
  vx: number
  vy: number
  turn: number
  spin: number
  /* Its own slow way, that it falls back into. */
  ox: number
  oy: number
  /* He came near where it hung. */
  woke?: boolean
}

interface Mover { x: number; y: number; vx: number; vy: number }

export function adrift(is: Drawn, x: number, y: number, r: number, k: number): Adrift {
  const own = (salt: number): number => (hash(k, salt) - 0.5) * 2 * DRIFT.own
  return { is, x, y, r, vx: own(1), vy: own(2), ox: own(1), oy: own(2), turn: 0, spin: (hash(k, 3) - 0.5) * 2 * DRIFT.spin }
}

/* What floats in the rooms: it drifts, it turns, and it gives way to whoever comes by. */
export class Loose {
  readonly all: Adrift[]

  constructor(private readonly on: Solid, { adrift: all }: Pick<Plan, 'adrift'>) {
    this.all = all.map(({ is, x, y, r }, k) => adrift(is, x, y, r, k))
  }

  step(dt: number, by: Mover): void {
    for (const k of this.all) {
      if (this.on.weightAt(k.x, k.y) !== 'none') {
        this.sink(k, by, dt)
        continue
      }
      this.nudge(k, by, dt)
      const f = 1 - Math.exp(-dt * DRIFT.dies)
      k.vx += (k.ox - k.vx) * f
      k.vy += (k.oy - k.vy) * f
      k.turn += k.spin * dt
      this.go(k, k.vx * dt, 0)
      this.go(k, 0, k.vy * dt)
    }
  }

  /* It weighs a little: it sinks as he comes, and lies until he strikes it. */
  private sink(k: Adrift, by: Mover, dt: number): void {
    k.woke ||= Math.abs(k.x - by.x) < SINKS.wakes && this.on.within(by.x, by.y)
    if (!k.woke) {
      return
    }
    this.nudge(k, by, dt)
    const lies = k.vy >= 0 && this.on.hard(k.x, k.y + k.r + SINKS.lies)
    if (lies) {
      const f = 1 - Math.exp(-dt * SINKS.still)
      Object.assign(k, { vy: 0, vx: k.vx * (1 - f), spin: k.spin * (1 - f), turn: k.turn + turnTo(k.turn, 0) * f })
    } else {
      k.vy = Math.min(SINKS.most, k.vy + SINKS.pull * dt)
    }
    k.turn += k.spin * dt
    this.go(k, k.vx * dt, 0)
    this.go(k, 0, k.vy * dt)
  }

  /* He pushes it out of his way, and a little faster than he goes. */
  private nudge(k: Adrift, by: Mover, dt: number): void {
    const dx = k.x - by.x
    const dy = k.y - by.y
    const tall = Math.max(0, Math.abs(dy) - 5)
    const d = Math.hypot(dx, tall)
    if (d > k.r + DRIFT.touch - 5) {
      return
    }
    const v = Math.min(DRIFT.most, Math.hypot(by.vx, by.vy))
    const f = Math.min(1, dt * 9)
    const out = Math.max(DRIFT.least, v * 0.4)
    const long = Math.hypot(dx, dy) || 1
    k.vx += (by.vx * DRIFT.shove + (dx / long) * out - k.vx) * f
    k.vy += (by.vy * DRIFT.shove + (dy / long) * out - 4 - k.vy) * f
    k.spin = clamp(k.spin + (k.vx * dy - k.vy * dx) * dt * 0.004, -1.6, 1.6)
  }

  /* Everything stays in its own room. */
  private go(k: Adrift, dx: number, dy: number): void {
    const { on } = this
    const x = k.x + dx + Math.sign(dx) * k.r
    const y = k.y + dy + Math.sign(dy) * k.r
    if (!on.hard(x, y) && !on.hard(k.x + dx, k.y + dy) && !on.inDoor(x, y)) {
      k.x += dx
      k.y += dy
      return
    }
    if (dx !== 0) {
      k.vx *= -DRIFT.back
      k.ox *= -1
    } else {
      k.vy *= -DRIFT.back
      k.oy *= -1
    }
    k.spin *= 0.7
  }
}

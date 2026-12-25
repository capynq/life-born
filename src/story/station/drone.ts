import { clamp, mix, smooth } from '../base/math'
import type { Body } from './walk/body'
import { HULL, type Solid } from './walk/solid'

/* Where the small one waits, how long he drifts before a lamp comes, how it flies in cells a second and how near is there. */
export const SMALL_HOME = { x: -100, y: -58 } as const
const HOOK_OFF = { x: 6, y: -34 } as const
const AFTER_S = 1.4
const FLY = { most: 210, least: 60, ease: 2.4, at: 13 } as const
const DRAW = { most: 112, ease: 1.25, cord: 16, bow: 26 } as const
/* It has given all it had when he stands again, and sinks beside him. */
const FADES = 1.1

export type Fetches = 'waits' | 'comes' | 'pulls' | 'goes'

/* What fetches him when he drifts away: the small one with its last strength, and after that the hook of his own ship. */
export class Fetcher {
  state: Fetches = 'waits'
  x: number
  y: number
  lamp = 0
  private from = { x: 0, y: 0 }
  private f = 0
  private long = 1

  constructor(public hook: boolean, private readonly ground: Solid = HULL) {
    const home = this.home
    this.x = home.x
    this.y = home.y
  }

  get home(): { x: number; y: number } {
    const { hatch } = this.ground.plan
    return this.hook ? { x: hatch.x + HOOK_OFF.x, y: hatch.y + HOOK_OFF.y } : SMALL_HOME
  }

  /* It has him; his way is its way. */
  get has(): boolean {
    return this.state === 'pulls'
  }

  /* `to` is where his soles are to stand. True when he has just been set down. */
  step(dt: number, b: Body, lostS: number, to: { x: number; y: number }): boolean {
    if (this.state === 'waits') {
      this.lamp = Math.max(0, this.lamp - dt / FADES)
      if (b.mode === 'lost' && lostS > AFTER_S) {
        this.state = 'comes'
      }
      return false
    }
    if (this.state === 'comes') {
      this.come(dt, b)
      return false
    }
    if (this.state === 'pulls') {
      return this.pull(dt, b, to)
    }
    this.away(dt)
    return false
  }

  private come(dt: number, b: Body): void {
    this.lamp = Math.min(1, this.lamp + dt * 1.6)
    const [dx, dy] = [b.x - this.x, b.y - 8 - this.y]
    const d = Math.hypot(dx, dy) || 1
    if (d < FLY.at) {
      this.state = 'pulls'
      this.from = { x: b.x, y: b.y }
      this.f = 0
      this.long = 0
      return
    }
    const v = clamp(d * FLY.ease, FLY.least, FLY.most) * smooth(0, 1, this.lamp + 0.2)
    this.x += (dx / d) * v * dt + b.vx * dt * smooth(200, 30, d)
    this.y += (dy / d) * v * dt + b.vy * dt * smooth(200, 30, d)
  }

  /* First the cord goes tight, then he comes along behind it in one wide bow, his feet down at the end. */
  private pull(dt: number, b: Body, to: { x: number; y: number }): boolean {
    this.long += dt
    const way = Math.max(1, Math.hypot(to.x - this.from.x, to.y - this.from.y))
    const drift = Math.exp(-this.long * 2.2)
    this.from.x += b.vx * drift * dt
    this.from.y += b.vy * drift * dt
    const left = (1 - this.f) * way
    const v = Math.min(DRAW.most, 10 + left * DRAW.ease) * smooth(0.2, 1.2, this.long)
    this.f = Math.min(1, this.f + (v * dt) / way)
    const bow = Math.sin(this.f * Math.PI) * DRAW.bow
    b.x = mix(this.from.x, to.x, this.f)
    b.y = mix(this.from.y, to.y, this.f) - bow
    const [ux, uy] = [(to.x - this.from.x) / way, (to.y - this.from.y) / way]
    const tight = smooth(0, 0.9, this.long)
    const goalX = b.x + ux * DRAW.cord
    const goalY = Math.min(b.y - 8 + uy * DRAW.cord - 4, mix(1e3, to.y - 24, smooth(0.6, 1, this.f)))
    this.x += (goalX - this.x) * (1 - Math.exp(-dt * 6 * tight))
    this.y += (goalY - this.y) * (1 - Math.exp(-dt * 6 * tight))
    if (this.f < 1 && left > 0.4) {
      return false
    }
    this.state = this.hook ? 'goes' : 'waits'
    return true
  }

  private away(dt: number): void {
    const { x, y } = this.home
    const [dx, dy] = [x - this.x, y - this.y]
    const d = Math.hypot(dx, dy)
    if (d < 2) {
      this.state = 'waits'
      return
    }
    const v = Math.min(FLY.most, FLY.least + d) * dt
    this.x += (dx / d) * Math.min(d, v)
    this.y += (dy / d) * Math.min(d, v)
  }
}

import { clamp } from '../../base/math'
import { LIVING } from '../plans/yardRooms.constants'
import type { Walker } from '../walk/walker'
import type { Breach } from './breach'
import { DRAWS, HOLE, LIGHT } from './breach.constants'

/* What the wind takes along. */
export interface Blown { x: number; y: number; vx: number; vy: number }

export const inRoom = ({ x }: { x: number }): boolean => x > LIVING.x0 && x < LIVING.x1

/* The air on its way out, for him and for all that is light. */
export class Wind {
  /* It has yet to tear him off his feet; and he still leans against it. */
  private gust = false
  private leant = false

  constructor(private readonly breach: Pick<Breach, 'leak' | 't' | 'phase' | 'burns'>, private readonly calm: boolean) {}

  begins(): void {
    this.gust = !this.calm
    this.leant = true
  }

  /* How hard it draws at that column: 0 right under the hole and far away. */
  private strength(x: number): number {
    const d = Math.abs(x - HOLE.x)
    const gusts = 1 + 0.14 * Math.sin(this.breach.t * 2.3) * (this.calm ? 0 : 1)
    return this.breach.leak * clamp(d / DRAWS.under) * clamp(1.12 - d / DRAWS.far) * gusts
  }

  /* On his feet it slides him along, more slowly than he walks; off them it takes him along, and lets him down again. */
  drags(dt: number, walker: Walker): void {
    const { body, on, middle } = walker
    if (this.breach.phase === 'none' || !inRoom(middle) || !walker.inside) {
      return
    }
    const blows = this.breach.leak >= 0.02
    if (!blows && !this.leant) {
      return
    }
    this.leant = blows
    const way = Math.sign(HOLE.x - body.x)
    if (this.gust) {
      this.gust = false
      const near = clamp(1.2 - Math.abs(HOLE.x - body.x) / 150)
      Object.assign(body, { mode: 'air', vx: way * DRAWS.gust.vx * near, vy: DRAWS.gust.vy * near, bare: false })
      return
    }
    const w = this.strength(body.x)
    if (body.mode === 'stand') {
      const x = body.x + way * w * DRAWS.feet * dt * (this.breach.burns ? 0 : 1)
      if (on.free(x, body.y) || !on.free(body.x, body.y)) {
        body.x = x
      }
      walker.leans = blows ? -way * w * DRAWS.leans : 0
    } else if (body.mode === 'air') {
      walker.leans = 0
      if (body.vx * way < DRAWS.most) {
        body.vx += way * w * DRAWS.along * dt
      }
      body.vy -= body.y > HOLE.y ? w * DRAWS.up * dt : 0
    }
  }

  /* What is light flies to it, slowly first. True once it is there. `heavy`: so much less it is drawn. */
  pulls(k: Blown, dt: number, heavy = 1): boolean {
    if (this.breach.leak < 0.02 || !inRoom(k)) {
      return false
    }
    const [dx, dy] = [HOLE.x - k.x, HOLE.y - k.y]
    const d = Math.hypot(dx, dy) || 1
    const first = clamp(this.breach.t / LIGHT.drift) ** 2
    const a = (LIGHT.pull * this.breach.leak * first * clamp(1.15 - d / 190)) / heavy
    k.vx += (dx / d) * a * dt
    k.vy += (dy / d) * a * dt
    /* It does not circle for ever. */
    const off = (k.vx * -dy + k.vy * dx) / d
    const less = off * (1 - Math.exp(-dt * 2.4))
    k.vx += (dy / d) * less
    k.vy -= (dx / d) * less
    const v = Math.hypot(k.vx, k.vy)
    if (v > LIGHT.most) {
      k.vx *= LIGHT.most / v
      k.vy *= LIGHT.most / v
    }
    return d < HOLE.r
  }
}

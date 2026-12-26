import { clamp, turnTo } from '../../base/math'
import { Soft } from '../../base/soft'
import type { World } from '../../system/storySystem'
import type { Trail } from '../../trail/trail'
import { CARRIES, HARD, LIFT } from './meeting.constants'
import type { Needs } from '../needs'
import type { Ship } from '../ship'

/* What it is to come upon a world, or for a world to come upon her: slowly she is lifted over its ground and goes along with it, at a dash it strikes her. */
export class Meeting {
  /* The world under her. */
  on: World | null = null
  /* How hard the last one was, 0 to 1, and how much of its shaking is left. */
  struck = 0
  private readonly soft = new Soft(0, LIFT.eager)
  private shakes = 0
  private t = 0

  constructor(private readonly needs: Needs, private readonly trail: Trail) {}

  /* How high she is lifted over the ground, 0 to 1. */
  get lift(): number {
    const { x } = this.soft
    return x < 0.002 ? 0 : clamp(x)
  }

  /* How far the picture is thrown aside, in whole cells. */
  get shake(): { x: number; y: number } {
    const a = HARD.shake * this.struck * this.shakes ** 2
    return { x: Math.round(Math.sin(this.t * 71) * a) + 0, y: Math.round(Math.sin(this.t * 53 + 1) * a) + 0 }
  }

  /* `led`: she flies herself, and sees to it that she comes gently. `idle`: nobody asks anything of her. */
  step(dt: number, s: Ship, { held, led, idle }: { held: boolean; led: boolean; idle: boolean }): void {
    this.t += dt
    this.shakes = Math.max(0, this.shakes - dt / HARD.shakesS)
    const w = held ? null : this.under(s)
    if (w !== null && w !== this.on && !led && w.gas === 0) {
      this.meet(s, w)
    }
    this.on = w
    this.soft.step(w === null ? 0 : 1, dt)
    if (w !== null && idle) {
      const keep = Math.exp(-dt * CARRIES)
      s.vx = w.vx + (s.vx - w.vx) * keep
      s.vy = w.vy + (s.vy - w.vy) * keep
    }
  }

  private under(s: Ship): World | null {
    const w = s.field.world
    return w !== null && Math.hypot(s.x - w.x, s.y - w.y) < w.r * (w === this.on ? LIFT.off : LIFT.on) ? w : null
  }

  private meet(s: Ship, w: World): void {
    const [rx, ry] = [s.vx - w.vx, s.vy - w.vy]
    const pace = Math.hypot(rx, ry)
    if (pace <= HARD.from) {
      return
    }
    const hard = clamp((pace - HARD.from) / (HARD.most - HARD.from))
    this.struck = 0.35 + 0.65 * hard
    this.shakes = 1
    s.vx = w.vx + rx * HARD.keeps
    s.vy = w.vy + ry * HARD.keeps
    const at = turnTo(s.heading, Math.atan2(ry, rx))
    s.turn -= (Math.sign(at) || 1) * HARD.turn * this.struck
    this.needs.blow(at, HARD.least + (HARD.hurts - HARD.least) * hard)
    this.trail.scatter(s.x + (rx / pace) * 6, s.y + (ry / pace) * 6, w.vx, w.vy, Math.round(HARD.dust * this.struck))
  }
}

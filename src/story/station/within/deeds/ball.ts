import { hash, type RGB } from '../../../base/math'
import type { Screen } from '../../../base/screen'
import type { Dyes } from '../../look/yard/inks'
import type { Spot } from '../../plans/plan'
import type { Dweller } from '../folk/dweller'
import { BALL } from './deeds.constants'

const LIGHT: RGB = [244, 246, 252]

/* What floats in the well for anybody to play with. */
export class Ball {
  x: number = BALL.starts.x
  y: number = BALL.starts.y
  vx = 5
  vy = -9
  turn = 0
  private spin = 1.4
  /* Who has it in his hands, and for how long yet. */
  private by: Dweller | null = null
  private left = 0
  private quiet = 0
  private n = 0

  /* For calm eyes it rests in the air: nobody throws it, and what he gives it is soon spent. */
  constructor(private readonly calm = false) {
    if (calm) {
      this.vx = this.vy = this.spin = 0
    }
  }

  /* Away from whoever pushes it, and up. */
  push(from: Spot, hard: number = BALL.throws): void {
    const [dx, dy] = [this.x - from.x, this.y - from.y - 8]
    const far = Math.hypot(dx, dy) || 1
    this.vx = (dx / far) * hard * 0.6
    this.vy = (dy / far) * hard * 0.6 - hard * 0.55
    this.spin = Math.sign(dx || 1) * 5
    this.by = null
    this.quiet = 0.8
  }

  /* `him`: the pilot, if he is in there; to him it is thrown while he is in the well. */
  step(dt: number, all: readonly Dweller[], him: Spot | null): void {
    this.turn += this.spin * dt
    this.quiet = Math.max(0, this.quiet - dt)
    if (this.by !== null) {
      this.held(dt, this.by, him)
      return
    }
    const slows = this.calm ? BALL.rests ** dt : Math.hypot(this.vx, this.vy) > 9 ? BALL.slows ** dt : 1
    this.vx *= slows
    this.vy *= slows
    this.spin *= (this.calm ? BALL.rests : 0.9) ** dt
    this.x += this.vx * dt
    this.y += this.vy * dt
    this.bounce()
    for (const q of all) {
      if (!this.calm && this.quiet === 0 && q.act === 'play' && Math.hypot(q.x - this.x, q.y - 10 - this.y) < BALL.catches) {
        this.by = q
        this.left = BALL.holdsS
        q.left = this.x < q.x
      }
    }
  }

  private held(dt: number, q: Dweller, him: Spot | null): void {
    const k = 1 - Math.exp(-dt * 12)
    this.x += (q.x + (q.left ? -7 : 7) - this.x) * k
    this.y += (q.y - 12 - this.y) * k
    this.left -= dt
    if (this.left > 0 && q.act === 'play') {
      return
    }
    const to = him !== null && him.x > BALL.x0 && him.x < BALL.x1 ? him : { x: hash(++this.n, 3) < 0.5 ? BALL.x0 : BALL.x1, y: BALL.y0 + hash(this.n, 4) * (BALL.y1 - BALL.y0) }
    const far = Math.hypot(to.x - this.x, to.y - this.y) || 1
    this.vx = ((to.x - this.x) / far) * BALL.throws * 0.62
    this.vy = ((to.y - this.y) / far) * BALL.throws * 0.62
    this.spin = 3 * Math.sign(this.vx || 1)
    this.by = null
    this.quiet = 1.2
  }

  private bounce(): void {
    const { r, x0, x1, y0, y1, gives } = BALL
    if (this.x < x0 + r || this.x > x1 - r) {
      this.vx = Math.abs(this.vx) * (this.x < x0 + r ? gives : -gives)
      this.x = Math.min(x1 - r, Math.max(x0 + r, this.x))
    }
    if (this.y < y0 + r || this.y > y1 - r) {
      this.vy = Math.abs(this.vy) * (this.y < y0 + r ? gives : -gives)
      this.y = Math.min(y1 - r, Math.max(y0 + r, this.y))
    }
  }

  paint(s: Screen, X: number, Y: number, dyes: Dyes): void {
    const { r } = BALL
    for (let j = -r; j <= r; j++) {
      for (let i = -r; i <= r; i++) {
        const d = Math.hypot(i, j)
        if (d <= r + 0.3) {
          const slice = Math.floor(((Math.atan2(j, i) + this.turn) / Math.PI) * 3 + 60) % 2 === 0
          const lit = i + j < -2 ? 1.12 : i + j > 3 ? 0.66 : 0.92
          const c = d < 1 ? dyes.pale : slice ? dyes.fill : LIGHT
          s.ink(X + this.x + i, Y + this.y + j, [Math.min(255, c[0] * lit), Math.min(255, c[1] * lit), Math.min(255, c[2] * lit)])
        }
      }
    }
  }
}

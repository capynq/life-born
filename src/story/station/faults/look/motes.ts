import { clamp, hash, TAU, type RGB } from '../../../base/math'
import type { Screen } from '../../../base/screen'
import type { Box, Spot } from '../../plans/plan'
import { GLOWS, LEAK, MOTES } from '../faults.constants'

interface Mote { x: number; y: number; vx: number; vy: number; left: number; lasts: number; sinks: number; c: RGB; a: number; to?: Spot }

/* Small things that fly and fall for a moment: sparks, dust, and his breath. */
export class Motes {
  readonly all: Mote[] = []
  private n = 0

  constructor(private readonly calm: boolean) {}

  private own(salt: number): number {
    return hash(this.n, salt)
  }

  private add(k: Omit<Mote, 'lasts'>): void {
    this.n++
    if (this.all.length < MOTES.most) {
      this.all.push({ ...k, lasts: k.left })
    }
  }

  sparks({ x, y }: Spot, many: number, pace: number): void {
    for (let k = 0; k < (this.calm ? many / 3 : many); k++) {
      const a = this.own(81) * TAU
      const v = pace * (0.3 + 0.7 * this.own(82))
      this.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - pace * 0.3, left: 0.35 + 0.6 * this.own(84), sinks: MOTES.falls, c: GLOWS.cable, a: 0.9 })
    }
  }

  /* From a ceiling, or up from what was struck. */
  dust({ x0, y0, x1, y1 }: Box, many: number): void {
    for (let k = 0; k < many; k++) {
      this.add({ x: x0 + this.own(85) * (x1 - x0), y: y0 + this.own(86) * (y1 - y0), vx: (this.own(87) - 0.5) * 8, vy: 3 + 9 * this.own(88), left: 1.8 + 2.4 * this.own(89), sinks: MOTES.sinks, c: MOTES.dust, a: 0.5 })
    }
  }

  /* Up from a floor where something came down, and to both sides. */
  puff({ x, y }: Spot, wide: number, many: number): void {
    for (let k = 0; k < many; k++) {
      const side = this.own(85) * 2 - 1
      this.add({ x: x + side * wide, y: y - this.own(86) * 2, vx: side * 16, vy: -5 - 9 * this.own(88), left: 0.5 + 0.5 * this.own(89), sinks: MOTES.sinks, c: MOTES.dust, a: 0.6 })
    }
  }

  /* What he breathes out is drawn to where the air goes. */
  breath({ x, y }: Spot, to: Spot): void {
    for (let k = 0; k < 7; k++) {
      this.add({ x: x + this.own(90) * 4 - 2, y: y + this.own(91) * 4 - 2, vx: 0, vy: -2, left: LEAK.lasts * (0.7 + 0.3 * this.own(92)), sinks: 0, c: MOTES.breath, a: 0.42, to })
    }
  }

  step(dt: number): void {
    for (const k of this.all) {
      if (k.to !== undefined) {
        const [dx, dy] = [k.to.x - k.x, k.to.y - k.y]
        const d = Math.hypot(dx, dy) || 1
        k.vx += ((dx / d) * LEAK.pace - k.vx) * dt
        k.vy += ((dy / d) * LEAK.pace - k.vy) * dt
        k.left = d < 3 ? 0 : k.left
      }
      k.vy += k.sinks * dt
      k.x += k.vx * dt
      k.y += k.vy * dt
      k.left -= dt
    }
    for (let k = this.all.length - 1; k >= 0; k--) {
      if (this.all[k].left <= 0) {
        this.all.splice(k, 1)
      }
    }
  }

  paint(s: Screen, X: number, Y: number, open: number): void {
    for (const { x, y, c, a, left, lasts } of this.all) {
      s.ink(Math.floor(X + x), Math.floor(Y + y), c, a * open * clamp((left / lasts) * 2))
    }
  }
}

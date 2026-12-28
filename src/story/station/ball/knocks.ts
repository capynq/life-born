import type { Ball } from './ball'
import { LANTERNS } from '../within/deeds/deeds.constants'
import { PLACES } from '../within/places.constants'
import { KNOCKS } from './ball.constants'

const FLOOR = 44
/* Where the two cups stand. */
export const CUPS = [PLACES.table.x0 + 4, PLACES.table.x1 - 5] as const

/* One cup off the table: it falls, and lies there until somebody has tidied up. */
export interface Fallen { off: boolean; x: number; y: number; vx: number; vy: number; turn: number }

/* What the ball does to the things about it: a lantern swings, a cup falls. */
export class Knocks {
  readonly cups: readonly Fallen[] = CUPS.map((x) => ({ off: false, x, y: PLACES.table.y - 2, vx: 0, vy: 0, turn: 0 }))
  /* Where the string of lanterns was hit, which way, and how long ago. */
  private at = 0
  private way = 0
  private t = Infinity

  step(dt: number): void {
    this.t += dt
    for (const c of this.cups) {
      if (c.off && c.y < FLOOR - 1) {
        c.vy += KNOCKS.cup.falls * dt
        c.x += c.vx * dt
        c.y = Math.min(FLOOR - 1, c.y + c.vy * dt)
        c.turn += c.vx * 0.1 * dt
      }
    }
  }

  sees({ x, y, vx, vy }: Ball): void {
    if (Math.hypot(vx, vy) < KNOCKS.least) {
      return
    }
    const { from, to, sags } = LANTERNS
    if (x > from.x - 6 && x < to.x + 6 && y < from.y + sags + 12 && this.t > 0.25) {
      this.at = x
      this.way = Math.sign(vx || 1) * Math.min(1, Math.hypot(vx, vy) / 110)
      this.t = 0
    }
    for (const c of this.cups) {
      if (!c.off && Math.abs(x - c.x) < KNOCKS.cup.wide && Math.abs(y - c.y) < KNOCKS.cup.high) {
        Object.assign(c, { off: true, vx: vx * 0.35, vy: KNOCKS.cup.vy })
      }
    }
  }

  /* So far a lantern at that column swings to the side. */
  swing(x: number): number {
    const { swingS, near, much } = KNOCKS
    const left = 1 - this.t / swingS
    if (left <= 0) {
      return 0
    }
    const d = Math.abs(x - this.at)
    return this.way * much * left * left * Math.sin(this.t * 7 - d * 0.05) * Math.exp(-((d / (near * 2)) ** 2))
  }

  /* The wind has them all. */
  sweeps(): void {
    for (const c of this.cups) {
      Object.assign(c, { off: true, vx: 14, vy: KNOCKS.cup.vy })
    }
  }

  tidy(): void {
    this.cups.forEach((c, k) => Object.assign(c, { off: false, x: CUPS[k], y: PLACES.table.y - 2, vx: 0, vy: 0, turn: 0 }))
  }
}

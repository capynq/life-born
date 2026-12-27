import { clamp, hash, mix, smooth, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { FRAME, RAIL } from '../look/look.constants'
import type { Spot } from '../plans/plan'
import { DOCK } from '../plans/yard.constants'
import { CLAMP } from './lock.constants'

const STEAM: RGB = [206, 218, 238]
const STEEL = [FRAME[3], FRAME[2], FRAME[1]]
const BRACE = [RAIL, RAIL, FRAME[1]]
const PAD = [FRAME[0]]

/* What takes her as she comes to lie at the yard: two arms that close about her tail. */
export class Clamp {
  /* Set by whoever knows where she is. */
  held = false
  shut = 0
  /* Seconds since they closed. */
  private sinceS = Infinity

  /* For calm eyes it closes softly and lets no steam off. */
  constructor(private readonly calm = false) {}

  step(dt: number): void {
    const was = this.shut
    this.shut = clamp(this.shut + ((this.held ? 1 : -1) * dt) / CLAMP.closeS)
    this.sinceS = was < 1 && this.shut === 1 && !this.calm ? 0 : this.sinceS + dt
  }

  paint(s: Screen, X: number, Y: number, g: number): void {
    if (g < 0.2) {
      return
    }
    /* It comes to a stop a little too hard, and gives. */
    const f = smooth(0, 1, this.shut)
    const jolt = this.sinceS < 0.3 ? Math.sin(this.sinceS * 42) * 0.06 * (1 - this.sinceS / 0.3) : 0
    const lean = mix(CLAMP.open, CLAMP.shut, f) + jolt
    const bent = mix(0.5, 1.75, f) + jolt
    for (const side of [-1, 1]) {
      const [x, y] = [DOCK.x + side * CLAMP.x, CLAMP.y]
      const [ex, ey] = [x + side * Math.sin(lean) * CLAMP.long, y - Math.cos(lean) * CLAMP.long]
      const [hx, hy] = [ex + side * Math.sin(lean - bent) * CLAMP.hand, ey - Math.cos(lean - bent) * CLAMP.hand]
      const bar = (from: Spot, to: Spot, wide: number, inks: readonly RGB[]): void => {
        const many = Math.max(1, Math.round(wide * g))
        for (let e = 0; e < many; e++) {
          s.stroke(X + from.x * g + e - many / 2, Y + from.y * g, X + to.x * g + e - many / 2, Y + to.y * g, inks[Math.floor((e / many) * inks.length)])
          s.stroke(X + from.x * g, Y + from.y * g + e - many / 2, X + to.x * g, Y + to.y * g + e - many / 2, inks[Math.floor((e / many) * inks.length)])
        }
      }
      bar({ x, y }, { x: ex, y: ey }, 4, STEEL)
      bar({ x: ex, y: ey }, { x: hx, y: hy }, 4, BRACE)
      s.disc(X + ex * g, Y + ey * g, 2.6 * g, FRAME[1])
      s.disc(X + ex * g, Y + ey * g, 1.2 * g, RAIL)
      s.disc(X + x * g, Y + y * g, 4 * g, FRAME[2])
      bar({ x: hx, y: hy - 4 }, { x: hx, y: hy + 4 }, 3, PAD)
      this.puffs(s, X + hx * g, Y + hy * g, g, side)
    }
  }

  private puffs(s: Screen, x: number, y: number, g: number, side: number): void {
    const q = this.sinceS / CLAMP.puffS
    if (q >= 1) {
      return
    }
    for (let k = 0; k < 18; k++) {
      const out = (1 - (1 - q) ** 2) * 26 * (0.4 + 0.6 * hash(k, 3)) * g
      const w = (hash(k, side + 7) - 0.5) * 2.4
      const [i, j] = [x + side * Math.cos(w) * out, y + Math.sin(w) * out - 6 * q * g]
      const a = 0.5 * (1 - q) ** 1.4
      s.ink(i, j, STEAM, a)
      s.ink(i + 1, j, STEAM, a * 0.7)
      s.ink(i, j + 1, STEAM, a * 0.7)
    }
  }
}

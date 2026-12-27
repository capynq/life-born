import { clamp, hash, hex, mix, smooth, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { INTO, SILL, type Into } from '../../dash/dash.constants'
import { PRIZE_LIGHT } from '../look/prizes'
import type { Spot } from '../plans/plan'
import type { Load } from './carry.constants'

/* What a thing gave: how many motes go to each place, how long each flies and how long after the first the last one sets out, how high they rise on their way, and how brightly the place answers. */
const GIFT = { many: 22, fliesS: 0.85, nextS: 0.55, rises: 46, wide: 26, r: 5, answers: 26 } as const
const LIGHTS: Partial<Record<Load, RGB>> = { ...PRIZE_LIGHT, fuel: hex('#f09a48'), iron: hex('#c2cde8') }

interface Gone { to: Into; c: RGB; t: number }

/* Once a thing is in her its light goes on to where on her sill it did good, so that one sees what it was for. */
export class Gifts {
  private all: Gone[] = []

  goes(load: Load, into: readonly Into[]): void {
    const c = LIGHTS[load]
    if (c !== undefined) {
      this.all.push(...into.map((to) => ({ to, c, t: 0 })))
    }
  }

  get flying(): boolean {
    return this.all.length > 0
  }

  step(dt: number): void {
    if (this.all.length > 0) {
      this.all.forEach((k) => (k.t += dt))
      this.all = this.all.filter((k) => k.t < GIFT.fliesS + GIFT.nextS * 2)
    }
  }

  /* `from`: where she lies, in cells of the picture. */
  paint(s: Screen, from: Spot): void {
    for (const { to, c, t } of this.all) {
      const end = { x: Math.round(s.w / 2) + INTO[to].x, y: s.h - SILL.high + INTO[to].y }
      for (let n = 0; n < GIFT.many; n++) {
        const f = (t - hash(n * 13, 41) * GIFT.nextS) / GIFT.fliesS
        if (f <= 0 || f >= 1) {
          continue
        }
        const g = smooth(0, 1, f) * 0.6 + f * f * 0.4
        const off = Math.sin(f * Math.PI)
        const x = mix(from.x, end.x, g) + (hash(n * 29, 42) - 0.5) * GIFT.wide * off
        const y = mix(from.y, end.y, g) - off * GIFT.rises * (0.4 + 0.6 * hash(n * 7, 43))
        const a = clamp(f * 6) * clamp((1 - f) * 8)
        s.glow(x, y, GIFT.r, c, 0.7 * a, 4)
        s.ink(Math.round(x), Math.round(y), [255, 250, 236], a)
      }
      const answer = smooth(GIFT.fliesS * 0.8, GIFT.fliesS, t) * (1 - smooth(GIFT.fliesS + GIFT.nextS, GIFT.fliesS + GIFT.nextS * 2, t))
      if (answer > 0) {
        s.glow(end.x, end.y, GIFT.answers, c, 0.55 * answer, 5)
      }
    }
  }
}

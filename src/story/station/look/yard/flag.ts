import { packed, type RGB } from '../../../base/math'
import type { Screen } from '../../../base/screen'
import { FLAG } from '../../plans/yard.constants'
import type { Dyes } from './inks'

const SIGN: RGB = [240, 244, 250]
const SHADES = 5

/* The flag of a people, their sign on it large enough to be known from afar. It moves slowly, held out by the cords in it. */
export class Flag {
  /* Each of its three inks in so many shades. */
  private readonly inks: readonly (readonly number[])[]
  private readonly sign: readonly string[]
  private readonly at: { x: number; y: number }

  constructor({ mid, pale }: Dyes, sign: readonly string[]) {
    this.inks = [mid, pale, SIGN].map((c) => Array.from({ length: SHADES }, (_, k) => {
      const by = 0.72 + (0.36 * k) / (SHADES - 1)
      return packed(Math.min(255, c[0] * by), Math.min(255, c[1] * by), Math.min(255, c[2] * by))
    }))
    this.sign = sign
    this.at = { x: Math.floor((FLAG.w - (sign[0]?.length ?? 0) * FLAG.px) / 2), y: Math.floor((FLAG.h - sign.length * FLAG.px) / 2) }
  }

  private inkAt(u: number, v: number): number {
    if (u < 3 || v < 3 || u >= FLAG.w - 3 || v >= FLAG.h - 3) {
      return 1
    }
    const c = this.sign[Math.floor((v - this.at.y) / FLAG.px)]?.[Math.floor((u - this.at.x) / FLAG.px)] ?? '.'
    return c === '.' ? 0 : 2
  }

  /* X, Y is where the yard's middle stands, `g` how large it is there. */
  paint(s: Screen, X: number, Y: number, g: number, t: number): void {
    const [x0, y0] = [Math.round(X + FLAG.x * g), Y + FLAG.y * g]
    for (let i = 0; i < Math.round(FLAG.w * g); i++) {
      const x = x0 + i
      if (x < 0 || x >= s.w) {
        continue
      }
      const u = (i + 0.5) / g
      const loose = u / FLAG.w
      const wave = u * 0.052 - t * 1.1
      const top = Math.round(y0 + Math.sin(wave) * 7 * loose * g)
      const shade = Math.round(((Math.cos(wave) * loose + 1) / 2) * (SHADES - 1))
      for (let j = 0; j < Math.round(FLAG.h * g); j++) {
        const y = top + j
        if (y >= 0 && y < s.h) {
          s.px32[y * s.w + x] = this.inks[this.inkAt(u, (j + 0.5) / g)][shade]
        }
      }
    }
  }
}

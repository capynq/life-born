import { clamp, mix, type RGB } from '../base/math'
import { Halo } from '../base/halo'
import type { Screen } from '../base/screen'
import type { Lens } from '../view/lens'
import { rays } from './space'

/* Below this radius the sun is a star with rays. */
const STAR_PX = 7
const HALOS = [
  { reach: 5.6, strength: 0.3, steps: 10, warm: 0.55 },
  { reach: 2.4, strength: 0.42, steps: 9, warm: 0.3 },
]
const VEIL = { reach: 1.5, strength: 0.36, steps: 7, warm: 0.12 }
const WHITE: RGB = [255, 252, 240]

/* The light round the sun: a wide warm one, a near one, and a veil over its face, all in the star's own colour. */
export class SunLight {
  private readonly round: Halo
  private readonly veil: Halo

  /* `colour` is the star's light; its far halo is a step warmer, as a glow through dust is. */
  constructor(private readonly colour: RGB) {
    const toned = ({ reach, strength, steps, warm }: typeof VEIL) => ({ reach, strength, steps, colour: [mix(colour[0], 255, 0.3), mix(colour[1], 120, warm), mix(colour[2], 40, warm)] as RGB })
    this.round = new Halo(HALOS.map(toned))
    this.veil = new Halo([toned(VEIL)])
  }

  under(s: Screen, l: Lens, sunR: number): void {
    const x = l.x(0)
    const y = l.y(0)
    const r = sunR * l.sun * l.z
    if (r >= STAR_PX) {
      this.round.paint(s, x, y, r)
      return
    }
    if (x < -30 || y < -30 || x > s.w + 30 || y > s.h + 30) {
      return
    }
    const long = Math.round(5 + r * 2)
    s.glow(x, y, 16 + r * 5, this.colour, 0.42, 7)
    s.disc(x, y, Math.max(1, r), this.colour)
    rays(s, Math.round(x), Math.round(y), long, this.colour, 0.8 * clamp(0.4 + r / 4))
    s.ink(Math.round(x), Math.round(y), WHITE)
  }

  over(s: Screen, l: Lens, sunR: number): void {
    const r = sunR * l.sun * l.z
    if (r >= STAR_PX) {
      this.veil.paint(s, l.x(0), l.y(0), r)
    }
  }
}

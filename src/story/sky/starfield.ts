import { clamp, hash, smooth, TAU, wrap, type RGB } from '../base/math'
import type { Screen } from '../base/screen'
import { Kind } from '../../sim/bodies'
import { starInk } from './starInk'
import type { Matter } from './matter'
import { BORN_S, CROWD, DEEP, HOLE_INK } from './sky.constants'
import { acrossOf, downOf, type SkyView } from './view'

/* Where the faint ones stand about a star, in a few sets made once. */
function crowds(): Float32Array {
  const out = new Float32Array(CROWD.sets * CROWD.count * 3)
  for (let k = 0; k < CROWD.sets * CROWD.count; k++) {
    const r = Math.sqrt(-Math.log(1 - hash(k, 31) * 0.97)) * 0.8
    const a = hash(k, 32) * TAU
    out[k * 3] = Math.cos(a) * r
    out[k * 3 + 1] = Math.sin(a) * r
    out[k * 3 + 2] = 0.25 + 0.75 * hash(k, 33) ** 3
  }
  return out
}

const SHINING = new Set<number>([Kind.Star, Kind.WhiteDwarf, Kind.NeutronStar, Kind.BlackHole])

/* The stars of the universe as points of light, the real ones and the many each stands for. */
export class Starfield {
  private readonly crowd = crowds()

  /* The faintest lights, far behind: they hardly move. */
  deep(s: Screen, x: number, y: number, much = 1): void {
    const cx = s.w / 2
    const cy = s.h / 2
    for (let k = 0; k < DEEP.count; k++) {
      const depth = 0.4 + 0.6 * hash(k, 43)
      const px = wrap(cx + hash(k, 41) * DEEP.tile - x * DEEP.slide * depth, DEEP.tile)
      const py = wrap(cy + hash(k, 42) * DEEP.tile - y * DEEP.slide * depth, DEEP.tile)
      if (px < s.w && py < s.h) {
        const warm = hash(k, 45)
        s.add(px, py, 170 + 85 * warm, 190, 255 - 90 * warm, (0.12 + 0.42 * hash(k, 44) ** 4) * much)
      }
    }
  }

  /* `without` names the star one is at: it is drawn as the sun it is, not here. `much` 0 to 1 lets them all come up. */
  paint(s: Screen, m: Matter, view: SkyView, nowS: number, without = -1, much = 1): void {
    if (much <= 0) {
      return
    }
    const { count, kind, id, suns, born } = m.now
    const close = smooth(1500, 9000, view.box)
    const wide = CROWD.wide * view.box
    for (let i = 0; i < count; i++) {
      if (!SHINING.has(kind[i]) || id[i] === without) {
        continue
      }
      const x = s.w / 2 + acrossOf(view, m.u(i))
      const y = s.h / 2 + downOf(view, m.v(i))
      if (x < -wide * 2 || y < -wide * 2 || x > s.w + wide * 2 || y > s.h + wide * 2) {
        continue
      }
      const up = smooth(0, BORN_S, nowS - born[i]) * much
      const hole = kind[i] === Kind.BlackHole
      const ink = hole ? HOLE_INK : starInk(suns[i])
      this.many(s, x, y, wide, id[i], ink, up)
      this.one(s, x, y, hole ? 6 : suns[i], ink, up, close)
    }
  }

  private many(s: Screen, x: number, y: number, wide: number, id: number, c: RGB, up: number): void {
    const from = (id % CROWD.sets) * CROWD.count * 3
    for (let k = from; k < from + CROWD.count * 3; k += 3) {
      s.add(x + this.crowd[k] * wide, y + this.crowd[k + 1] * wide, c[0], c[1], c[2], this.crowd[k + 2] * CROWD.bright * up)
    }
  }

  private one(s: Screen, x: number, y: number, suns: number, c: RGB, up: number, close: number): void {
    const a = clamp(0.5 + suns * 0.16, 0.5, 1) * up
    s.glow(x, y, 2.4 + Math.min(6, suns * 0.8) + close * (2.5 + Math.min(9, suns * 1.6)), c, 0.34 * up, 4)
    s.add(x, y, 255, 252, 244, a)
    if (suns > 1.1 || close > 0.3) {
      const arm = a * (0.3 + 0.35 * Math.max(close, clamp(suns / 6)))
      s.add(x + 1, y, c[0], c[1], c[2], arm)
      s.add(x - 1, y, c[0], c[1], c[2], arm)
      s.add(x, y + 1, c[0], c[1], c[2], arm)
      s.add(x, y - 1, c[0], c[1], c[2], arm)
    }
  }
}
